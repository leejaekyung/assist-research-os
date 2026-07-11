"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Reference } from "@/lib/types";

// 문헌 주제(topic) 소분류는 연구마다 다르다. 하드코딩 대신 현재 문헌들이
// 실제로 쓰는 topic 값에서 목록을 만든다(+ 자유 입력). AI 인테이크가 topic 을 채운다.

function Stars({ value, reason, onSet }: { value?: number; reason?: string; onSet: (n: number) => void }) {
  return (
    <span title={reason ?? ""} className="whitespace-nowrap">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          onClick={() => onSet((value ?? 0) === n ? 0 : n)}
          className={`text-sm leading-none ${(value ?? 0) >= n ? "text-yellow-400" : "text-[var(--border)]"} hover:text-yellow-300`}
        >★</button>
      ))}
    </span>
  );
}

export default function ReferencesClient({ initial }: { initial: Reference[] }) {
  const [refs, setRefs] = useState<Reference[]>(initial);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [filter, setFilter] = useState<"all" | "included" | "pending" | "unverified">("all");
  const [sortByStars, setSortByStars] = useState(false);
  const [rating, setRating] = useState(false);
  const [rstatus, setRstatus] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // 현재 문헌들이 쓰는 topic 값의 합집합 (드롭다운 옵션).
  const topics = Array.from(
    new Set(refs.map((r) => r.topic).filter((t): t is string => !!t)),
  ).sort();

  const persist = (next: Reference[]) => {
    setRefs(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setSave("saving");
      try {
        const r = await fetch("/api/references", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(next),
        });
        if (!r.ok) throw new Error();
        setSave("saved");
        setTimeout(() => setSave((s) => (s === "saved" ? "idle" : s)), 1500);
      } catch {
        setSave("error");
      }
    }, 700);
  };

  useEffect(() => () => timer.current && clearTimeout(timer.current), []);

  const update = (i: number, key: keyof Reference, val: unknown) => {
    const next = refs.slice();
    next[i] = { ...next[i], [key]: val };
    persist(next);
  };

  const add = () => {
    persist([
      {
        id: `ref-${Date.now()}`,
        title: "",
        authors: [],
        year: "",
        topic: "",
        screening: "pending",
        verified: false,
        added: new Date().toISOString().slice(0, 10),
      },
      ...refs,
    ]);
  };

  const remove = (i: number) => {
    if (!confirm("이 문헌을 삭제할까요?")) return;
    persist(refs.filter((_, idx) => idx !== i));
  };

  const rate = async () => {
    if (rating) return;
    setRating(true); setRstatus("연결 중…");
    try {
      const res = await fetch("/api/rate-refs", { method: "POST" });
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
          if (ev.type === "status") setRstatus(ev.text);
          else if (ev.type === "done") { setRefs(ev.refs); setRstatus("✓ 별점 평가 완료"); setSortByStars(true); }
          else if (ev.type === "error") setRstatus("오류: " + ev.error);
        }
      }
    } catch { setRstatus("네트워크 오류"); }
    setRating(false);
  };

  const filtered = refs.filter((r) => {
    if (filter === "included") return r.screening === "included";
    if (filter === "pending") return r.screening === "pending";
    if (filter === "unverified") return !r.verified;
    return true;
  });
  const shown = sortByStars
    ? [...filtered].sort((a, b) => (b.relevance_stars ?? 0) - (a.relevance_stars ?? 0))
    : filtered;

  const cell =
    "bg-transparent border border-transparent hover:border-[var(--border)] focus:border-[var(--accent)] rounded px-1.5 py-1 outline-none w-full text-xs";

  return (
    <div>
      <div className="flex items-center gap-3 mb-4">
        <button onClick={add} className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-white text-sm">
          + 문헌 추가
        </button>
        <div className="flex rounded-md overflow-hidden border border-[var(--border)] text-xs">
          {(["all", "included", "pending", "unverified"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-2.5 py-1 ${filter === f ? "bg-[var(--surface-2)]" : "text-[var(--muted)]"}`}
            >
              {f === "all" ? "전체" : f === "included" ? "포함" : f === "pending" ? "미정" : "미검증"}
            </button>
          ))}
        </div>
        <button onClick={rate} disabled={rating} className="px-2.5 py-1 rounded-lg bg-[var(--accent)] text-white text-xs disabled:opacity-50">
          {rating ? "평가 중…" : "★ AI 별점 평가"}
        </button>
        <button onClick={() => setSortByStars((s) => !s)} className={`px-2.5 py-1 rounded-lg border border-[var(--border)] text-xs ${sortByStars ? "text-yellow-400" : "text-[var(--muted)]"}`}>
          별점순
        </button>
        {(rating || rstatus) && <span className="text-xs text-[var(--accent)]">{rstatus}{rating && <span className="ml-1 animate-pulse">●</span>}</span>}
        <span className="ml-auto text-xs text-[var(--muted)]">
          {save === "saving" && "저장 중…"}
          {save === "saved" && "✓ 저장됨"}
          {save === "error" && <span className="text-red-400">저장 실패</span>}
          {save === "idle" && `${shown.length} / ${refs.length}편`}
        </span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-[var(--border)]">
        <table className="w-full text-xs">
          <thead className="bg-[var(--surface)] text-[var(--muted)]">
            <tr className="text-left">
              <th className="px-2 py-2 w-32">저자</th>
              <th className="px-2 py-2 w-14">연도</th>
              <th className="px-2 py-2 min-w-56">제목</th>
              <th className="px-2 py-2 w-24">관련성</th>
              <th className="px-2 py-2 w-36">주제축</th>
              <th className="px-2 py-2 min-w-40">핵심 발견</th>
              <th className="px-2 py-2 min-w-40">인용 가능 문장</th>
              <th className="px-2 py-2 w-20">스크리닝</th>
              <th className="px-2 py-2 w-14">검증</th>
              <th className="px-2 py-2 w-12" title="논문별 키워드맵·온톨로지 캔버스">맵·캔버스</th>
              <th className="px-2 py-2 w-8"></th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const i = refs.indexOf(r);
              return (
                <tr key={r.id} className="border-t border-[var(--border)] align-top">
                  <td>
                    <input
                      className={cell}
                      value={(r.authors ?? []).join(", ")}
                      onChange={(e) => update(i, "authors", e.target.value.split(",").map((s) => s.trim()).filter(Boolean))}
                    />
                  </td>
                  <td>
                    <input className={cell} value={String(r.year ?? "")} onChange={(e) => update(i, "year", e.target.value)} />
                  </td>
                  <td>
                    <input className={cell} value={r.title} onChange={(e) => update(i, "title", e.target.value)} />
                  </td>
                  <td className="pt-1.5">
                    <Stars value={r.relevance_stars} reason={r.relevance_reason} onSet={(n) => update(i, "relevance_stars", n)} />
                  </td>
                  <td>
                    <select
                      className={`${cell} text-[var(--muted)]`}
                      value={r.topic ?? ""}
                      onChange={(e) => update(i, "topic", e.target.value)}
                    >
                      <option value="">—</option>
                      {topics.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <textarea
                      className={`${cell} resize-y min-h-8`}
                      value={r.key_finding ?? ""}
                      onChange={(e) => update(i, "key_finding", e.target.value)}
                    />
                  </td>
                  <td>
                    <textarea
                      className={`${cell} resize-y min-h-8`}
                      value={r.quotable ?? ""}
                      onChange={(e) => update(i, "quotable", e.target.value)}
                    />
                  </td>
                  <td>
                    <select
                      className={cell}
                      value={r.screening ?? "pending"}
                      onChange={(e) => update(i, "screening", e.target.value)}
                    >
                      <option value="pending">미정</option>
                      <option value="included">포함</option>
                      <option value="excluded">제외</option>
                    </select>
                  </td>
                  <td className="text-center pt-2">
                    <input
                      type="checkbox"
                      checked={!!r.verified}
                      onChange={(e) => update(i, "verified", e.target.checked)}
                      title="원문 PDF/DOI로 검증됨"
                    />
                  </td>
                  <td className="text-center pt-1.5 whitespace-nowrap">
                    <Link
                      href={`/references/${r.id}`}
                      title="이 논문의 키워드맵·온톨로지 캔버스 열기"
                      className="text-[var(--muted)] hover:text-[var(--accent)]"
                    >
                      🕸 ⬡
                    </Link>
                  </td>
                  <td className="text-center pt-1">
                    <button onClick={() => remove(i)} className="text-[var(--muted)] hover:text-red-400">
                      ✕
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[11px] text-[var(--muted)]">
        ☑ 검증 = 원문 PDF/DOI로 직접 확인함. §9.1 — 미검증 인용은 논거로 사용 금지. AI 생성 인용 입력 금지.
      </p>
    </div>
  );
}
