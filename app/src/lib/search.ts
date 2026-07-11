import fs from "node:fs/promises";
import path from "node:path";
import { safeJoin } from "./paths";
import { parseFrontMatter } from "./frontmatter";

const TEXT_EXT = new Set([".md", ".json", ".csv", ".mmd", ".txt"]);
const SKIP_DIRS = new Set([".versions", "node_modules", ".git", "chat", ".filed"]);

export interface SearchHit {
  path: string;
  route: string | null;
  module: string;
  title: string;
  snippets: string[];
  find: string | null;
}

// 경로 → 모듈/라우트/제목 매핑
function classify(rel: string, raw: string): { module: string; route: string | null; title: string } {
  const base = rel.split("/").pop()!.replace(/\.[^.]+$/, "");
  const fmTitle = () => {
    const { data } = parseFrontMatter(raw);
    return (data.title as string) || (data.term as string) || base;
  };
  if (rel.startsWith("05_Thesis_Chapters/")) return { module: "논문", route: `/thesis/${base}`, title: fmTitle() };
  if (rel.startsWith("03_Concepts/")) return { module: "개념", route: `/concepts/${base}`, title: fmTitle() };
  if (rel === "_data/knowledge-synthesis.md") return { module: "누적지식", route: "/synthesis", title: "누적 지식" };
  if (rel.startsWith("_data/knowledge/")) return { module: "지식", route: `/knowledge/${base}`, title: fmTitle() };
  if (rel.startsWith("_data/artifacts/")) return { module: "아이디어", route: `/artifacts/${base}`, title: fmTitle() };
  if (rel.startsWith("_data/theory/")) return { module: "이론", route: `/theory/${base}`, title: fmTitle() };
  if (rel === "_data/references.json") return { module: "문헌", route: "/references", title: "문헌 매트릭스" };
  if (rel.startsWith("_data/evidence/")) return { module: "실증", route: "/evidence", title: base };
  if (rel.startsWith("06_Figures_Tables/diagrams/")) return { module: "다이어그램", route: `/ontology/${base}`, title: base };
  if (rel.startsWith("06_Figures_Tables/ontology/")) return { module: "캔버스", route: `/canvas/${base.replace(/\.graph$/, "")}`, title: base.replace(/\.graph$/, "") };
  if (rel.startsWith("07_Reviewer_Defense/rubrics/")) return { module: "루브릭", route: `/defense/${base}`, title: fmTitle() };
  if (rel.startsWith("07_Reviewer_Defense/")) return { module: "심사평", route: `/defense/${base}`, title: fmTitle() };
  return { module: "기타", route: null, title: rel };
}

export async function searchVault(query: string): Promise<SearchHit[]> {
  const term = query.trim().toLowerCase();
  if (term.length < 2) return [];
  const hits: SearchHit[] = [];

  const walk = async (relDir: string) => {
    if (hits.length >= 80) return;
    let entries;
    try { entries = await fs.readdir(safeJoin(relDir || "."), { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (hits.length >= 80) return;
      const rel = relDir ? `${relDir}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) await walk(rel);
      } else if (TEXT_EXT.has(path.extname(e.name).toLowerCase())) {
        let raw: string;
        try { raw = await fs.readFile(safeJoin(rel), "utf8"); } catch { continue; }
        if (!raw.toLowerCase().includes(term)) continue;
        const lines = raw.split(/\r?\n/);
        const matched = lines
          .filter((l) => l.toLowerCase().includes(term))
          .map((l) => l.trim().replace(/^[#>\-*\s]+/, "").slice(0, 180))
          .filter((l) => l.length > 0)
          .slice(0, 3);
        if (!matched.length) continue;
        const { module, route, title } = classify(rel, raw);
        const find = route && (route.startsWith("/thesis") || route.startsWith("/concepts") || route.startsWith("/knowledge") || route.startsWith("/artifacts") || route.startsWith("/theory") || route === "/synthesis")
          ? matched[0].slice(0, 80)
          : null;
        hits.push({ path: rel, route, module, title, snippets: matched, find });
      }
    }
  };

  await walk("");
  return hits;
}
