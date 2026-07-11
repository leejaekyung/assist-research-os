import katex from "katex";

// 경량 Markdown → HTML 렌더러 + KaTeX 수식($...$, $$...$$). 미리보기용.
// 입력은 본인 데이터이므로 XSS는 고려 대상이 아님(로컬 단일 사용자).
function extractMath(src: string, store: string[]): string {
  // 블록 수식 $$...$$
  src = src.replace(/\$\$([\s\S]+?)\$\$/g, (_m, tex) => {
    store.push(katex.renderToString(String(tex).trim(), { displayMode: true, throwOnError: false }));
    return `@@MATH${store.length - 1}@@`;
  });
  // 인라인 수식 $...$ (이스케이프 \$ 제외)
  src = src.replace(/(?<!\\)\$([^$\n]+?)\$/g, (_m, tex) => {
    store.push(katex.renderToString(String(tex).trim(), { displayMode: false, throwOnError: false }));
    return `@@MATH${store.length - 1}@@`;
  });
  return src;
}

export function renderMarkdown(input: string): string {
  const mathStore: string[] = [];
  const src = extractMath(input, mathStore);
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const inline = (s: string) =>
    esc(s)
      .replace(/`([^`]+)`/g, '<code class="px-1 rounded bg-[var(--surface-2)]">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a class="text-[var(--accent)] underline" href="$2">$1</a>');

  const lines = src.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inList = false;
  let inCode = false;

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw;
    if (/^```/.test(line)) {
      closeList();
      if (!inCode) {
        out.push('<pre class="my-2 p-3 rounded bg-[var(--surface-2)] overflow-x-auto text-sm"><code>');
        inCode = true;
      } else {
        out.push("</code></pre>");
        inCode = false;
      }
      continue;
    }
    if (inCode) {
      out.push(esc(line));
      continue;
    }
    if (/^<!--/.test(line.trim())) continue; // 주석 숨김
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      closeList();
      const lvl = h[1].length;
      const size = ["text-2xl", "text-xl", "text-lg", "text-base", "text-sm", "text-sm"][lvl - 1];
      out.push(`<h${lvl} class="${size} font-semibold mt-4 mb-1">${inline(h[2])}</h${lvl}>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul class="list-disc ml-5 my-1 space-y-0.5">');
        inList = true;
      }
      out.push(`<li>${inline(line.replace(/^\s*[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (/^\s*$/.test(line)) {
      closeList();
      continue;
    }
    if (/^---+$/.test(line.trim())) {
      closeList();
      out.push('<hr class="my-3 border-[var(--border)]" />');
      continue;
    }
    closeList();
    out.push(`<p class="my-1.5 leading-relaxed">${inline(line)}</p>`);
  }
  closeList();
  if (inCode) out.push("</code></pre>");
  return out.join("\n").replace(/@@MATH(\d+)@@/g, (_m, i) => mathStore[Number(i)] ?? "");
}
