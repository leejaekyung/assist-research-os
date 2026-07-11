"use client";
import { useEffect, useRef, useState } from "react";
import { renderMarkdown } from "@/lib/md";

interface Msg { role: "user" | "assistant"; content: string; thinking?: string; tools?: string[] }
const STORE = "_data/chat/_assistant.json";

export default function AssistantChat() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [showThink, setShowThink] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`/api/file?path=${encodeURIComponent(STORE)}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
      if (d?.content) { try { const p = JSON.parse(d.content); if (Array.isArray(p.messages)) setMsgs(p.messages); } catch {} }
    }).catch(() => {});
  }, []);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [msgs]);

  const save = (m: Msg[]) => {
    fetch("/api/file", { method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: STORE, content: JSON.stringify({ messages: m, updated: new Date().toISOString() }, null, 2) }) }).catch(() => {});
  };

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    const history: Msg[] = [...msgs, { role: "user", content: text }];
    setMsgs([...history, { role: "assistant", content: "", thinking: "", tools: [] }]);
    setBusy(true);
    let acc = "", th = "";
    const tools: string[] = [];
    const apply = () => setMsgs([...history, { role: "assistant", content: acc, thinking: th, tools: [...tools] }]);
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history.map((m) => ({ role: m.role, content: m.content })) }) });
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const parts = buf.split("\n\n"); buf = parts.pop() ?? "";
        for (const p of parts) {
          const line = p.replace(/^data: /, "").trim();
          if (!line) continue;
          const ev = JSON.parse(line);
          if (ev.type === "thinking") th += ev.text;
          else if (ev.type === "text") acc += ev.text;
          else if (ev.type === "tool") tools.push(ev.label);
          else if (ev.type === "error") acc += `\n⚠ ${ev.error}`;
          apply();
        }
      }
    } catch (e) { acc += `\n⚠ ${e instanceof Error ? e.message : "오류"}`; apply(); }
    save([...history, { role: "assistant", content: acc, thinking: th, tools }]);
    setBusy(false);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-[var(--border)] bg-[var(--surface)]">
        <h1 className="font-medium">✦ 연구 어시스턴트</h1>
        <span className="text-xs text-[var(--muted)]">vault 전체 지식을 검색·열람해 대화 (출처 표기·§9 거버넌스)</span>
        <label className="ml-auto flex items-center gap-1 text-xs text-[var(--muted)] cursor-pointer">
          <input type="checkbox" checked={showThink} onChange={(e) => setShowThink(e.target.checked)} /> 생각 과정
        </label>
        {msgs.length > 0 && <button onClick={() => { setMsgs([]); save([]); }} className="text-xs text-[var(--muted)] hover:text-red-400">비우기</button>}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-5 space-y-4">
        {msgs.length === 0 && (
          <div className="text-sm text-[var(--muted)] max-w-2xl">
            <p className="mb-2">내 연구 전체에 대해 물어보세요. 예:</p>
            <ul className="space-y-1 list-disc ml-5 text-xs">
              <li>&ldquo;내 핵심 주장을 뒷받침하는 자료와 문헌을 모아줘&rdquo;</li>
              <li>&ldquo;내 아이디어 중 가장 독창적인 게 뭐고, 어떤 갭을 메우지?&rdquo;</li>
              <li>&ldquo;이 주장의 근거는 어디 있고, 충분한가?&rdquo;</li>
              <li>&ldquo;지금까지 모은 문헌으로 2장 문헌리뷰 뼈대를 짜줘&rdquo;</li>
            </ul>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user" ? "max-w-[75%]" : "max-w-[85%] w-full"}>
              {m.thinking && showThink && (
                <div className="mb-1 text-[10px] text-[var(--muted)] whitespace-pre-wrap font-mono bg-[var(--background)] rounded p-2 max-h-40 overflow-y-auto">🧠 {m.thinking}</div>
              )}
              {m.tools && m.tools.length > 0 && (
                <div className="mb-1 flex flex-wrap gap-1">
                  {m.tools.map((t, j) => <span key={j} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--accent-2)]">{t}</span>)}
                </div>
              )}
              {m.role === "user" ? (
                <div className="inline-block rounded-lg px-3 py-2 bg-[var(--accent)] text-white whitespace-pre-wrap text-sm">{m.content}</div>
              ) : (
                <div className="rounded-lg px-4 py-3 bg-[var(--surface)] border border-[var(--border)] text-sm" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content || (busy ? "…" : "")) }} />
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="p-3 border-t border-[var(--border)] flex gap-2">
        <textarea value={input} onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="내 연구 전체에 대해 물어보세요… (Enter 전송, Shift+Enter 줄바꿈)" rows={2}
          className="flex-1 resize-none rounded-lg bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-sm outline-none" />
        <button onClick={send} disabled={busy} className="px-4 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">{busy ? "…" : "전송"}</button>
      </div>
    </div>
  );
}
