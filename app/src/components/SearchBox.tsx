"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect } from "react";

export default function SearchBox() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState("");

  useEffect(() => { setQ(sp.get("q") ?? ""); }, [sp]);

  const go = () => {
    const v = q.trim();
    if (v.length >= 2) router.push(`/search?q=${encodeURIComponent(v)}`);
  };

  return (
    <div className="px-3 pt-3">
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") go(); }}
        placeholder="🔍 전체 검색…"
        className="w-full px-3 py-1.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs outline-none focus:border-[var(--accent)]"
      />
    </div>
  );
}
