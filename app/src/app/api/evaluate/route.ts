import type { NextRequest } from "next/server";
import { evaluateStream } from "@/lib/evaluate";

export const dynamic = "force-dynamic";
export const maxDuration = 600;

// POST /api/evaluate { target, rubric } → SSE: thinking/text/tool + done{savedPath}
export async function POST(req: NextRequest) {
  const body = (await req.json()) as { target?: string; rubric?: string };
  if (!body.target || !body.rubric) return Response.json({ error: "target과 rubric이 필요합니다." }, { status: 400 });

  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        for await (const ev of evaluateStream(body.target!, body.rubric!)) send(ev);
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
