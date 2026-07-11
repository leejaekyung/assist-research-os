"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { renderMarkdown } from "@/lib/md";

type SaveState = "idle" | "saving" | "saved" | "error";
type ConnState = "connecting" | "live" | "offline";
type View = "split" | "source" | "preview";

export default function LiveEditor({
  path,
  snapshot = false,
}: {
  path: string;
  snapshot?: boolean;
}) {
  const [value, setValue] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [conn, setConn] = useState<ConnState>("connecting");
  const [save, setSave] = useState<SaveState>("idle");
  const [external, setExternal] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [view, setView] = useState<View>("split");

  const lastSynced = useRef("");
  const valueRef = useRef("");
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const jumped = useRef(false);
  valueRef.current = value;

  // 캔버스 등에서 ?find=<문단> 으로 들어오면 해당 문단으로 스크롤·선택, ?from= 이면 돌아가기 버튼
  const router = useRouter();
  const sp = useSearchParams();
  const find = sp.get("find");
  const from = sp.get("from");
  useEffect(() => {
    if (!loaded || !find || jumped.current || !value) return;
    const idx = value.indexOf(find) >= 0 ? value.indexOf(find) : value.indexOf(find.slice(0, 40));
    if (idx < 0) return;
    jumped.current = true;
    setView((v) => (v === "preview" ? "split" : v));
    requestAnimationFrame(() => {
      const ta = taRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(idx, idx + Math.min(find.length, value.length - idx));
      const before = value.slice(0, idx).split("\n").length - 1;
      ta.scrollTop = Math.max(0, before * 22 - 100);
    });
  }, [loaded, find, value]);

  const doSave = useCallback(
    async (content: string) => {
      setSave("saving");
      try {
        const res = await fetch("/api/file", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path, content, snapshot }),
        });
        if (!res.ok) throw new Error(await res.text());
        lastSynced.current = content;
        setSave("saved");
        setTimeout(() => setSave((s) => (s === "saved" ? "idle" : s)), 1500);
      } catch {
        setSave("error");
      }
    },
    [path, snapshot],
  );

  // 새로고침/탭이탈 시 미저장 편집을 즉시 flush (디바운스 틈 방지)
  useEffect(() => {
    const flush = () => {
      if (valueRef.current && valueRef.current !== lastSynced.current) {
        const body = new Blob(
          [JSON.stringify({ path, content: valueRef.current, snapshot })],
          { type: "application/json" },
        );
        navigator.sendBeacon("/api/file", body);
        lastSynced.current = valueRef.current;
      }
    };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
      flush(); // 컴포넌트 언마운트(탭 이동) 시에도 저장
    };
  }, [path, snapshot]);

  // SSE 실시간 감시
  useEffect(() => {
    const es = new EventSource(`/api/watch?path=${encodeURIComponent(path)}`);
    es.onopen = () => setConn("live");
    es.onerror = () => setConn("offline");
    es.onmessage = (e) => {
      const msg = JSON.parse(e.data) as { type: string; content?: string };
      if (msg.type === "open") {
        setConn("live");
        return;
      }
      if (typeof msg.content !== "string") return;
      const incoming = msg.content;
      if (msg.type === "init") {
        setValue(incoming);
        lastSynced.current = incoming;
        setLoaded(true);
        return;
      }
      // type === "change"
      if (incoming === valueRef.current) return; // 내 저장이 메아리친 것
      if (valueRef.current === lastSynced.current) {
        // 로컬 미저장 변경 없음 → 외부 변경(예: Claude) 자동 반영
        setValue(incoming);
        lastSynced.current = incoming;
        setFlash(true);
        setTimeout(() => setFlash(false), 1200);
      } else {
        // 충돌 — 사용자가 결정
        setExternal(incoming);
      }
    };
    return () => es.close();
  }, [path]);

  const onChange = (v: string) => {
    setValue(v);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => doSave(v), 800);
  };

  const acceptExternal = () => {
    if (external === null) return;
    setValue(external);
    lastSynced.current = external;
    setExternal(null);
  };
  const keepMine = () => {
    setExternal(null);
    onChange(valueRef.current); // 내 버전을 곧 저장
  };

  return (
    <div className="flex flex-col h-full">
      {/* 상태 바 */}
      <div className="flex items-center gap-3 px-4 py-2 border-b border-[var(--border)] bg-[var(--surface)] text-xs">
        {from && (
          <button onClick={() => router.push(from)} className="px-2 py-0.5 rounded bg-[var(--accent)] text-white whitespace-nowrap">
            ← 캔버스로 돌아가기
          </button>
        )}
        <span className="font-mono text-[var(--muted)]">{path}</span>
        <span className="flex items-center gap-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              conn === "live" ? "bg-[var(--accent-2)]" : conn === "connecting" ? "bg-yellow-400" : "bg-red-400"
            }`}
          />
          {conn === "live" ? "실시간 연결됨" : conn === "connecting" ? "연결 중…" : "연결 끊김"}
        </span>
        {flash && <span className="text-[var(--accent-2)]">↻ Claude가 업데이트함</span>}
        <span className="ml-auto text-[var(--muted)]">
          {save === "saving" && "저장 중…"}
          {save === "saved" && "✓ 저장됨"}
          {save === "error" && <span className="text-red-400">저장 실패</span>}
        </span>
        <div className="flex rounded-md overflow-hidden border border-[var(--border)]">
          {(["split", "source", "preview"] as View[]).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-2 py-0.5 ${view === v ? "bg-[var(--surface-2)]" : "bg-transparent text-[var(--muted)]"}`}
            >
              {v === "split" ? "분할" : v === "source" ? "원문" : "미리보기"}
            </button>
          ))}
        </div>
      </div>

      {/* 충돌 배너 */}
      {external !== null && (
        <div className="flex items-center gap-3 px-4 py-2 bg-yellow-500/10 border-b border-yellow-500/40 text-xs">
          <span>⚠ 파일이 외부(예: Claude)에서 변경됨 — 저장하지 않은 내 편집과 충돌.</span>
          <button onClick={acceptExternal} className="px-2 py-0.5 rounded bg-[var(--accent)] text-white">
            Claude 버전 적용
          </button>
          <button onClick={keepMine} className="px-2 py-0.5 rounded border border-[var(--border)]">
            내 편집 유지
          </button>
        </div>
      )}

      {/* 본문 */}
      <div className="flex-1 flex min-h-0">
        {view !== "preview" && (
          <textarea
            ref={taRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            spellCheck={false}
            placeholder={loaded ? "" : "불러오는 중…"}
            className={`${view === "split" ? "w-1/2 border-r border-[var(--border)]" : "w-full"} h-full resize-none p-4 bg-[var(--background)] font-mono text-sm leading-relaxed outline-none`}
          />
        )}
        {view !== "source" && (
          <div
            className={`${view === "split" ? "w-1/2" : "w-full"} h-full overflow-y-auto p-6 prose-invert`}
            dangerouslySetInnerHTML={{ __html: renderMarkdown(value) }}
          />
        )}
      </div>
    </div>
  );
}
