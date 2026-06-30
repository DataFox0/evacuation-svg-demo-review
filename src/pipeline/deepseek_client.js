import { buildIntentSystemPrompt, validateIntentBundle } from "./intent_schema.js";

const DEEPSEEK_BASE_URL = process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL || "deepseek-chat";

async function requestIntentContent(messages, apiKey) {
  const response = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: DEEPSEEK_MODEL,
      response_format: { type: "json_object" },
      temperature: 0.1,
      stream: false,
      messages,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`DeepSeek API error ${response.status}: ${errorText}`);
  }

  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("DeepSeek API returned empty content.");
  }
  return content;
}

export async function parseIntentWithDeepSeek(text, graphContext) {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new Error("DEEPSEEK_API_KEY is not configured.");
  }

  const baseMessages = [
    {
      role: "system",
      content: buildIntentSystemPrompt(graphContext),
    },
    {
      role: "user",
      content: text,
    },
  ];

  const attempts = [
    baseMessages,
    [
      ...baseMessages,
      {
        role: "user",
        content:
          'Your previous answer was invalid or empty. Return at least one actionable intent when the command is actionable, and use keys "action", "target_id", "params" exactly.',
      },
    ],
  ];

  let lastError = null;
  for (const messages of attempts) {
    try {
      const content = await requestIntentContent(messages, apiKey);
      const parsed = JSON.parse(content);
      const validated = validateIntentBundle(parsed, graphContext);
      if (!validated.intents.length) {
        throw new Error("DeepSeek returned an empty intent list.");
      }
      return validated;
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError ?? new Error("DeepSeek parsing failed.");
}
