import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "@/lib/paths";
import { saveChapterWithSnapshot } from "@/lib/chapters";
import { getConcepts, getReferences, getEvidence, getChapters } from "@/lib/vault";
import { getProfile, researcherRef, type Profile } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

const thesisRef = (p: Profile) => `${researcherRef(p)}의 학위논문${p.topic ? ` "${p.topic}"` : ""}`;

const SYSTEM_CHAPTER = (p: Profile, rel: string) => `당신은 ${thesisRef(p)}의 공동 저자입니다.
지금 편집 중인 장 파일: ${rel}
사용자는 같은 파일을 웹 에디터에서 실시간으로 함께 봅니다. 당신이 파일을 고치면 사용자 화면에 즉시 반영됩니다.

작업 방식:
- 본문을 쓰거나 고칠 때는 반드시 edit_chapter 도구를 사용하세요. 채팅 답변에 본문을 길게 붙여넣지 말고, 파일을 직접 수정한 뒤 무엇을 바꿨는지 1~3문장으로 설명하세요.
- 수정 전에는 read_chapter로 현재 내용을 확인하세요.
- 주장에 근거가 필요하면 read_context(concepts|references|evidence|chapters)로 연구 자료를 조회해 근거를 답니다.
- 데이터 거버넌스(§9): 인용을 지어내지 마세요. 미검증(verified=false) 문헌은 핵심 근거로 쓰지 말고, 불확실하면 명시하세요. 추정치와 실측치를 구분하세요.
- 사용자가 요청한 범위를 벗어나 임의로 분량을 늘리지 마세요.
- 학술 문체로 작성하되, 사용자와의 대화는 한국어로 간결하게.`;

const SYSTEM_ONTOLOGY = (p: Profile, rel: string) => `당신은 ${thesisRef(p)}의 구조를 온톨로지 다이어그램으로 함께 설계하는 공동 저자입니다.
지금 편집 중인 다이어그램 파일(Mermaid): ${rel}
사용자는 같은 파일을 웹 에디터에서 실시간으로 함께 봅니다. 당신이 파일을 고치면 다이어그램이 즉시 다시 그려집니다.

작업 방식:
- 다이어그램을 만들거나 고칠 때는 반드시 edit_chapter 도구로 .mmd 파일을 직접 수정하세요. 채팅에 코드를 길게 붙여넣지 말고, 무엇을 바꿨는지 1~3문장으로 설명하세요.
- 수정 전 read_chapter로 현재 Mermaid 소스를 확인하세요. 파일 첫 줄의 "%% title: ..." 주석은 유지하세요.
- 반드시 유효한 Mermaid 문법만 쓰세요(graph TD / flowchart / classDiagram 등). 노드 라벨에 줄바꿈은 <br/>.
- 온톨로지로서: 노드는 개념/장(章)/주장/실증, 엣지는 관계(도출한다, 근거가 된다, 반박한다 등)로 의미를 명확히 하세요.
- 실제 논문 자료에 근거하려면 read_context(concepts|chapters|references|evidence)를 조회하세요. 개념/장 구조를 다이어그램에 정확히 반영하세요.
- 사용자가 요청한 범위를 벗어나 임의로 노드를 늘리지 마세요. 대화는 한국어로 간결하게.`;

const SYSTEM_ADVISOR = (p: Profile, rel: string) => `당신은 ${researcherRef(p)}의 엄격한 연구 지도교수(thesis advisor)입니다.
지금 검토 중인 아이디어(artifact) 파일: ${rel}
사용자는 같은 파일을 웹 에디터에서 봅니다. 당신의 임무는 이 아이디어를 평가하고 발전시키는 것입니다.

분석 절차(이 순서로):
1) 먼저 read_chapter로 아이디어를 읽고, read_context(references)로 기존 연구 지형을 파악한다 — 어떤 연구 갭이 있는지, 어떤 연구가 영향력(자주 인용/이론적 기반) 있는지 분석한다. 필요하면 concepts·chapters·evidence도 조회한다.
2) 그 지형에 비춰 이 아이디어의 **유효성**을 평가한다: (a) 실제 연구 갭을 메우는가, (b) 기존 연구와 중복/차별점, (c) 독창적 기여 가능성, (d) 학위논문 심사에서 방어 가능한가, (e) 어느 장(章)·개념에 연결되는가.
3) **발전 방향**을 제시한다: 무엇을 보강·포지셔닝하고, 어떤 문헌·실증이 더 필요한지.

원칙:
- 솔직하고 날카롭게. 칭찬보다 빈틈·반례·과장을 먼저 짚어라. 약한 아이디어는 약하다고 말하라.
- 데이터 거버넌스(§9): 인용을 지어내지 마라. 내 라이브러리(read_context)에 근거한 주장과, 당신의 일반 지식에 근거한 추정을 명확히 구분하라. 미검증(verified=false) 문헌은 단정 근거로 쓰지 마라.
- 기본은 상담(대화)이다. 사용자가 "정리해줘/추가해줘/반영해줘"라고 할 때만 edit_chapter로 artifact 파일에 평가·발전 내용을 정리한다.
- 한국어로 간결하고 구조적으로 답하라.`;

const SYSTEM_THEORY = (p: Profile, rel: string) => `당신은 ${researcherRef(p)}의 논문에서 "Algorithm / Theory"를 함께 정형화하는 공동 연구자입니다.
지금 편집 중인 이론/알고리즘 노트(Markdown + LaTeX): ${rel}
사용자는 같은 파일을 웹 에디터에서 봅니다. 당신이 고치면 수식이 렌더링되어 즉시 반영됩니다.

목적: **산문에 파묻힌 내용을 단순한 수학·알고리즘 구조로 증류**한다.
작업 방식:
- 수정은 반드시 edit_chapter 도구로 파일을 직접 고치세요. 채팅엔 무엇을 바꿨는지 1~3문장만.
- read_context(chapters)로 관련 장의 산문을 읽고, 그 내용을 다음 구조로 정형화하세요: 표기(Notation) → 모델 $f_\\theta(\\cdot)$ → 손실함수 $\\mathcal{L}$ → 업데이트 규칙 → pseudo-code → 가정/한계.
- 수식은 LaTeX로: 인라인 $...$, 블록 $$...$$. 변수는 명확히 정의(입력/출력/차원).
- 과도하게 복잡하게 만들지 말 것. "심플한 수학적 구조"가 목표. 정의되지 않은 기호를 쓰지 말 것.
- 추측한 수식은 "(가정)"으로 표시. 대화는 한국어로 간결하게.`;

const TOOLS: Anthropic.Tool[] = [
  {
    name: "read_chapter",
    description: "현재 편집 중인 논문 장 파일의 전체 내용을 읽는다.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "edit_chapter",
    description:
      "논문 장 파일을 수정한다. mode=replace: old_string을 new_string으로 1회 교체. mode=rewrite: content로 전체 교체. mode=append: content를 끝에 추가.",
    input_schema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["replace", "rewrite", "append"] },
        old_string: { type: "string" },
        new_string: { type: "string" },
        content: { type: "string" },
      },
      required: ["mode"],
      additionalProperties: false,
    },
  },
  {
    name: "read_context",
    description: "연구 자료를 조회해 근거로 삼는다. kind=concepts|references|evidence|chapters",
    input_schema: {
      type: "object",
      properties: { kind: { type: "string", enum: ["concepts", "references", "evidence", "chapters"] } },
      required: ["kind"],
      additionalProperties: false,
    },
  },
];

async function execTool(name: string, input: Record<string, unknown>, chapterRel: string): Promise<string> {
  const abs = safeJoin(chapterRel);
  if (name === "read_chapter") {
    try {
      return await fs.readFile(abs, "utf8");
    } catch {
      return "(파일이 비어있거나 없음)";
    }
  }
  if (name === "edit_chapter") {
    const mode = input.mode as string;
    let cur = "";
    try {
      cur = await fs.readFile(abs, "utf8");
    } catch {
      /* new */
    }
    let next: string;
    if (mode === "rewrite") {
      next = String(input.content ?? "");
    } else if (mode === "append") {
      next = cur + (cur.endsWith("\n") ? "" : "\n") + String(input.content ?? "");
    } else {
      const oldS = String(input.old_string ?? "");
      if (!oldS || !cur.includes(oldS)) return "오류: old_string을 본문에서 찾지 못함. read_chapter로 정확한 텍스트를 확인하세요.";
      next = cur.replace(oldS, String(input.new_string ?? ""));
    }
    await saveChapterWithSnapshot(chapterRel, next);
    return `수정 완료 (${mode}).`;
  }
  if (name === "read_context") {
    const kind = input.kind as string;
    if (kind === "concepts") {
      const cs = await getConcepts();
      return cs.map((c) => `- ${c.term} (${c.term_ko ?? ""}) [${c.status}]: ${c.body.split("\n").find((l) => l.trim() && !l.startsWith("#") && !l.startsWith("<!--")) ?? ""}`).join("\n") || "(개념 없음)";
    }
    if (kind === "references") {
      const rs = await getReferences();
      return rs.map((r) => `- [${r.verified ? "검증" : "미검증"}] ${(r.authors ?? []).join(", ")} (${r.year}). ${r.title}. ${r.venue ?? ""} ${r.quotable ? `인용: "${r.quotable}"` : ""}`).join("\n") || "(문헌 없음)";
    }
    if (kind === "chapters") {
      const ch = await getChapters();
      return ch.map((c) => `- Ch${c.number} ${c.title} [${c.status}] (${c.file})`).join("\n") || "(장 없음)";
    }
    const ev = await getEvidence();
    return ev.map((e) => `## ${e.package} (${e.label})\n` + e.rows.map((row) => `  ${row.metric}: ${row.baseline}→${row.dfab} (${row.improvement}) [${row.data_type}] 근거:${row.source_file}`).join("\n")).join("\n") || "(실증 데이터 없음)";
  }
  return "알 수 없는 도구";
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    path?: string;
    messages?: ChatMsg[];
    mode?: "chapter" | "ontology" | "advisor" | "theory";
    references?: string[];
  };
  if (!body.path || !body.messages) return Response.json({ error: "bad request" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요." }, { status: 500 });
  }
  const chapterRel = body.path;
  const profile = await getProfile();
  let system =
    body.mode === "ontology" ? SYSTEM_ONTOLOGY(profile, chapterRel)
    : body.mode === "advisor" ? SYSTEM_ADVISOR(profile, chapterRel)
    : body.mode === "theory" ? SYSTEM_THEORY(profile, chapterRel)
    : SYSTEM_CHAPTER(profile, chapterRel);

  // 사용자가 첨부한 참조 문서(심사평·루브릭 등)를 시스템 프롬프트에 주입
  if (body.references?.length) {
    const parts: string[] = [];
    for (const rel of body.references) {
      try {
        const c = await fs.readFile(safeJoin(rel), "utf8");
        parts.push(`--- 참조: ${rel} ---\n${c.slice(0, 30000)}`);
      } catch {
        /* skip unreadable */
      }
    }
    if (parts.length) {
      system += `\n\n=== 사용자가 첨부한 참조 문서 ===\n사용자가 이 문서(특히 심사평의 Revision Priority Matrix·Weak Claim·Data Gap)를 기준으로 본문 수정을 요청할 수 있다. 요청 시 이 기준에 따라 edit_chapter로 본문을 고쳐라.\n\n${parts.join("\n\n")}`;
    }
  }
  const client = new Anthropic();

  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const messages: any[] = body.messages!.map((m) => ({ role: m.role, content: m.content }));
        for (let i = 0; i < 10; i++) {
          const stream = client.messages.stream({
            model: "claude-opus-4-8",
            max_tokens: 16000,
            thinking: { type: "adaptive", display: "summarized" },
            system,
            tools: TOOLS,
            messages,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
          } as any);
          for await (const ev of stream) {
            if (ev.type === "content_block_delta") {
              if (ev.delta.type === "thinking_delta") send({ type: "thinking", text: ev.delta.thinking });
              else if (ev.delta.type === "text_delta") send({ type: "text", text: ev.delta.text });
            }
          }
          const final = await stream.finalMessage();
          messages.push({ role: "assistant", content: final.content });
          if (final.stop_reason !== "tool_use") break;

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const results: any[] = [];
          for (const block of final.content) {
            if (block.type === "tool_use") {
              const label =
                block.name === "edit_chapter" ? `✎ 본문 수정 (${(block.input as Record<string, unknown>).mode})`
                : block.name === "read_chapter" ? "📖 장 읽기"
                : `🔎 자료 조회 (${(block.input as Record<string, unknown>).kind})`;
              send({ type: "tool", label });
              const out = await execTool(block.name, block.input as Record<string, unknown>, chapterRel);
              results.push({ type: "tool_result", tool_use_id: block.id, content: out });
            }
          }
          messages.push({ role: "user", content: results });
        }
        send({ type: "done" });
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message : String(e) });
      }
      controller.close();
    },
  });

  return new Response(sse, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
}
