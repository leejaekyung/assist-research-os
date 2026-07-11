import type { NextRequest } from "next/server";
import { keywordMapStream, keywordMapStreamForRef } from "@/lib/keywordmap";
import { getReferenceById } from "@/lib/vault";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/keyword-map            → 전역(코퍼스) 키워드 맵 SSE
// POST /api/keyword-map { ref }    → 단일 논문 키워드 맵 SSE
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as { ref?: string };
  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(o)}\n\n`));
      try {
        if (body.ref) {
          const ref = await getReferenceById(body.ref);
          if (!ref) send({ type: "error", error: "논문을 찾을 수 없습니다." });
          else for await (const ev of keywordMapStreamForRef(ref)) send(ev);
        } else {
          for await (const ev of keywordMapStream()) send(ev);
        }
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message : String(e) });
      }
      controller.close();
    },
  });
  return new Response(sse, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
