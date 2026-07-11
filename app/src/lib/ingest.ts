import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import mammoth from "mammoth";
import { safeJoin } from "./paths";
import { categorize } from "./vault";
import { getProfile, researchContext, type Profile } from "./profile";

export interface Suggestion {
  module: "knowledge" | "concept" | "thesis" | "reference" | "evidence";
  filename: string;
  title: string;
  summary: string;
  fields: { key: string; value: string }[];
  confidence: "high" | "medium" | "low";
  note: string;
  destination?: string; // 서버가 계산해 채움
}

const IMAGE_MIME: Record<string, "image/jpeg" | "image/png" | "image/gif" | "image/webp"> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp",
};

const MODULES = `
- knowledge: 회의록·메모·아이디어·GPT 로그·일반 노트 → _data/knowledge/
- concept: 핵심 개념의 정의/이론 논의 → 03_Concepts/
- thesis: 논문 장(章)의 초안 텍스트 (서론·문헌리뷰·이론·방법론·사례분석·논의·결론) → 05_Thesis_Chapters/
- reference: 외부 논문/참고문헌 (저자·연도·제목이 있는 학술 출처) → _data/references.json
- evidence: 비용·공기·품질 등 실증 수치 데이터 → 04_Empirical_Data (수동 검토 필요)
`;

const buildSystem = (p: Profile) => `당신은 이 연구 운영체제(Research OS)의 파일 인테이크 분류기다. ${researchContext(p)}
사용자가 던진 파일을 읽고, 아래 6개 모듈 중 가장 적절한 곳으로 분류한다.
${MODULES}
규칙:
- summary는 한국어 3~4문장. 핵심 주장/내용/이 연구와의 관련성을 담는다.
- filename은 영소문자/숫자/하이픈(kebab-case)만. 내용을 잘 나타내되 간결하게.
- reference로 분류하면 fields에 authors, year, title, venue, doi, topic 을 채운다. topic 은 이 문헌이 속하는 주제 소분류를 나타내는 짧은 kebab-case 라벨(예: "methodology", "background")로, 위 연구 주제에 맞게 스스로 명명한다.
- thesis로 분류하면 fields에 chapter(예: ch1~ch7 또는 추정 장 제목)를 채운다.
- 데이터 거버넌스(§9): AI가 출처를 지어내지 않는다. 불확실하면 note에 "검증 필요"를 명시하고 confidence를 low로 둔다.
- 추정치와 실측치를 구분해 note에 적는다.`;

const SCHEMA = {
  type: "object",
  properties: {
    module: { type: "string", enum: ["knowledge", "concept", "thesis", "reference", "evidence"] },
    filename: { type: "string" },
    title: { type: "string" },
    summary: { type: "string" },
    fields: {
      type: "array",
      items: {
        type: "object",
        properties: { key: { type: "string" }, value: { type: "string" } },
        required: ["key", "value"],
        additionalProperties: false,
      },
    },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    note: { type: "string" },
  },
  required: ["module", "filename", "title", "summary", "fields", "confidence", "note"],
  additionalProperties: false,
};

const TEXT_LIMIT = 60000;

// 파일에서 Anthropic 메시지 content 블록과 (가능하면) 추출 텍스트를 만든다. (Inbox 파일)
export function extractContent(name: string) {
  return extractContentFromPath(`_inbox/${name}`);
}

// 임의의 vault 상대경로에서 content 블록을 만든다. (장·다이어그램·Inbox 등 무엇이든)
export async function extractContentFromPath(
  rel: string,
): Promise<{ blocks: Anthropic.ContentBlockParam[]; text: string | null; supported: boolean }> {
  const abs = safeJoin(rel);
  const name = rel.split("/").pop() ?? rel;
  const { ext, category } = categorize(name);

  if (category === "text" || category === "data") {
    const raw = (await fs.readFile(abs, "utf8")).slice(0, TEXT_LIMIT);
    return { blocks: [{ type: "text", text: `파일명: ${name}\n\n---\n${raw}` }], text: raw, supported: true };
  }
  if (category === "pdf") {
    const data = (await fs.readFile(abs)).toString("base64");
    return {
      blocks: [{ type: "document", source: { type: "base64", media_type: "application/pdf", data } }],
      text: null,
      supported: true,
    };
  }
  if (category === "image" && IMAGE_MIME[ext]) {
    const data = (await fs.readFile(abs)).toString("base64");
    return {
      blocks: [{ type: "image", source: { type: "base64", media_type: IMAGE_MIME[ext], data } }],
      text: null,
      supported: true,
    };
  }
  if (ext === "docx") {
    const { value } = await mammoth.extractRawText({ path: abs });
    const text = value.slice(0, TEXT_LIMIT);
    return { blocks: [{ type: "text", text: `파일명: ${name}\n\n---\n${text}` }], text, supported: true };
  }
  // hwp, 3D 모델, 기타 바이너리 → 텍스트 추출 불가, 파일명만으로 분류
  return {
    blocks: [
      {
        type: "text",
        text: `파일명: ${name}\n(이 파일은 텍스트 추출이 불가능한 형식입니다. 파일명만으로 분류하고, note에 "내용 수동 확인 필요"를 적으세요.)`,
      },
    ],
    text: null,
    supported: false,
  };
}

export async function classify(name: string): Promise<Suggestion> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요. (또는 대화 중 Claude에게 _inbox 정리를 맡기세요)");
  }
  const client = new Anthropic();
  const { blocks } = await extractContent(name);

  const msg = await client.messages.create({
    model: "claude-opus-4-8",
    max_tokens: 8000,
    thinking: { type: "adaptive" },
    system: buildSystem(await getProfile()),
    messages: [
      {
        role: "user",
        content: [...blocks, { type: "text", text: "이 파일을 분류하고 메타데이터를 추출하라." }],
      },
    ],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
  } as Anthropic.MessageCreateParamsNonStreaming);

  const textBlock = msg.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") throw new Error("분류 결과 없음");
  const sug = JSON.parse(textBlock.text) as Suggestion;
  sug.destination = destinationFor(sug);
  return sug;
}

export type StreamEvent =
  | { type: "thinking"; text: string }
  | { type: "status"; text: string }
  | { type: "done"; suggestion: Suggestion };

// 스트리밍 분류 — AI의 요약된 사고 과정(thinking)을 실시간으로 흘려보낸다.
export async function* classifyStream(name: string): AsyncGenerator<StreamEvent> {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error("ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요.");
  }
  const client = new Anthropic();
  yield { type: "status", text: "파일에서 내용 추출 중…" };
  const { blocks } = await extractContent(name);

  yield { type: "status", text: "Claude(opus-4-8) 분석 시작…" };
  const stream = client.messages.stream({
    model: "claude-opus-4-8",
    max_tokens: 8000,
    thinking: { type: "adaptive", display: "summarized" },
    system: buildSystem(await getProfile()),
    messages: [
      { role: "user", content: [...blocks, { type: "text", text: "이 파일을 분류하고 메타데이터를 추출하라." }] },
    ],
    output_config: { format: { type: "json_schema", schema: SCHEMA } },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any);

  for await (const event of stream) {
    if (event.type === "content_block_delta" && event.delta.type === "thinking_delta") {
      yield { type: "thinking", text: event.delta.thinking };
    }
  }

  const final = await stream.finalMessage();
  const textBlock = final.content.find((b) => b.type === "text");
  if (!textBlock || textBlock.type !== "text") throw new Error("분류 결과 없음");
  const sug = JSON.parse(textBlock.text) as Suggestion;
  sug.destination = destinationFor(sug);
  yield { type: "done", suggestion: sug };
}

function destinationFor(s: Suggestion): string {
  switch (s.module) {
    case "knowledge": return `_data/knowledge/${s.filename}.md`;
    case "concept": return `03_Concepts/${s.filename}.md`;
    case "thesis": return `05_Thesis_Chapters/${s.filename}.md`;
    case "reference": return `_data/references.json (+ 02_Literature/)`;
    case "evidence": return `_data/knowledge/${s.filename}.md (실증 후보 — 수동 검토)`;
  }
}

const today = () => new Date().toISOString().slice(0, 10);
const field = (s: Suggestion, k: string) => s.fields.find((f) => f.key === k)?.value ?? "";

// 원본 파일을 종류에 맞는 폴더로 이동·보관하고, 그 새 경로를 반환.
async function archiveOriginal(name: string, module: string, topic: string): Promise<string> {
  const { category } = categorize(name);
  let destDir: string;
  if (module === "reference" && category === "pdf") destDir = `02_Literature/${topic || "general"}`;
  else if (category === "image") destDir = "06_Figures_Tables/originals";
  else if (category === "model") destDir = "04_Empirical_Data/_models";
  else if (category === "data") destDir = "04_Empirical_Data/_data";
  else destDir = "_originals"; // doc/pdf/text/기타 원고·메모
  const destRel = `${destDir}/${name}`;
  await fs.mkdir(path.dirname(safeJoin(destRel)), { recursive: true });
  try {
    await fs.rename(safeJoin(`_inbox/${name}`), safeJoin(destRel));
  } catch {
    /* 이미 이동됐거나 접근 불가 — 무시 */
  }
  return destRel;
}

// 제안을 vault에 실제로 반영한다.
export async function applySuggestion(name: string, s: Suggestion): Promise<string> {
  const { text } = await extractContent(name);
  const body = text ? `\n\n## 추출 원문 (자동)\n\n${text}` : "";

  if (s.module === "reference") {
    return applyReference(name, s);
  }

  const archived = await archiveOriginal(name, s.module, "");

  let rel: string;
  let content: string;
  if (s.module === "concept") {
    rel = `03_Concepts/${s.filename}.md`;
    content = `---\nid: ${s.filename}\nterm: ${s.title}\nterm_ko: \nstatus: draft\ncategory: supporting\nrelated: []\nupdated: ${today()}\nsource_file: ${archived}\n---\n\n## Definition / 정의\n${s.summary}\n\n## Difference from prior research / 선행연구와 차이\n\n## Role in thesis / 논문 내 역할\n\n## Empirical grounding / 실증 근거\n\n## Anticipated reviewer questions / 예상 심사 질문\n${body}`;
  } else if (s.module === "thesis") {
    rel = `05_Thesis_Chapters/${s.filename}.md`;
    content = `---\nid: ${s.filename}\nnumber: 0\ntitle: ${s.title}\nstatus: drafting\nupdated: ${today()}\nsource_file: ${archived}\nchapter_hint: ${field(s, "chapter")}\n---\n\n## Argument / 핵심 주장\n${s.summary}\n\n## Outline / 아웃라인\n\n## Draft / 초안${body}`;
  } else {
    // knowledge + evidence(fallback)
    rel = `_data/knowledge/${s.filename}.md`;
    const tags = s.module === "evidence" ? "[evidence, 실증후보]" : "[]";
    content = `---\nid: ${s.filename}\ntitle: ${s.title}\ncreated: ${today()}\nsource: reading\ntags: ${tags}\nlinked_concepts: []\nsource_file: ${archived}\nconfidence: ${s.confidence}\n---\n\n${s.summary}\n\n> 정리 메모: ${s.note}${body}`;
  }

  await fs.writeFile(safeJoin(rel), content, "utf8");
  return rel;
}

async function applyReference(name: string, s: Suggestion): Promise<string> {
  const refsPath = safeJoin("_data/references.json");
  let refs: Record<string, unknown>[] = [];
  try {
    refs = JSON.parse(await fs.readFile(refsPath, "utf8"));
  } catch {
    refs = [];
  }
  const topic = field(s, "topic") || "general";
  // 원본(PDF 등)을 02_Literature/<topic>/ 로 이동·보관
  const pdf = await archiveOriginal(name, "reference", topic);
  refs.unshift({
    id: s.filename,
    type: "article",
    authors: field(s, "authors") ? field(s, "authors").split(/[,;]/).map((a) => a.trim()) : [],
    year: field(s, "year"),
    title: field(s, "title") || s.title,
    venue: field(s, "venue"),
    doi: field(s, "doi"),
    topic,
    key_finding: s.summary,
    quotable: "",
    screening: "pending",
    verified: false, // §9.1 — 원문 검증 전까지 false
    pdf,
    added: today(),
  });
  await fs.writeFile(refsPath, JSON.stringify(refs, null, 2) + "\n", "utf8");
  return "_data/references.json";
}
