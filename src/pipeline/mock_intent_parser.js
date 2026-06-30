function firstMatch(text, pattern) {
  const match = text.match(pattern);
  return match ? match[1] : null;
}

function normalizeText(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[_\-\s:，。,.!?！？]/g, "");
}

function resolveAliasFromContext(text, graphContext, prefer = "any") {
  const normalizedInput = normalizeText(text);
  const candidates = [];

  const pushCandidate = (kind, item, token, scoreBoost = 0) => {
    const normalizedToken = normalizeText(token);
    if (!normalizedToken) {
      return;
    }
    if (normalizedInput.includes(normalizedToken) || normalizedToken.includes(normalizedInput)) {
      candidates.push({
        kind,
        id: item.id,
        score: normalizedToken.length + scoreBoost,
      });
    }
  };

  if (prefer === "any" || prefer === "node") {
    for (const node of graphContext.nodes ?? []) {
      pushCandidate("node", node, node.id, 4);
      pushCandidate("node", node, node.label, 2);
      for (const alias of node.aliases ?? []) {
        pushCandidate("node", node, alias, 6);
      }
    }
  }

  if (prefer === "any" || prefer === "edge") {
    for (const edge of graphContext.edges ?? []) {
      pushCandidate("edge", edge, edge.id, 4);
      pushCandidate("edge", edge, edge.label, 2);
      for (const alias of edge.aliases ?? []) {
        pushCandidate("edge", edge, alias, 6);
      }
    }
  }

  candidates.sort((left, right) => right.score - left.score);
  return candidates[0] ?? null;
}

function resolveAlias(text, graphLike, prefer) {
  if (graphLike?.resolveAlias) {
    return graphLike.resolveAlias(text, { prefer });
  }
  return resolveAliasFromContext(text, graphLike, prefer);
}

function isGenericDoorReference(text) {
  const normalized = normalizeText(text);
  const withoutStatusWords = normalized.replace(
    /(block|close|fire|collapse|slow|smoke|crowd|open|clear|safe|封锁|堵|减速|烟|恢复|放开|正常|门|door|edge)/g,
    "",
  );
  return /(door|门|edge)/i.test(text) && withoutStatusWords.length < 2;
}

export function parseTextCommand(text, graphCore) {
  const raw = String(text).trim();

  if (!raw) {
    return { intents: [] };
  }

  if (/(重置|reset|restore all|全部恢复)/i.test(raw)) {
    return {
      intents: [
        {
          action: "SYSTEM_CTRL",
          target_id: "GLOBAL",
          params: { command: "RESET" },
        },
      ],
    };
  }

  if (/(暂停|pause)/i.test(raw)) {
    return {
      intents: [
        {
          action: "SYSTEM_CTRL",
          target_id: "GLOBAL",
          params: { command: "PAUSE" },
        },
      ],
    };
  }

  if (/(继续|resume)/i.test(raw)) {
    return {
      intents: [
        {
          action: "SYSTEM_CTRL",
          target_id: "GLOBAL",
          params: { command: "RESUME" },
        },
      ],
    };
  }

  if (/(spawn|生成|增加|add)/i.test(raw)) {
    const countText = firstMatch(raw, /(\d+)/);
    const count = Number.parseInt(countText ?? "1", 10);
    const target = resolveAlias(raw, graphCore, "node");
    if (!target) {
      throw new Error("未识别生成位置，请写 room_a / room_b / room_c。");
    }
    return {
      intents: [
        {
          action: "SPAWN_AGENTS",
          target_id: target.id,
          params: { count },
        },
      ],
    };
  }

  let status = null;
  if (/(封锁|堵|block|close|fire|collapse)/i.test(raw)) {
    status = "BLOCKED";
  } else if (/(减速|烟|slow|smoke|crowd)/i.test(raw)) {
    status = "SLOW";
  } else if (/(恢复|放开|正常|open|clear|safe)/i.test(raw)) {
    status = "NORMAL";
  }

  if (status) {
    const prefer = /(door|门|edge)/i.test(raw) ? "edge" : "any";
    const target = resolveAlias(raw, graphCore, prefer);
    if (!target) {
      if (isGenericDoorReference(raw)) {
        throw new Error("Ambiguous target: please specify a door label or id, for example 'block north hub door'.");
      }
      throw new Error("未识别目标，请写 b door / c door / exit。");
    }
    return {
      intents: [
        {
          action: "UPDATE_STATUS",
          target_id: target.id,
          params: { status },
        },
      ],
    };
  }

  throw new Error(`无法解析命令: ${raw}`);
}
