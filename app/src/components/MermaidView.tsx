"use client";
import { useEffect, useRef, useState } from "react";

let initialized = false;
let counter = 0;

export default function MermaidView({ code }: { code: string }) {
  const [svg, setSvg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = (await import("mermaid")).default;
        if (!initialized) {
          mermaid.initialize({ startOnLoad: false, theme: "dark", securityLevel: "loose" });
          initialized = true;
        }
        const { svg } = await mermaid.render(`mmd-${++counter}`, code);
        if (!cancelled) { setSvg(svg); setErr(""); }
      } catch (e) {
        if (!cancelled) setErr(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { cancelled = true; };
  }, [code]);

  return (
    <div className="h-full overflow-auto p-4 flex items-start justify-center">
      {svg ? (
        <div className="[&_svg]:max-w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      ) : (
        <div className="text-xs text-[var(--muted)]">렌더링 중…</div>
      )}
      {err && (
        <div className="fixed bottom-2 left-2 right-2 mx-auto max-w-lg rounded bg-red-500/15 border border-red-500/40 text-red-300 text-[11px] p-2 font-mono">
          Mermaid 오류: {err}
        </div>
      )}
    </div>
  );
}
