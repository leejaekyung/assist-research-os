import { synthesizeStream } from "@/lib/synthesize";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

// POST /api/synthesize → SSE: status/thinking + done
export async function POST() {
  const encoder = new TextEncoder();
  const sse = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      try {
        for await (const ev of synthesizeStream()) send(ev);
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
