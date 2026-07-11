"use client";
import { useState } from "react";

export default function AutoNoteButton({
  path,
  domain = "research",
  label,
}: {
  path: string;
  domain?: "research";
  label: string;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setMsg("정리 중…");
    try {
      const r = await fetch("/api/auto-note", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domain, path, label }),
      });
      const d = await r.json();
      if (d.error) setMsg("오류: " + d.error);
      else setMsg(d.notes?.length ? `✓ 누적지식에 ${d.notes.length}개 노트 추가` : "추가할 새로운 점 없음");
    } catch {
      setMsg("네트워크 오류");
    }
    setBusy(false);
  };

  return (
    <span className="flex items-center gap-2">
      <button
        onClick={run}
        disabled={busy}
        title="이 문서의 새롭거나 중요한 점을 AI가 누적지식에 노트합니다"
        className="text-xs px-2 py-1 rounded bg-[var(--surface-2)] text-[var(--accent-2)] hover:opacity-80 disabled:opacity-50"
      >
        {busy ? "정리 중…" : "❖ 누적지식에 반영"}
      </button>
      {msg && <span className="text-[10px] text-[var(--muted)]">{msg}</span>}
    </span>
  );
}
