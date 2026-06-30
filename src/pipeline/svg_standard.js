export const SVG_STANDARD = {
  groups: {
    spaces: "layer_spaces",
    doors: "layer_doors",
    obstacles: "layer_obstacles",
  },
  allowedTags: {
    spaces: ["rect", "polygon", "path"],
    doors: ["line", "rect"],
    obstacles: ["rect", "polygon", "path"],
  },
  dataAttributes: {
    label: "data-label",
    aliases: "data-aliases",
    type: "data-type",
  },
  render: {
    doorStatusClass: {
      NORMAL: "normal",
      SLOW: "slow",
      BLOCKED: "blocked",
    },
  },
};

export function canonicalGroupId(role) {
  return SVG_STANDARD.groups[role];
}

export function matchesGroupRole(groupId, role) {
  const normalized = String(groupId ?? "").toLowerCase();
  return normalized === SVG_STANDARD.groups[role] || normalized.includes(role);
}

export function svgStandardSummary() {
  return {
    groups: SVG_STANDARD.groups,
    allowedTags: SVG_STANDARD.allowedTags,
    dataAttributes: SVG_STANDARD.dataAttributes,
  };
}
