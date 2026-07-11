"use client";
import { useRef, useState } from "react";
import type { EvidenceFile, EvidenceRow } from "@/lib/types";

const DATA_TYPE_COLOR: Record<string, string> = {
  measured: "text-[var(--accent-2)]",
  estimate: "text-yellow-400",
  pending: "text-red-400",
};

function PackageTable({ initial }: { initial: EvidenceFile }) {
  const [ev, setEv] = useState<EvidenceFile>(initial);
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const persist = (next: EvidenceFile) => {
    setEv(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setSave("saving");
      try {
        const r = await fetch("/api/evidence", {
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

  const update = (i: number, key: keyof EvidenceRow, val: string) => {
    const rows = ev.rows.slice();
    rows[i] = { ...rows[i], [key]: val };
    persist({ ...ev, rows });
  };
  const addRow = () =>
    persist({
      ...ev,
      rows: [...ev.rows, { metric: "", baseline: "", dfab: "", improvement: "", data_type: "pending", confidence: "보완 필요" }],
    });
  const removeRow = (i: number) => persist({ ...ev, rows: ev.rows.filter((_, idx) => idx !== i) });

  const cell =
    "bg-transparent border border-transparent hover:border-[var(--border)] focus:border-[var(--accent)] rounded px-1.5 py-1 outline-none w-full text-xs";

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[var(--border)]">
        <span className="font-semibold">{ev.package}</span>
        <span className="text-xs text-[var(--muted)]">{ev.label}</span>
        <span className="ml-auto text-xs text-[var(--muted)]">
          {save === "saving" && "저장 중…"}
          {save === "saved" && "✓ 저장됨"}
          {save === "error" && <span className="text-red-400">저장 실패</span>}
        </span>
        <button onClick={addRow} className="text-xs px-2 py-1 rounded bg-[var(--surface-2)]">
          + 행
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-[var(--muted)] text-left">
            <tr>
              <th className="px-2 py-1.5">지표</th>
              <th className="px-2 py-1.5 w-20">기존</th>
              <th className="px-2 py-1.5 w-20">DFAB</th>
              <th className="px-2 py-1.5 w-24">개선율</th>
              <th className="px-2 py-1.5 min-w-40">근거 파일</th>
              <th className="px-2 py-1.5 min-w-28">계산식</th>
              <th className="px-2 py-1.5 w-24">유형</th>
              <th className="px-2 py-1.5 w-20">신뢰도</th>
              <th className="px-2 py-1.5 w-6"></th>
            </tr>
          </thead>
          <tbody>
            {ev.rows.map((row, i) => (
              <tr key={i} className="border-t border-[var(--border)]">
                <td><input className={cell} value={row.metric} onChange={(e) => update(i, "metric", e.target.value)} /></td>
                <td><input className={cell} value={row.baseline ?? ""} onChange={(e) => update(i, "baseline", e.target.value)} /></td>
                <td><input className={cell} value={row.dfab ?? ""} onChange={(e) => update(i, "dfab", e.target.value)} /></td>
                <td><input className={cell} value={row.improvement ?? ""} onChange={(e) => update(i, "improvement", e.target.value)} /></td>
                <td><input className={cell} value={row.source_file ?? ""} onChange={(e) => update(i, "source_file", e.target.value)} /></td>
                <td><input className={`${cell} font-mono`} value={row.calculation ?? ""} onChange={(e) => update(i, "calculation", e.target.value)} /></td>
                <td>
                  <select className={`${cell} ${DATA_TYPE_COLOR[row.data_type ?? ""] ?? ""}`} value={row.data_type ?? "pending"} onChange={(e) => update(i, "data_type", e.target.value)}>
                    <option value="measured">실측</option>
                    <option value="estimate">추정</option>
                    <option value="pending">미정</option>
                  </select>
                </td>
                <td><input className={cell} value={row.confidence ?? ""} onChange={(e) => update(i, "confidence", e.target.value)} /></td>
                <td className="text-center"><button onClick={() => removeRow(i)} className="text-[var(--muted)] hover:text-red-400">✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function EvidenceClient({ initial }: { initial: EvidenceFile[] }) {
  return (
    <div className="space-y-5">
      {initial.map((ev) => (
        <PackageTable key={ev.package} initial={ev} />
      ))}
    </div>
  );
}
