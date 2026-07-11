import fs from "node:fs/promises";
import path from "node:path";
import { VAULT_ROOT, safeJoin } from "./paths";
import { parseFrontMatter } from "./frontmatter";
import type { Reference, Concept, EvidenceFile, Chapter } from "./types";

async function exists(abs: string): Promise<boolean> {
  try {
    await fs.access(abs);
    return true;
  } catch {
    return false;
  }
}

async function listFiles(relDir: string, ext: string): Promise<string[]> {
  const abs = safeJoin(relDir);
  if (!(await exists(abs))) return [];
  const entries = await fs.readdir(abs, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && e.name.endsWith(ext) && !e.name.startsWith("."))
    .map((e) => `${relDir}/${e.name}`);
}

// ---------- Concepts ----------
export async function getConcepts(): Promise<Concept[]> {
  const files = await listFiles("03_Concepts", ".md");
  const out: Concept[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const { data, body } = parseFrontMatter(raw);
    out.push({
      id: String(data.id ?? path.basename(rel, ".md")),
      term: String(data.term ?? path.basename(rel, ".md")),
      term_ko: data.term_ko as string | undefined,
      status: data.status as string | undefined,
      category: data.category as string | undefined,
      related: (data.related as string[]) ?? [],
      updated: data.updated as string | undefined,
      body,
      file: rel,
    });
  }
  return out.sort((a, b) => a.term.localeCompare(b.term));
}

// ---------- References ----------
export async function getReferences(): Promise<Reference[]> {
  const abs = safeJoin("_data/references.json");
  if (!(await exists(abs))) return [];
  try {
    return JSON.parse(await fs.readFile(abs, "utf8")) as Reference[];
  } catch {
    return [];
  }
}

export async function getReferenceById(id: string): Promise<Reference | null> {
  const refs = await getReferences();
  return refs.find((r) => r.id === id) ?? null;
}

export async function saveReferences(refs: Reference[]): Promise<void> {
  await fs.writeFile(
    safeJoin("_data/references.json"),
    JSON.stringify(refs, null, 2) + "\n",
    "utf8",
  );
}

// ---------- Evidence ----------
export async function getEvidence(): Promise<EvidenceFile[]> {
  const files = await listFiles("_data/evidence", ".json");
  const out: EvidenceFile[] = [];
  for (const rel of files) {
    try {
      out.push(JSON.parse(await fs.readFile(safeJoin(rel), "utf8")) as EvidenceFile);
    } catch {
      /* skip malformed */
    }
  }
  // 실증 패키지는 이름순 정렬 (연구마다 패키지 집합이 다르므로 고정 순서를 두지 않는다).
  return out.sort((a, b) => a.package.localeCompare(b.package));
}

// ---------- Chapters ----------
export async function getChapters(): Promise<Chapter[]> {
  const files = await listFiles("05_Thesis_Chapters", ".md");
  const out: Chapter[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const { data } = parseFrontMatter(raw);
    const id = String(data.id ?? path.basename(rel, ".md"));
    out.push({
      id,
      number: Number(data.number ?? 0),
      title: String(data.title ?? id),
      status: data.status as string | undefined,
      updated: data.updated as string | undefined,
      file: rel,
      versionCount: await countVersions(id),
    });
  }
  return out.sort((a, b) => a.number - b.number);
}

export async function getChapterByFile(rel: string): Promise<{ raw: string; rel: string } | null> {
  const abs = safeJoin(rel);
  if (!(await exists(abs))) return null;
  return { raw: await fs.readFile(abs, "utf8"), rel };
}

async function countVersions(chapterId: string): Promise<number> {
  const dir = safeJoin(`05_Thesis_Chapters/.versions/${chapterId}`);
  if (!(await exists(dir))) return 0;
  const files = await fs.readdir(dir);
  return files.filter((f) => f.endsWith(".md")).length;
}

// ---------- Knowledge ----------
export interface KnowledgeNote {
  id: string;
  title: string;
  created?: string;
  source?: string;
  tags?: string[];
  file: string;
}

export async function getKnowledge(): Promise<KnowledgeNote[]> {
  const files = await listFiles("_data/knowledge", ".md");
  const out: KnowledgeNote[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const { data } = parseFrontMatter(raw);
    out.push({
      id: String(data.id ?? path.basename(rel, ".md")),
      title: String(data.title ?? path.basename(rel, ".md")),
      created: data.created as string | undefined,
      source: data.source as string | undefined,
      tags: (data.tags as string[]) ?? [],
      file: rel,
    });
  }
  return out;
}

// ---------- Inbox ----------
export type InboxCategory = "doc" | "pdf" | "text" | "image" | "model" | "data" | "other";

export interface InboxFile {
  name: string;
  size: number;
  ext: string;
  category: InboxCategory;
  uploaded: number; // mtimeMs
  hasSuggestion: boolean;
}

const CAT_MAP: Record<string, InboxCategory> = {
  pdf: "pdf",
  doc: "doc", docx: "doc", hwp: "doc", hwpx: "doc", rtf: "doc",
  txt: "text", md: "text", markdown: "text",
  png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image", svg: "image", bmp: "image", tif: "image", tiff: "image",
  stl: "model", step: "model", stp: "model", "3dm": "model", obj: "model", gh: "model", igs: "model", iges: "model", ifc: "model", fbx: "model", dxf: "model", dwg: "model",
  csv: "data", xlsx: "data", xls: "data", json: "data", ris: "data", bib: "data",
};

export function categorize(name: string): { ext: string; category: InboxCategory } {
  const ext = (name.split(".").pop() ?? "").toLowerCase();
  return { ext, category: CAT_MAP[ext] ?? "other" };
}

export async function getInbox(): Promise<InboxFile[]> {
  const abs = safeJoin("_inbox");
  if (!(await exists(abs))) return [];
  const entries = await fs.readdir(abs, { withFileTypes: true });
  const out: InboxFile[] = [];
  const names = new Set(entries.filter((e) => e.isFile()).map((e) => e.name));
  for (const e of entries) {
    if (!e.isFile() || e.name.startsWith(".") || e.name.endsWith(".ingest.json")) continue;
    const stat = await fs.stat(path.join(abs, e.name));
    const { ext, category } = categorize(e.name);
    out.push({
      name: e.name,
      size: stat.size,
      ext,
      category,
      uploaded: stat.mtimeMs,
      hasSuggestion: names.has(`${e.name}.ingest.json`),
    });
  }
  return out.sort((a, b) => b.uploaded - a.uploaded);
}

// ---------- Artifacts (아이디어) ----------
export interface Artifact {
  id: string;
  title: string;
  status?: string; // seed | developing | promising | parked
  tags?: string[];
  created?: string;
  file: string;
}

export async function getArtifacts(): Promise<Artifact[]> {
  const files = await listFiles("_data/artifacts", ".md");
  const out: Artifact[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const { data } = parseFrontMatter(raw);
    out.push({
      id: String(data.id ?? path.basename(rel, ".md")),
      title: String(data.title ?? path.basename(rel, ".md")),
      status: data.status as string | undefined,
      tags: (data.tags as string[]) ?? [],
      created: data.created as string | undefined,
      file: rel,
    });
  }
  return out.sort((a, b) => (b.created ?? "").localeCompare(a.created ?? ""));
}

// ---------- Algorithm / Theory ----------
export interface TheoryNote {
  id: string;
  title: string;
  tags?: string[];
  created?: string;
  file: string;
}

export async function getTheory(): Promise<TheoryNote[]> {
  const files = await listFiles("_data/theory", ".md");
  const out: TheoryNote[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const { data } = parseFrontMatter(raw);
    out.push({
      id: String(data.id ?? path.basename(rel, ".md")),
      title: String(data.title ?? path.basename(rel, ".md")),
      tags: (data.tags as string[]) ?? [],
      created: data.created as string | undefined,
      file: rel,
    });
  }
  return out.sort((a, b) => (b.created ?? "").localeCompare(a.created ?? ""));
}

// ---------- Diagrams (Ontology) ----------
export interface Diagram {
  id: string;
  title: string;
  file: string;
}

export async function getDiagrams(): Promise<Diagram[]> {
  const files = await listFiles("06_Figures_Tables/diagrams", ".mmd");
  const out: Diagram[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const m = /^%%\s*title:\s*(.+)$/m.exec(raw.split("\n")[0] ?? "");
    out.push({
      id: path.basename(rel, ".mmd"),
      title: m ? m[1].trim() : path.basename(rel, ".mmd"),
      file: rel,
    });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

// ---------- Reviewer Defense (평가) ----------
export interface Rubric {
  id: string;
  title: string;
  total?: string;
  file: string;
}

export interface Evaluation {
  id: string;
  title: string;
  target?: string;
  score?: string;
  date?: string;
  file: string;
}

export async function getRubrics(): Promise<Rubric[]> {
  const files = await listFiles("07_Reviewer_Defense/rubrics", ".md");
  const out: Rubric[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const title = /^title:\s*(.+)$/m.exec(raw)?.[1]?.trim();
    const total = /^total:\s*(.+)$/m.exec(raw)?.[1]?.trim();
    out.push({ id: path.basename(rel, ".md"), title: title ?? path.basename(rel, ".md"), total, file: rel });
  }
  return out;
}

export async function getEvaluations(): Promise<Evaluation[]> {
  const files = await listFiles("07_Reviewer_Defense", ".md");
  const out: Evaluation[] = [];
  for (const rel of files) {
    const raw = await fs.readFile(safeJoin(rel), "utf8");
    const { data } = parseFrontMatter(raw);
    out.push({
      id: String(data.id ?? path.basename(rel, ".md")),
      title: String(data.title ?? path.basename(rel, ".md")),
      target: data.target as string | undefined,
      score: data.score as string | undefined,
      date: data.date as string | undefined,
      file: rel,
    });
  }
  return out.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

// ---------- Ontology Graph (Palantir-style canvas) ----------
export interface GraphSummary {
  id: string;
  title: string;
  file: string;
  nodeCount: number;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface GraphData {
  title: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  nodes: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  edges: any[];
  file: string;
}

export async function getGraphs(): Promise<GraphSummary[]> {
  const files = await listFiles("06_Figures_Tables/ontology", ".graph.json");
  const out: GraphSummary[] = [];
  for (const rel of files) {
    try {
      const g = JSON.parse(await fs.readFile(safeJoin(rel), "utf8"));
      out.push({
        id: path.basename(rel, ".graph.json"),
        title: g.title ?? path.basename(rel, ".graph.json"),
        file: rel,
        nodeCount: Array.isArray(g.nodes) ? g.nodes.length : 0,
      });
    } catch {
      /* skip malformed */
    }
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

export async function getGraph(id: string): Promise<GraphData | null> {
  const rel = `06_Figures_Tables/ontology/${id}.graph.json`;
  try {
    const g = JSON.parse(await fs.readFile(safeJoin(rel), "utf8"));
    return { title: g.title ?? id, nodes: g.nodes ?? [], edges: g.edges ?? [], file: rel };
  } catch {
    return null;
  }
}

// 캔버스에서 재사용할 vault 엔터티 목록
export interface Entity { kind: string; label: string; path: string }
export async function getEntities(): Promise<Entity[]> {
  const [concepts, chapters, evidence, artifacts, theory] = await Promise.all([
    getConcepts(), getChapters(), getEvidence(), getArtifacts(), getTheory(),
  ]);
  return [
    ...concepts.map((c) => ({ kind: "concept", label: c.term, path: c.file })),
    ...chapters.map((c) => ({ kind: "chapter", label: `Ch${c.number} ${c.title}`, path: c.file })),
    ...evidence.map((e) => ({ kind: "evidence", label: `${e.package} ${e.label ?? ""}`, path: `_data/evidence/${e.package}.json` })),
    ...artifacts.map((a) => ({ kind: "idea", label: a.title, path: a.file })),
    ...theory.map((t) => ({ kind: "theory", label: t.title, path: t.file })),
  ];
}

// ---------- Dashboard stats ----------
export async function getStats() {
  const [concepts, refs, evidence, chapters, knowledge] = await Promise.all([
    getConcepts(),
    getReferences(),
    getEvidence(),
    getChapters(),
    getKnowledge(),
  ]);
  const evidenceRows = evidence.reduce((n, e) => n + e.rows.length, 0);
  const pendingEvidence = evidence.reduce(
    (n, e) => n + e.rows.filter((r) => r.data_type === "pending").length,
    0,
  );
  return {
    concepts: concepts.length,
    conceptsLocked: concepts.filter((c) => c.status === "locked").length,
    references: refs.length,
    referencesVerified: refs.filter((r) => r.verified).length,
    referencesIncluded: refs.filter((r) => r.screening === "included").length,
    evidenceRows,
    pendingEvidence,
    chapters: chapters.length,
    chaptersDone: chapters.filter((c) => c.status === "done").length,
    knowledge: knowledge.length,
    vaultRoot: VAULT_ROOT,
  };
}
