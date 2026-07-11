"use client";
import { useEffect, useState } from "react";

interface GitFileChange {
  status: string;
  path: string;
}
interface GitStatus {
  available: boolean;
  branch: string;
  remote: string | null;
  lastCommit: { short: string; author: string; date: string; message: string } | null;
  changed: GitFileChange[];
  changedCount: number;
  ahead: number;
  behind: number;
  clean: boolean;
  error?: string;
}
interface ActionResult {
  ok: boolean;
  message: string;
  output?: string;
}

// porcelain XY 코드 → 사람이 읽을 한글 라벨
function changeLabel(code: string): string {
  const c = code.trim();
  if (c === "??") return "신규";
  if (c.includes("D")) return "삭제";
  if (c.includes("A")) return "추가";
  if (c.includes("R")) return "이름변경";
  if (c.includes("M")) return "수정";
  return c || "변경";
}

export default function GitSyncPanel() {
  const [status, setStatus] = useState<GitStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"push" | "pull" | null>(null);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<ActionResult | null>(null);
  const [showFiles, setShowFiles] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch("/api/git");
      setStatus(await r.json());
    } catch {
      setStatus({
        available: false,
        branch: "",
        remote: null,
        lastCommit: null,
        changed: [],
        changedCount: 0,
        ahead: 0,
        behind: 0,
        clean: true,
        error: "상태를 불러올 수 없습니다.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const run = async (action: "push" | "pull") => {
    if (busy) return;
    setBusy(action);
    setResult(null);
    try {
      const r = await fetch("/api/git", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "push" ? { action, message } : { action }),
      });
      const d: ActionResult = await r.json();
      setResult(d);
      if (d.ok && action === "push") setMessage("");
    } catch {
      setResult({ ok: false, message: "요청 실패" });
    } finally {
      setBusy(null);
      load();
    }
  };

  if (loading && !status) {
    return <p className="text-sm text-[var(--muted)]">상태 확인 중…</p>;
  }

  if (status && !status.available) {
    return (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="text-sm text-red-400">{status.error ?? "git 저장소가 아닙니다."}</div>
      </div>
    );
  }

  const s = status!;

  return (
    <div>
      <p className="text-sm text-[var(--muted)]">
        작업 내용(논문·사업 데이터 + 앱 코드)을 GitHub 저장소와 동기화합니다. 로컬 서버에서 git 을 실행합니다.
      </p>

      {/* 상태 카드 */}
      <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-[var(--accent)]">⎇</span>
            <span className="font-mono font-medium">{s.branch}</span>
            {s.clean ? (
              <span className="text-xs text-emerald-500">변경 없음</span>
            ) : (
              <span className="text-xs text-amber-500">변경 {s.changedCount}개</span>
            )}
          </div>
          <button
            onClick={load}
            className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
            title="새로고침"
          >
            ↻ 새로고침
          </button>
        </div>

        {s.remote && (
          <div className="text-[11px] text-[var(--muted)] font-mono break-all">{s.remote}</div>
        )}

        <div className="flex gap-4 text-xs text-[var(--muted)]">
          <span>
            푸시 대기 <span className="text-[var(--foreground)] font-medium">{s.ahead}</span>
          </span>
          <span>
            풀 대기 <span className="text-[var(--foreground)] font-medium">{s.behind}</span>
          </span>
        </div>

        {s.lastCommit && (
          <div className="text-xs text-[var(--muted)] border-t border-[var(--border)] pt-2">
            마지막 커밋 ·{" "}
            <span className="font-mono">{s.lastCommit.short}</span> · {s.lastCommit.date} ·{" "}
            {s.lastCommit.author}
            <div className="text-[var(--foreground)] mt-0.5">{s.lastCommit.message}</div>
          </div>
        )}

        {s.changedCount > 0 && (
          <div className="border-t border-[var(--border)] pt-2">
            <button
              onClick={() => setShowFiles((v) => !v)}
              className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              {showFiles ? "▾" : "▸"} 변경된 파일 {s.changedCount}개
              {s.changedCount > s.changed.length ? ` (처음 ${s.changed.length}개 표시)` : ""}
            </button>
            {showFiles && (
              <div className="mt-2 max-h-48 overflow-y-auto space-y-0.5">
                {s.changed.map((c) => (
                  <div key={c.path} className="flex gap-2 text-[11px] font-mono">
                    <span className="w-12 shrink-0 text-[var(--accent)]">{changeLabel(c.status)}</span>
                    <span className="text-[var(--muted)] break-all">{c.path}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 액션 */}
      <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3">
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="커밋 메시지 (비우면: Research OS 동기화)"
          className="w-full px-3 py-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-sm outline-none"
        />
        <div className="flex gap-2">
          <button
            onClick={() => run("push")}
            disabled={busy !== null}
            className="px-4 py-2 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50"
          >
            {busy === "push" ? "저장 중…" : "↑ 저장 (커밋 & 푸시)"}
          </button>
          <button
            onClick={() => run("pull")}
            disabled={busy !== null}
            className="px-4 py-2 rounded-lg border border-[var(--border)] text-sm disabled:opacity-50 hover:bg-[var(--surface-2)]"
          >
            {busy === "pull" ? "가져오는 중…" : "↓ 가져오기 (풀)"}
          </button>
        </div>

        {result && (
          <div
            className={`text-xs rounded-lg p-3 ${
              result.ok
                ? "bg-emerald-500/10 text-emerald-600"
                : "bg-red-500/10 text-red-500"
            }`}
          >
            <div className="font-medium">{result.message}</div>
            {result.output && (
              <pre className="mt-1 whitespace-pre-wrap break-all text-[10px] opacity-80 max-h-40 overflow-y-auto">
                {result.output}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
