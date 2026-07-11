"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { renderMarkdown } from "@/lib/md";

interface Msg { role: "user" | "assistant"; content: string; thinking?: string; tools?: string[] }

const GREETING =
  "안녕하세요 👋 **Research OS** 설치를 도와드릴게요.\n\n" +
  "이 도구를 당신의 연구에 맞게 설정하고, 당신의 지식을 여기 담아 AI 어시스턴트가 근거로 쓸 수 있게 준비합니다.\n\n" +
  "먼저 — **어떤 분야에서, 무엇을 연구하고 계신가요?** 편하게 한두 문장으로 알려주세요.";

export default function SetupChat({ configured }: { configured: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: "assistant", content: GREETING }]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedOnce, setSavedOnce] = useState(configured);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [msgs]);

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
      const res = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // 인사 메시지는 서버로 보내지 않는다(대화 맥락만 전달).
        body: JSON.stringify({ messages: history.slice(1).map((m) => ({ role: m.role, content: m.content })) }),
      });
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
          else if (ev.type === "profile-saved") setSavedOnce(true);
          else if (ev.type === "error") acc += `\n⚠ ${ev.error}`;
          apply();
        }
      }
    } catch (e) {
      acc += `\n⚠ ${e instanceof Error ? e.message : "오류"}`;
      apply();
    }
    setBusy(false);
  };

  return (
    <div className="flex flex-col h-screen">
      <div className="flex items-center gap-3 px-6 py-4 border-b border-[var(--border)] bg-[var(--surface)]">
        <h1 className="font-semibold">Research OS · 설치 셋업</h1>
        <span className="text-xs text-[var(--muted)]">프로필 설정 + 지식 시딩 (대화형)</span>
        {savedOnce && (
          <Link href="/" className="ml-auto px-3 py-1.5 rounded-lg bg-[var(--accent-2)] text-white text-sm">
            연구 시작하기 →
          </Link>
        )}
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4 max-w-3xl w-full mx-auto">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={m.role === "user" ? "max-w-[75%]" : "max-w-[90%] w-full"}>
              {m.tools && m.tools.length > 0 && (
                <div className="mb-1 flex flex-wrap gap-1">
                  {m.tools.map((t, j) => (
                    <span key={j} className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--accent-2)]">{t}</span>
                  ))}
                </div>
              )}
              {m.role === "user" ? (
                <div className="inline-block rounded-lg px-3 py-2 bg-[var(--accent)] text-white whitespace-pre-wrap text-sm">{m.content}</div>
              ) : (
                <div
                  className="rounded-lg px-4 py-3 bg-[var(--surface)] border border-[var(--border)] text-sm"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content || (busy ? "…" : "")) }}
                />
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-[var(--border)] max-w-3xl w-full mx-auto flex gap-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="여기에 답하거나, 당신의 연구 배경·핵심 아이디어·노트를 붙여넣으세요… (Enter 전송)"
          rows={2}
          className="flex-1 resize-none rounded-lg bg-[var(--background)] border border-[var(--border)] px-3 py-2 text-sm outline-none"
        />
        <button onClick={send} disabled={busy} className="px-5 rounded-lg bg-[var(--accent)] text-white text-sm disabled:opacity-50">
          {busy ? "…" : "전송"}
        </button>
      </div>
    </div>
  );
}
