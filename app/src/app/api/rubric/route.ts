import type { NextRequest } from "next/server";
import { rubricStream, rubricFromReviewsStream } from "@/lib/rubric";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/rubric
//   { fromOpenReview:true, query }     → 유사 논문 실제 리뷰에서 루브릭 합성
//   { instruction, source? }           → 설명/참고문서로 루브릭 추정
export async function POST(req: NextRequest) {
  const body = (await req.json()) as { instruction?: string; source?: string; fromOpenReview?: boolean; query?: string };
  if (body.fromOpenReview ? !body.query : !body.instruction) {
    return Response.json({ error: "query 또는 instruction이 필요합니다." }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        const gen = body.fromOpenReview
          ? rubricFromReviewsStream(body.query!)
          : rubricStream(body.instruction!, body.source || undefined);
        for await (const ev of gen) send(ev);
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
