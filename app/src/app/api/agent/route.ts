import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { safeJoin, toRel } from "@/lib/paths";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface ChatMsg {
  role: "user" | "assistant";
  content: string;
}

// Tier A 볼트 에이전트 — vault 파일만 읽고/쓰고/정리한다(터미널·네트워크 없음 → 안전).
const SYSTEM = (route: string) => `당신은 Research OS(연구 지식 운영체제)의 볼트 어시스턴트입니다.
연구자의 평문 파일 vault를 직접 읽고·정리하고·작성해 연구를 돕습니다. 지금 사용자는 화면 경로 "${route}" 에 있습니다.

vault 구조(요약):
- 03_Concepts/ (핵심 개념) · 05_Thesis_Chapters/ (논문 장) · 02_Literature/ (문헌) · 04_Empirical_Data/ (실증 데이터)
- _data/knowledge/ (지식 노트) · _data/artifacts/ (아이디어) · _data/theory/ (이론·수식) · _data/knowledge-synthesis.md (누적지식)
- _inbox/ (미분류 자료 인테이크) · 06_Figures_Tables/ (그림·도표·온톨로지)

작업 방식:
- 도구로 vault 파일을 직접 다룬다: list_dir(목록)·read_file(읽기)·write_file(생성/덮어쓰기)·edit_file(부분 교체)·move_file(이동).
- 사용자가 "이거/이 페이지"라고 하면 현재 경로("${route}")에 해당하는 파일을 우선 대상으로 삼는다. 예: /concepts/<id> → 03_Concepts/<id>.md, /thesis/<id> → 05_Thesis_Chapters/<id>.md, /knowledge/<id> → _data/knowledge/<id>.md.
- 수정·생성·이동 전 read_file/list_dir로 현재 상태를 확인한다. 파일을 고치면 무엇을 바꿨는지 1~3문장으로 설명한다.
- 데이터 거버넌스: 내용을 지어내지 말고, 기존 내용을 보존·발전시킨다. 추정과 사실을 구분한다. 삭제처럼 되돌리기 어려운 작업은 실행 전 사용자에게 확인을 구한다(파일 삭제 도구는 제공되지 않음).
- 한국어로 간결하게 대화한다.`;

const TOOLS: Anthropic.Tool[] = [
  {
    name: "list_dir",
    description: "vault 상대경로 디렉터리의 파일·하위폴더 목록을 반환한다. 예: dir='03_Concepts'",
    input_schema: { type: "object", properties: { dir: { type: "string" } }, required: ["dir"], additionalProperties: false },
  },
  {
    name: "read_file",
    description: "vault 상대경로 파일의 전체 내용을 읽는다.",
    input_schema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false },
  },
  {
    name: "write_file",
    description: "vault 상대경로 파일을 생성하거나 전체 내용을 덮어쓴다.",
    input_schema: {
      type: "object",
      properties: { path: { type: "string" }, content: { type: "string" } },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "edit_file",
    description: "파일에서 old_string 을 new_string 으로 1회 교체한다(부분 수정).",
    input_schema: {
      type: "object",
      properties: { path: { type: "string" }, old_string: { type: "string" }, new_string: { type: "string" } },
      required: ["path", "old_string", "new_string"],
      additionalProperties: false,
    },
  },
  {
    name: "move_file",
    description: "파일을 src 에서 dest 로 이동(또는 이름변경)한다. 예: _inbox 자료를 정리해 폴더로.",
    input_schema: {
      type: "object",
      properties: { src: { type: "string" }, dest: { type: "string" } },
      required: ["src", "dest"],
      additionalProperties: false,
    },
  },
];

async function execTool(name: string, input: Record<string, unknown>): Promise<string> {
  try {
    if (name === "list_dir") {
      const dir = String(input.dir ?? "");
      const abs = safeJoin(dir);
      const entries = await fs.readdir(abs, { withFileTypes: true });
      return (
        entries
          .filter((e) => !e.name.startsWith("."))
          .map((e) => (e.isDirectory() ? `📁 ${e.name}/` : `📄 ${e.name}`))
          .join("\n") || "(빈 폴더)"
      );
    }
    if (name === "read_file") {
      const abs = safeJoin(String(input.path ?? ""));
      return (await fs.readFile(abs, "utf8")).slice(0, 40000);
    }
    if (name === "write_file") {
      const rel = String(input.path ?? "");
      const abs = safeJoin(rel);
      await fs.mkdir(path.dirname(abs), { recursive: true });
      await fs.writeFile(abs, String(input.content ?? ""), "utf8");
      return `저장 완료: ${rel}`;
    }
    if (name === "edit_file") {
      const abs = safeJoin(String(input.path ?? ""));
      const cur = await fs.readFile(abs, "utf8");
      const oldS = String(input.old_string ?? "");
      if (!oldS || !cur.includes(oldS)) return "오류: old_string 을 찾지 못함. read_file 로 정확한 텍스트를 확인하세요.";
      await fs.writeFile(abs, cur.replace(oldS, String(input.new_string ?? "")), "utf8");
      return "수정 완료(edit).";
    }
    if (name === "move_file") {
      const srcAbs = safeJoin(String(input.src ?? ""));
      const destRel = String(input.dest ?? "");
      const destAbs = safeJoin(destRel);
      await fs.mkdir(path.dirname(destAbs), { recursive: true });
      await fs.rename(srcAbs, destAbs);
      return `이동 완료 → ${toRel(destAbs)}`;
    }
  } catch (e) {
    return `오류: ${e instanceof Error ? e.message : String(e)}`;
  }
  return "알 수 없는 도구";
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { messages?: ChatMsg[]; route?: string };
  if (!body.messages) return Response.json({ error: "bad request" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "ANTHROPIC_API_KEY 미설정 — .env.local 에 키를 추가하세요." }, { status: 500 });
  }
  const system = SYSTEM(body.route ?? "/");
  const client = new Anthropic();

  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const messages: any[] = body.messages!.map((m) => ({ role: m.role, content: m.content }));
        for (let i = 0; i < 12; i++) {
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
              const inp = block.input as Record<string, unknown>;
              const label =
                block.name === "list_dir" ? `📂 목록 (${inp.dir})`
                : block.name === "read_file" ? `📖 읽기 (${inp.path})`
                : block.name === "write_file" ? `✎ 저장 (${inp.path})`
                : block.name === "edit_file" ? `✎ 수정 (${inp.path})`
                : block.name === "move_file" ? `➡ 이동 (${inp.src})`
                : block.name;
              send({ type: "tool", label });
              const out = await execTool(block.name, inp);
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
