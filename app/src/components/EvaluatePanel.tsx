"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { renderMarkdown } from "@/lib/md";

interface Target { label: string; path: string }
interface RubricOpt { id: string; title: string; file: string }

export default function EvaluatePanel({ targets, rubrics }: { targets: Target[]; rubrics: RubricOpt[] }) {
  const router = useRouter();
  const [target, setTarget] = useState(targets[0]?.path ?? "");
  const [rubric, setRubric] = useState(rubrics[0]?.file ?? "");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [thinking, setThinking] = useState("");
  const [result, setResult] = useState("");
  const [saved, setSaved] = useState<{ path: string; score: string } | null>(null);
  const [showThink, setShowThink] = useState(false);
  const resRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (resRef.current) resRef.current.scrollTop = resRef.current.scrollHeight;
  }, [result]);

  const run = async () => {
    if (!target || !rubric || busy) return;
    setBusy(true); setThinking(""); setResult(""); setSaved(null); setStatus("연결 중…");
    try {
      const res = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, rubric }),
      });
      if (!res.body) throw new Error("스트림 없음");
      const reader = res.body.getReader();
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
          else if (ev.type === "text") setResult((r) => r + ev.text);
          else if (ev.type === "tool") setStatus(ev.label);
          else if (ev.type === "done") { setSaved({ path: ev.savedPath, score: ev.score }); setStatus(""); router.refresh(); }
          else if (ev.type === "error") { setResult((r) => r + `\n\n⚠ ${ev.error}`); setStatus(""); }
        }
      }
    } catch (e) {
      setResult((r) => r + `\n\n⚠ ${e instanceof Error ? e.message : "오류"}`);
    }
    setBusy(false);
  };

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
          평가 대상 (원고)
          <select value={target} onChange={(e) => setTarget(e.target.value)} className="min-w-64 px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] outline-none">
            {targets.map((t) => <option key={t.path} value={t.path}>{t.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-[var(--muted)]">
          루브릭 (채점 기준)
          <select value={rubric} onChange={(e) => setRubric(e.target.value)} className="min-w-56 px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] outline-none">
            {rubrics.map((r) => <option key={r.file} value={r.file}>{r.title}</option>)}
          </select>
        </label>
        <button onClick={run} disabled={busy || !target} className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">
          {busy ? "평가 중…" : "🧑‍⚖️ 심사 평가 실행"}
        </button>
        {(busy || status) && <span className="text-xs text-[var(--accent)] pb-2">{status}{busy && <span className="ml-1 animate-pulse">●</span>}</span>}
        <label className="ml-auto flex items-center gap-1 text-xs text-[var(--muted)] pb-2 cursor-pointer">
          <input type="checkbox" checked={showThink} onChange={(e) => setShowThink(e.target.checked)} /> 생각 과정
        </label>
      </div>

      {showThink && thinking && (
        <div className="mt-3 text-[11px] text-[var(--muted)] whitespace-pre-wrap font-mono bg-[var(--background)] rounded p-2 max-h-40 overflow-y-auto">🧠 {thinking}</div>
      )}

      {(result || saved) && (
        <div className="mt-3">
          {saved && (
            <div className="mb-2 text-xs">
              <span className="text-[var(--accent-2)]">✓ 저장됨</span> · 점수 <b>{saved.score}</b> ·{" "}
              <a className="text-[var(--accent)] underline font-mono" href={`/defense/${saved.path.split("/").pop()?.replace(".md", "")}`}>{saved.path}</a>
            </div>
          )}
          <div ref={resRef} className="max-h-[60vh] overflow-y-auto rounded-lg bg-[var(--background)] p-4 text-sm" dangerouslySetInnerHTML={{ __html: renderMarkdown(result) }} />
        </div>
      )}
    </div>
  );
}
