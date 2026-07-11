"use client";
import { useEffect, useState } from "react";

interface Version {
  file: string;
  label: string;
}

export default function VersionsPanel({ chapterId }: { chapterId: string }) {
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [preview, setPreview] = useState<{ file: string; content: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    fetch(`/api/versions?id=${encodeURIComponent(chapterId)}`)
      .then((r) => r.json())
      .then(setVersions)
      .catch(() => setVersions([]));
  }, [open, chapterId, preview]);

  const view = async (file: string) => {
    const r = await fetch(`/api/versions?id=${encodeURIComponent(chapterId)}&v=${encodeURIComponent(file)}`);
    const d = await r.json();
    setPreview({ file, content: d.content ?? "" });
  };

  return (
    <div className="border-l border-[var(--border)] bg-[var(--surface)] flex flex-col" style={{ width: open ? 320 : 44 }}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="px-3 py-2 text-xs text-[var(--muted)] hover:text-[var(--foreground)] border-b border-[var(--border)] text-left"
      >
        {open ? "✕ 버전 기록" : "🕘"}
      </button>
      {open && (
        <div className="flex-1 overflow-y-auto">
          {versions.length === 0 && (
            <p className="p-3 text-xs text-[var(--muted)]">저장된 버전이 없습니다. 편집 후 저장하면 스냅샷이 생깁니다.</p>
          )}
          {versions.map((v) => (
            <button
              key={v.file}
              onClick={() => view(v.file)}
              className={`block w-full text-left px-3 py-2 text-xs border-b border-[var(--border)] hover:bg-[var(--surface-2)] ${
                preview?.file === v.file ? "bg-[var(--surface-2)]" : ""
              }`}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}
      {open && preview && (
        <div className="absolute right-[340px] top-20 bottom-8 w-[40vw] z-20 rounded-lg border border-[var(--border)] bg-[var(--background)] shadow-2xl flex flex-col">
          <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border)] text-xs">
            <span className="font-mono text-[var(--muted)]">{preview.file}</span>
            <button onClick={() => setPreview(null)} className="text-[var(--muted)] hover:text-[var(--foreground)]">
              닫기 ✕
            </button>
          </div>
          <pre className="flex-1 overflow-auto p-3 text-xs font-mono whitespace-pre-wrap">{preview.content}</pre>
        </div>
      )}
    </div>
  );
}
