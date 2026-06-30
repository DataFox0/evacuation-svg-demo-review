import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseIntentWithDeepSeek } from "./pipeline/deepseek_client.js";
import { parseTextCommand } from "./pipeline/mock_intent_parser.js";

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) {
    return;
  }
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || process.env[key] === "") {
      process.env[key] = value;
    }
  }
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
loadEnvFile(path.join(ROOT, ".env"));
const PORT = Number.parseInt(process.env.PORT ?? "8000", 10);
const HOST = process.env.HOST ?? "127.0.0.1";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
};

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function collectBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

async function handleIntent(request, response) {
  try {
    const rawBody = await collectBody(request);
    const body = JSON.parse(rawBody || "{}");
    const text = String(body.text ?? "").trim();
    const graphContext = body.graph;

    if (!text) {
      sendJson(response, 400, { error: "Missing command text." });
      return;
    }
    if (!graphContext?.nodes || !graphContext?.edges) {
      sendJson(response, 400, { error: "Missing graph context." });
      return;
    }

    if (!process.env.DEEPSEEK_API_KEY) {
      sendJson(response, 503, { error: "DEEPSEEK_API_KEY is not configured on the server." });
      return;
    }

    try {
      const intents = await parseIntentWithDeepSeek(text, graphContext);
      sendJson(response, 200, { intents: intents.intents, mode: "deepseek" });
    } catch (error) {
      const fallback = parseTextCommand(text, graphContext);
      sendJson(response, 200, {
        intents: fallback.intents,
        mode: "deepseek-fallback",
        warning: error.message,
      });
    }
  } catch (error) {
    sendJson(response, 500, { error: error.message });
  }
}

function serveStatic(request, response, pathname) {
  const targetPath = pathname === "/" ? path.join(ROOT, "index.html") : path.join(ROOT, pathname);
  const normalized = path.normalize(targetPath);
  if (!normalized.startsWith(ROOT)) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }
  const relativePath = path.relative(ROOT, normalized);
  if (relativePath.split(path.sep).some((part) => part.startsWith("."))) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }
  if (!fs.existsSync(normalized) || fs.statSync(normalized).isDirectory()) {
    sendJson(response, 404, { error: "Not found" });
    return;
  }
  const ext = path.extname(normalized).toLowerCase();
  response.writeHead(200, { "Content-Type": MIME_TYPES[ext] ?? "application/octet-stream" });
  fs.createReadStream(normalized).pipe(response);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host ?? `${HOST}:${PORT}`}`);

  if (request.method === "GET" && url.pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      llmConfigured: Boolean(process.env.DEEPSEEK_API_KEY),
      provider: "deepseek",
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/intent") {
    await handleIntent(request, response);
    return;
  }

  if (request.method === "GET") {
    serveStatic(request, response, url.pathname);
    return;
  }

  sendJson(response, 405, { error: "Method not allowed" });
});

server.listen(PORT, HOST, () => {
  console.log(`Evacuation demo server running at http://${HOST}:${PORT}`);
  console.log(`DeepSeek enabled: ${Boolean(process.env.DEEPSEEK_API_KEY)}`);
});
