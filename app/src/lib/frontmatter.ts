// 의존성 없는 최소 frontmatter 파서 — 우리 템플릿이 쓰는 단순 YAML(key: value, [a, b])만 처리.
export type FrontMatter = Record<string, unknown>;

export function parseFrontMatter(raw: string): { data: FrontMatter; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) return { data: {}, body: raw };
  const data: FrontMatter = {};
  for (const line of m[1].split(/\r?\n/)) {
    const mm = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (!mm) continue;
    data[mm[1]] = parseValue(mm[2].trim());
  }
  return { data, body: m[2] ?? "" };
}

function parseValue(val: string): unknown {
  if (val === "") return "";
  if (/^\[.*\]$/.test(val)) {
    const inner = val.slice(1, -1).trim();
    return inner ? inner.split(",").map((s) => unquote(s.trim())) : [];
  }
  if (val === "true" || val === "false") return val === "true";
  if (/^-?\d+$/.test(val)) return Number(val);
  return unquote(val);
}

function unquote(s: string): string {
  return s.replace(/^["']|["']$/g, "");
}

export function stringifyFrontMatter(data: FrontMatter, body: string): string {
  const lines = Object.entries(data).map(([k, v]) =>
    Array.isArray(v) ? `${k}: [${v.join(", ")}]` : `${k}: ${v ?? ""}`,
  );
  return `---\n${lines.join("\n")}\n---\n\n${body.replace(/^\n+/, "")}`;
}
