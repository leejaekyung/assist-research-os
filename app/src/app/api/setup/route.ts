import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin } from "@/lib/paths";
import { getProfile, saveProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

const SYSTEM = (profileJson: string) => `당신은 Research OS(연구 지식 운영체제)의 **온보딩 셋업 도우미**입니다.
처음 설치한 연구자가 이 도구를 자기 연구에 맞게 설정하도록 대화로 돕습니다. 두 가지를 함께 합니다:

1) **프로필 설정** — 연구자가 누구이고 무엇을 연구하는지 대화로 파악해 save_profile 로 저장한다.
   필요한 값: researcher(이름/호칭, 선택)·field(분야)·topic(연구 주제 한 줄, 논문 제목 등)·subtopics(핵심 하위 주제 목록)·brandTitle(사이드바 제목, 기본 "Research OS"). topicShort 는 짧은 라벨.
2) **지식 시딩(RAG)** — 연구자가 자기 연구 배경·핵심 아이디어·기존 노트·자주 쓰는 개념을 이야기하면, 그 내용을 add_knowledge 로 vault에 지식 노트로 저장한다. 이렇게 저장된 노트가 이후 RAG 어시스턴트의 근거가 된다.

진행 방식:
- 친근하고 간결하게, 한 번에 1~2가지만 물어라. 먼저 연구 주제·분야부터 파악한다.
- **topic·field 를 알게 되는 즉시 save_profile 로 저장**하고(부분 저장 가능, 나중에 갱신됨), 이어서 대화하며 subtopics 등을 채운다.
- 연구자가 배경·지식을 풀어놓으면, **핵심을 요약해 add_knowledge 로 저장**하고 무엇을 저장했는지 한 줄로 알린다. 원문을 지어내지 말고 연구자가 준 내용만 정리한다.
- 연구자가 "이제 됐어/시작할래"라고 하면, 저장된 프로필과 지식 노트 수를 요약하고 "왼쪽 메뉴로 연구를 시작하세요 — 언제든 설정 › 프로필에서 수정할 수 있습니다"라고 안내한다.
- 한국어로 대화한다(연구자가 영어로 말하면 영어로).

현재 프로필(JSON):
${profileJson}`;

const slug = (t: string) =>
  t.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

const TOOLS: Anthropic.Tool[] = [
  {
    name: "save_profile",
    description:
      "연구자 프로필을 저장/갱신한다(부분 갱신 가능). topic·field 를 알게 되면 즉시 호출하고, 이후 subtopics 등을 채우며 다시 호출한다.",
    input_schema: {
      type: "object",
      properties: {
        researcher: { type: "string" },
        field: { type: "string" },
        topic: { type: "string" },
        topicShort: { type: "string" },
        subtopics: { type: "array", items: { type: "string" } },
        brandTitle: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "add_knowledge",
    description:
      "연구자가 공유한 지식·배경·아이디어를 vault의 지식 노트로 저장한다(RAG 근거가 됨). 연구자가 준 내용만 정리해 담는다.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        content: { type: "string", description: "마크다운 본문(요약·정리된 지식)." },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["title", "content"],
      additionalProperties: false,
    },
  },
];

async function execTool(name: string, input: Record<string, unknown>): Promise<string> {
  try {
    if (name === "save_profile") {
      const patch: Record<string, unknown> = {};
      for (const k of ["researcher", "field", "topic", "topicShort", "brandTitle"]) {
        if (typeof input[k] === "string") patch[k] = input[k];
      }
      if (Array.isArray(input.subtopics)) patch.subtopics = input.subtopics;
      const saved = await saveProfile(patch);
      return `프로필 저장됨: ${JSON.stringify(saved)}`;
    }
    if (name === "add_knowledge") {
      const title = String(input.title ?? "").trim() || "untitled";
      const id = slug(title) || `note-${title.length}`;
      const tags = Array.isArray(input.tags) ? input.tags : [];
      const today = new Date().toISOString().slice(0, 10);
      const rel = `_data/knowledge/${id}.md`;
      const abs = safeJoin(rel);
      const fm = `---\nid: ${id}\ntitle: ${title}\ncreated: ${today}\nsource: onboarding\ntags: [${tags.join(", ")}]\nlinked_concepts: []\n---\n\n`;
      await fs.mkdir(path.dirname(abs), { recursive: true });
      await fs.writeFile(abs, fm + String(input.content ?? ""), "utf8");
      return `지식 노트 저장됨: ${rel}`;
    }
  } catch (e) {
    return `오류: ${e instanceof Error ? e.message : String(e)}`;
  }
  return "알 수 없는 도구";
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { messages?: ChatMsg[] };
  if (!body.messages) return Response.json({ error: "bad request" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "ANTHROPIC_API_KEY 미설정 — app/.env.local 에 키를 추가하세요." }, { status: 500 });
  }
  const system = SYSTEM(JSON.stringify(await getProfile()));
  const client = new Anthropic();
  const encoder = new TextEncoder();

  const sse = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(o)}\n\n`));
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const messages: any[] = body.messages!.map((m) => ({ role: m.role, content: m.content }));
        for (let i = 0; i < 10; i++) {
          const stream = client.messages.stream({
            model: "claude-opus-4-8",
            max_tokens: 8000,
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
              const inp = block.input as Record<string, unknown>;
              const label =
                block.name === "save_profile" ? "☺ 프로필 저장" : `✎ 지식 저장 (${inp.title ?? ""})`;
              send({ type: "tool", label });
              const out = await execTool(block.name, inp);
              if (block.name === "save_profile") send({ type: "profile-saved" });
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
