"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { renderMarkdown } from "@/lib/md";

interface Target { label: string; path: string }

export default function RubricGenerator({ targets }: { targets: Target[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"describe" | "openreview">("describe");
  const [instruction, setInstruction] = useState("");
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState("");
  const [saved, setSaved] = useState<string | null>(null);

  const run = async () => {
    const ready = mode === "openreview" ? query.trim() : instruction.trim();
    if (!ready || busy) return;
    setBusy(true); setPreview(""); setSaved(null); setStatus("연결 중…");
    try {
      const res = await fetch("/api/rubric", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "openreview" ? { fromOpenReview: true, query } : { instruction, source },
        ),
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
          else if (ev.type === "text") setPreview((r) => r + ev.text);
          else if (ev.type === "done") { setSaved(ev.savedPath); setStatus(""); router.refresh(); }
          else if (ev.type === "error") { setPreview((r) => r + `\n⚠ ${ev.error}`); setStatus(""); }
        }
      }
    } catch (e) {
      setPreview((r) => r + `\n⚠ ${e instanceof Error ? e.message : "오류"}`);
    }
    setBusy(false);
  };

  return (
    <div className="mt-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-4">
      <button onClick={() => setOpen((o) => !o)} className="text-sm text-[var(--accent)]">
        🪄 AI로 새 루브릭 생성 {open ? "▾" : "▸"}
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <div className="flex rounded-md overflow-hidden border border-[var(--border)] text-xs w-fit">
            {(["describe", "openreview"] as const).map((m) => (
              <button key={m} onClick={() => setMode(m)} className={`px-3 py-1 ${mode === m ? "bg-[var(--surface-2)]" : "text-[var(--muted)]"}`}>
                {m === "describe" ? "설명 기반(추정)" : "OpenReview 리뷰 기반"}
              </button>
            ))}
          </div>

          {mode === "describe" ? (
            <>
              <p className="text-xs text-[var(--muted)]">평가 기준을 설명하면 AI가 분야·저널 심사 관점을 추정해 루브릭을 설계합니다.</p>
              <textarea
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="예: Automation in Construction 시스템 논문 심사 기준 / 박사 이론장 심사 기준"
                rows={2}
                className="w-full resize-none rounded-lg bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-sm outline-none"
              />
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
                  참고 문서(선택)
                  <select value={source} onChange={(e) => setSource(e.target.value)} className="px-2 py-1.5 rounded bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] outline-none">
                    <option value="">없음</option>
                    {targets.map((t) => <option key={t.path} value={t.path}>{t.label}</option>)}
                  </select>
                </label>
                <button onClick={run} disabled={busy || !instruction.trim()} className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">
                  {busy ? "생성 중…" : "생성"}
                </button>
                {(busy || status) && <span className="text-xs text-[var(--accent)]">{status}{busy && <span className="ml-1 animate-pulse">●</span>}</span>}
              </div>
            </>
          ) : (
            <>
              <p className="text-xs text-[var(--muted)]">
                유사 논문 키워드로 검색 → OpenReview의 <b>실제 동료심사 리뷰</b>를 수집 → 반복되는 평가 차원으로 루브릭을 합성합니다.
                (OpenReview는 주로 ICLR·NeurIPS 등 AI 학회 리뷰를 공개 — ML/AI 키워드가 잘 맞습니다.)
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="예: physics informed neural network / springback prediction deep learning / edge AI manufacturing"
                  className="flex-1 min-w-72 rounded-lg bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-sm outline-none"
                />
                <button onClick={run} disabled={busy || !query.trim()} className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">
                  {busy ? "수집·생성 중…" : "리뷰 수집 → 생성"}
                </button>
              </div>
              {(busy || status) && <div className="text-xs text-[var(--accent)]">{status}{busy && <span className="ml-1 animate-pulse">●</span>}</div>}
            </>
          )}
          {saved && (
            <div className="text-xs">
              <span className="text-[var(--accent-2)]">✓ 저장됨</span> ·{" "}
              <a className="text-[var(--accent)] underline font-mono" href={`/defense/${saved.split("/").pop()?.replace(".md", "")}`}>{saved}</a> · 편집해서 바로 평가에 사용하세요.
            </div>
          )}
          {preview && (
            <div className="max-h-80 overflow-y-auto rounded-lg bg-[var(--background)] p-3 text-sm" dangerouslySetInnerHTML={{ __html: renderMarkdown(preview) }} />
          )}
        </div>
      )}
    </div>
  );
}
