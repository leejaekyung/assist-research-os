"use client";
import { useState } from "react";

export default function SynthesizeButton({
  endpoint = "/api/synthesize",
  hint = "지식 노트·문헌·개념을 하나의 누적 지식으로 통합·갱신",
}: {
  endpoint?: string;
  hint?: string;
} = {}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [thinking, setThinking] = useState("");
  const [showThink, setShowThink] = useState(false);

  const run = async () => {
    if (busy) return;
    setBusy(true); setThinking(""); setStatus("연결 중…");
    try {
      const res = await fetch(endpoint, { method: "POST" });
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n");
        buf = parts.pop() ?? "";
        for (const p of parts) {
          const line = p.replace(/^data: /, "").trim();
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "status") setStatus(ev.text);
          else if (ev.type === "thinking") setThinking((t) => t + ev.text);
          else if (ev.type === "done") setStatus(`✓ 갱신 완료 (${ev.updated}) — 아래 문서가 자동 반영됩니다`);
          else if (ev.type === "error") setStatus("오류: " + ev.error);
        }
      }
    } catch {
      setStatus("네트워크 오류");
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-2 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center gap-3">
        <button onClick={run} disabled={busy} className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">
          {busy ? "통합 중…" : "🔄 누적 갱신 (자료 통합)"}
        </button>
        <span className="text-xs text-[var(--muted)]">{hint}</span>
        {(busy || status) && <span className="text-xs text-[var(--accent)]">{status}{busy && <span className="ml-1 animate-pulse">●</span>}</span>}
        <label className="ml-auto flex items-center gap-1 text-xs text-[var(--muted)] cursor-pointer">
          <input type="checkbox" checked={showThink} onChange={(e) => setShowThink(e.target.checked)} /> 생각 과정
        </label>
      </div>
      {showThink && thinking && (
        <div className="text-[11px] text-[var(--muted)] whitespace-pre-wrap font-mono bg-[var(--background)] rounded p-2 max-h-40 overflow-y-auto">🧠 {thinking}</div>
      )}
    </div>
  );
}
