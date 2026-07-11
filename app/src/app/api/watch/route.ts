import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import { safeJoin } from "@/lib/paths";

export const dynamic = "force-dynamic";

// 실시간 파일 감시 (SSE). 700ms 폴링으로 mtime 변화 시 새 내용을 푸시.
// Claude(Edit 도구)나 다른 프로세스가 같은 파일을 바꾸면 브라우저가 즉시 반영.
export async function GET(req: NextRequest) {
  const rel = req.nextUrl.searchParams.get("path");
  if (!rel) return new Response("missing path", { status: 400 });

  let abs: string;
  try {
    abs = safeJoin(rel);
  } catch {
    return new Response("invalid path", { status: 400 });
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let lastMtime = -1;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const send = (obj: unknown) => {
        if (!closed) controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
      };

      const poll = async () => {
        if (closed) return;
        try {
          const stat = await fs.stat(abs);
          if (stat.mtimeMs !== lastMtime) {
            const first = lastMtime === -1;
            lastMtime = stat.mtimeMs;
            const content = await fs.readFile(abs, "utf8");
            send({ type: first ? "init" : "change", content, mtime: stat.mtimeMs });
          }
        } catch {
          /* 파일 쓰기 중일 수 있음 — 다음 폴링에서 재시도 */
        }
        if (!closed) timer = setTimeout(poll, 700);
      };

      send({ type: "open" });
      void poll();

      const close = () => {
        if (closed) return;
        closed = true;
        if (timer) clearTimeout(timer);
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };
      req.signal.addEventListener("abort", close);
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
