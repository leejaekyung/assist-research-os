import type { NextRequest } from "next/server";
import { graphGenStream, graphGenStreamForRef } from "@/lib/graphgen";
import { getReferenceById } from "@/lib/vault";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/graph-gen { instruction }       → 전역 논문 구조 그래프 SSE
// POST /api/graph-gen { ref, instruction? } → 단일 논문 그래프 SSE
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { instruction?: string; ref?: string };
  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        if (body.ref) {
          const ref = await getReferenceById(body.ref);
          if (!ref) send({ type: "error", error: "논문을 찾을 수 없습니다." });
          else for await (const ev of graphGenStreamForRef(ref, body.instruction)) send(ev);
        } else {
          for await (const ev of graphGenStream(body.instruction ?? "")) send(ev);
        }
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
