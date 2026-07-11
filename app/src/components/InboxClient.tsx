"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { InboxFile } from "@/lib/vault";

const ICON: Record<string, string> = {
  pdf: "📕", doc: "📘", text: "📝", image: "🖼", model: "🧊", data: "📊", other: "📦",
};

interface Suggestion {
  module: string;
  destination: string;
  filename: string;
  title: string;
  summary: string;
  fields?: { key: string; value: string }[];
  confidence?: string;
  note?: string;
}

function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function InboxClient({ initial }: { initial: InboxFile[] }) {
  const router = useRouter();
  const [files, setFiles] = useState<InboxFile[]>(initial);
  const [drag, setDrag] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [sug, setSug] = useState<Record<string, Suggestion | { error: string }>>({});
  const [thinking, setThinking] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    const r = await fetch("/api/inbox");
    setFiles(await r.json());
    router.refresh();
  };

  const upload = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploading(true);
    setNotice("");
    const fd = new FormData();
    Array.from(list).forEach((f) => fd.append("files", f));
    try {
      const res = await fetch("/api/inbox", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (d?.duplicates?.length) {
        setNotice(`⏭ 중복 ${d.duplicates.length}건은 이미 있어 저장하지 않았습니다: ${d.duplicates.map((x: { name: string }) => x.name).join(", ")}`);
      }
      await refresh();
    } finally {
      setUploading(false);
    }
  };

  const remove = async (name: string, action: "delete" | "file") => {
    if (action === "delete" && !confirm(`${name} 삭제?`)) return;
    setBusy(name);
    await fetch(`/api/inbox?name=${encodeURIComponent(name)}&action=${action}`, { method: "DELETE" });
    setSug((s) => { const c = { ...s }; delete c[name]; return c; });
    await refresh();
    setBusy(null);
  };

  // 스트리밍 분류: AI 사고과정(thinking)을 실시간으로 받아 화면에 표시
  const ingest = async (name: string) => {
    setBusy(name);
    setThinking((t) => ({ ...t, [name]: "" }));
    setStatus((s) => ({ ...s, [name]: "연결 중…" }));
    setSug((s) => { const c = { ...s }; delete c[name]; return c; });
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, stream: true }),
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
          if (ev.type === "thinking") setThinking((t) => ({ ...t, [name]: (t[name] ?? "") + ev.text }));
          else if (ev.type === "status") setStatus((s) => ({ ...s, [name]: ev.text }));
          else if (ev.type === "done") { setSug((s) => ({ ...s, [name]: ev.suggestion })); setStatus((s) => ({ ...s, [name]: "" })); }
          else if (ev.type === "error") { setSug((s) => ({ ...s, [name]: { error: ev.error } })); setStatus((s) => ({ ...s, [name]: "" })); }
        }
      }
    } catch (e) {
      setSug((s) => ({ ...s, [name]: { error: e instanceof Error ? e.message : "네트워크 오류" } }));
    }
    setBusy(null);
  };

  const apply = async (name: string) => {
    setBusy(name);
    const r = await fetch("/api/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, apply: true, suggestion: sug[name] }),
    });
    const d = await r.json();
    if (r.ok) {
      // 원본은 applySuggestion 이 종류별 폴더로 이미 이동함 → 목록만 갱신
      setSug((s) => { const c = { ...s }; delete c[name]; return c; });
      await refresh();
    } else {
      alert(d.error ?? "저장 실패");
    }
    setBusy(null);
  };

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={`rounded-xl border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${
          drag ? "border-[var(--accent)] bg-[var(--accent)]/5" : "border-[var(--border)] bg-[var(--surface)]"
        }`}
      >
        <input ref={inputRef} type="file" multiple hidden onChange={(e) => upload(e.target.files)} />
        <div className="text-3xl mb-2">⬇</div>
        <div className="text-sm">{uploading ? "업로드 중…" : "파일을 여기로 드래그하거나 클릭해 선택"}</div>
        <div className="text-xs text-[var(--muted)] mt-1">
          PDF · Word/한글 · txt/md · 이미지/도면 · 3D모델 · 데이터 — 무엇이든
        </div>
      </div>

      {notice && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-yellow-500/10 border border-yellow-500/40 px-3 py-2 text-xs text-yellow-300">
          <span className="flex-1">{notice}</span>
          <button onClick={() => setNotice("")} className="hover:text-white">✕</button>
        </div>
      )}

      <div className="mt-6 space-y-2">
        {files.length === 0 && <p className="text-sm text-[var(--muted)]">Inbox가 비었습니다. 파일을 던져주세요.</p>}
        {files.map((f) => {
          const s = sug[f.name];
          const think = thinking[f.name];
          const stat = status[f.name];
          const isBusy = busy === f.name;
          return (
            <div key={f.name} className="rounded-lg border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-center gap-3 px-4 py-3">
                <span className="text-xl">{ICON[f.category]}</span>
                <div className="min-w-0">
                  <div className="text-sm truncate">{f.name}</div>
                  <div className="text-xs text-[var(--muted)]">{f.category} · {fmtSize(f.size)}</div>
                </div>
                <div className="ml-auto flex items-center gap-2">
                  <button
                    onClick={() => ingest(f.name)}
                    disabled={isBusy}
                    className="text-xs px-2.5 py-1.5 rounded-lg bg-[var(--accent)] text-white disabled:opacity-50"
                  >
                    {isBusy ? "분석 중…" : "🤖 AI 정리 제안"}
                  </button>
                  <button onClick={() => remove(f.name, "file")} className="text-xs px-2 py-1.5 rounded-lg border border-[var(--border)] text-[var(--muted)]" title="처리 완료로 보관(.filed)">보관</button>
                  <button onClick={() => remove(f.name, "delete")} className="text-xs px-2 py-1.5 text-[var(--muted)] hover:text-red-400">✕</button>
                </div>
              </div>

              {/* AI 생각 과정 (실시간) */}
              {(isBusy || think) && (
                <ThinkingPanel live={isBusy} status={stat} text={think ?? ""} />
              )}

              {/* 에러 */}
              {s && "error" in s && (
                <div className="px-4 py-3 border-t border-[var(--border)] text-xs text-red-400">{s.error}</div>
              )}

              {/* 최종 제안 */}
              {s && !("error" in s) && (
                <div className="px-4 py-3 border-t border-[var(--border)] text-xs space-y-1.5">
                  <div>
                    <span className="text-[var(--muted)]">제안 위치:</span>{" "}
                    <span className="font-mono text-[var(--accent-2)]">{s.destination}</span>{" "}
                    <span className="text-[var(--muted)]">({s.module})</span>
                    {s.confidence && <span className="ml-2 text-[var(--muted)]">신뢰도 {s.confidence}</span>}
                  </div>
                  <div><span className="text-[var(--muted)]">제목:</span> {s.title}</div>
                  <div className="text-[var(--muted)] leading-relaxed">{s.summary}</div>
                  {s.fields && s.fields.length > 0 && (
                    <div className="flex flex-col gap-0.5 text-[var(--muted)]">
                      {s.fields.map((f2, i) => (
                        <span key={i}><span className="text-[var(--foreground)]">{f2.key}</span>: {f2.value}</span>
                      ))}
                    </div>
                  )}
                  {s.note && <div className="text-yellow-400">⚠ {s.note}</div>}
                  <div className="pt-1">
                    <button onClick={() => apply(f.name)} disabled={isBusy} className="text-xs px-2.5 py-1.5 rounded-lg bg-[var(--accent-2)] text-black font-medium disabled:opacity-50">
                      이대로 저장 → vault
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ThinkingPanel({ live, status, text }: { live: boolean; status?: string; text: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [text]);
  return (
    <div className="border-t border-[var(--border)] bg-[var(--background)]">
      <div className="flex items-center gap-2 px-4 py-1.5 text-[11px] text-[var(--muted)]">
        <span>{live ? "🧠 생각하는 중" : "🧠 생각 과정"}</span>
        {live && status && <span className="text-[var(--accent)]">{status}</span>}
        {live && <span className="ml-auto animate-pulse">●</span>}
      </div>
      {text && (
        <div ref={ref} className="px-4 pb-3 max-h-56 overflow-y-auto text-[11px] leading-relaxed text-[var(--muted)] whitespace-pre-wrap font-mono">
          {text}
        </div>
      )}
    </div>
  );
}
