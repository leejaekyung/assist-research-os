import { rateRefsStream } from "@/lib/rate-refs";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/rate-refs → SSE: status/thinking + done{refs}
export async function POST() {
  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(o)}\n\n`));
      try {
        for await (const ev of rateRefsStream()) send(ev);
      } catch (e) {
        send({ type: "error", error: e instanceof Error ? e.message : String(e) });
      }
      controller.close();
    },
  });
  return new Response(sse, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" } });
}
