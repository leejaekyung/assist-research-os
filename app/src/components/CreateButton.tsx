"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function CreateButton({
  kind,
  label,
  routeBase,
}: {
  kind: "concept" | "knowledge" | "chapter" | "diagram" | "artifact" | "theory" | "graph";
  label: string;
  routeBase: string; // 예: "/concepts"
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [id, setId] = useState("");
  const [num, setNum] = useState("");
  const [err, setErr] = useState("");

  // 파일명/URL은 ASCII 로 안전하게 (제목은 한글 그대로 frontmatter 에 저장됨)
  const slug = (t: string) =>
    t.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");

  const submit = async () => {
    let finalId = id.trim() || slug(title);
    // 한글만 있는 제목 등 ASCII 슬러그가 비면 자동 ID 부여
    if (!finalId) finalId = `${kind}-${Date.now().toString(36).slice(-6)}`;
    if (!/^[a-z0-9-]+$/.test(finalId)) {
      setErr("ID는 영소문자/숫자/하이픈만 가능합니다. (제목은 한글 OK — 비우면 자동 생성)");
      return;
    }
    const res = await fetch("/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id: finalId, title, number: num ? Number(num) : undefined }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error ?? "생성 실패");
      return;
    }
    setOpen(false);
    router.push(`${routeBase}/${finalId}`);
    router.refresh();
  };

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-sm hover:opacity-90"
      >
        + {label}
      </button>
      {open && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50"
          onClick={() => setOpen(false)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border)] rounded-xl p-5 w-96 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="font-medium">{label}</div>
            <input
              autoFocus
              placeholder="제목"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none"
            />
            <input
              placeholder={`ID·파일명 (영문, 비우면 자동: ${slug(title) || "자동생성"})`}
              value={id}
              onChange={(e) => setId(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none font-mono"
            />
            {kind === "chapter" && (
              <input
                placeholder="장 번호 (예: 8)"
                value={num}
                onChange={(e) => setNum(e.target.value)}
                className="w-full px-3 py-2 rounded bg-[var(--background)] border border-[var(--border)] text-sm outline-none"
              />
            )}
            {err && <div className="text-xs text-red-400">{err}</div>}
            <div className="flex justify-end gap-2">
              <button onClick={() => setOpen(false)} className="px-3 py-1.5 text-sm text-[var(--muted)]">
                취소
              </button>
              <button onClick={submit} className="px-3 py-1.5 rounded bg-[var(--accent)] text-white text-sm">
                생성
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
