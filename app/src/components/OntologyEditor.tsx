"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import MermaidView from "@/components/MermaidView";

type View = "split" | "source" | "diagram";

export default function OntologyEditor({ path }: { path: string }) {
  const [value, setValue] = useState("");
  const [conn, setConn] = useState<"connecting" | "live" | "offline">("connecting");
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [flash, setFlash] = useState(false);
  const [view, setView] = useState<View>("split");

  const lastSynced = useRef("");
  const valueRef = useRef("");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  valueRef.current = value;

  const doSave = useCallback(
    async (content: string) => {
      setSave("saving");
      try {
        const res = await fetch("/api/file", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path, content }),
        });
        if (!res.ok) throw new Error();
        lastSynced.current = content;
        setSave("saved");
        setTimeout(() => setSave((s) => (s === "saved" ? "idle" : s)), 1500);
      } catch {
        setSave("error");
      }
    },
    [path],
  );

  // 새로고침/이탈 시 미저장 편집 즉시 flush
  useEffect(() => {
    const flush = () => {
      if (valueRef.current && valueRef.current !== lastSynced.current) {
        navigator.sendBeacon("/api/file", new Blob([JSON.stringify({ path, content: valueRef.current })], { type: "application/json" }));
        lastSynced.current = valueRef.current;
      }
    };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [path]);

  useEffect(() => {
    const es = new EventSource(`/api/watch?path=${encodeURIComponent(path)}`);
    es.onopen = () => setConn("live");
    es.onerror = () => setConn("offline");
    es.onmessage = (e) => {
      const msg = JSON.parse(e.data) as { type: string; content?: string };
      if (msg.type === "open") { setConn("live"); return; }
      if (typeof msg.content !== "string") return;
      if (msg.type === "init") { setValue(msg.content); lastSynced.current = msg.content; return; }
      if (msg.content === valueRef.current) return;
      // 외부(예: AI 채팅) 변경 — 로컬 미저장 편집이 없으면 자동 반영
      if (valueRef.current === lastSynced.current) {
        setValue(msg.content);
        lastSynced.current = msg.content;
        setFlash(true);
        setTimeout(() => setFlash(false), 1200);
      }
    };
    return () => es.close();
  }, [path]);

  const onChange = (v: string) => {
    setValue(v);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => doSave(v), 800);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-2 border-b border-[var(--border)] bg-[var(--surface)] text-xs">
        <span className="font-mono text-[var(--muted)]">{path}</span>
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${conn === "live" ? "bg-[var(--accent-2)]" : conn === "connecting" ? "bg-yellow-400" : "bg-red-400"}`} />
          {conn === "live" ? "실시간" : conn === "connecting" ? "연결 중…" : "끊김"}
        </span>
        {flash && <span className="text-[var(--accent-2)]">↻ AI가 업데이트함</span>}
        <span className="ml-auto text-[var(--muted)]">
          {save === "saving" && "저장 중…"}{save === "saved" && "✓ 저장됨"}{save === "error" && <span className="text-red-400">저장 실패</span>}
        </span>
        <div className="flex rounded-md overflow-hidden border border-[var(--border)]">
          {(["split", "source", "diagram"] as View[]).map((v) => (
            <button key={v} onClick={() => setView(v)} className={`px-2 py-0.5 ${view === v ? "bg-[var(--surface-2)]" : "text-[var(--muted)]"}`}>
              {v === "split" ? "분할" : v === "source" ? "소스" : "다이어그램"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 flex min-h-0">
        {view !== "diagram" && (
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            className={`${view === "split" ? "w-1/2 border-r border-[var(--border)]" : "w-full"} h-full resize-none p-4 bg-[var(--background)] font-mono text-sm leading-relaxed outline-none`}
          />
        )}
        {view !== "source" && (
          <div className={`${view === "split" ? "w-1/2" : "w-full"} h-full bg-[var(--background)]`}>
            <MermaidView code={value || "graph TD\n  A[빈 다이어그램]"} />
          </div>
        )}
      </div>
    </div>
  );
}
