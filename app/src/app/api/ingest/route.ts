import type { NextRequest } from "next/server";
import { classify, classifyStream, applySuggestion, type Suggestion } from "@/lib/ingest";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/ingest  { name, apply, stream, suggestion? }
// stream=true → SSE: AI 사고과정(thinking) + 최종 제안 스트리밍
// apply=true  → 제안을 vault에 저장
// 둘 다 false → 비스트리밍 분류 제안 반환
export async function POST(req: NextRequest) {
  const body = (await req.json()) as {
    name?: string;
    apply?: boolean;
    stream?: boolean;
    suggestion?: Suggestion;
  };
  if (!body.name) return Response.json({ error: "missing name" }, { status: 400 });
  const name = body.name;

  if (body.apply && body.suggestion) {
    try {
      const saved = await applySuggestion(name, body.suggestion);
      return Response.json({ ok: true, saved });
    } catch (e) {
      return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
    }
  }

  if (body.stream) {
    const encoder = new TextEncoder();
    const send = (ctrl: ReadableStreamDefaultController, obj: unknown) =>
      ctrl.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
    const sse = new ReadableStream({
      async start(controller) {
        try {
          for await (const ev of classifyStream(name)) send(controller, ev);
        } catch (e) {
          send(controller, { type: "error", error: e instanceof Error ? e.message : String(e) });
        }
        controller.close();
      },
    });
    return new Response(sse, {
      headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
    });
  }

  try {
    const suggestion = await classify(name);
    return Response.json({ suggestion });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
