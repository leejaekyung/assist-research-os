import fs from "node:fs/promises";
import { safeJoin } from "./paths";
import type { Reference } from "./types";

// 단일 논문(reference)을 AI 입력 콘텐츠 블록으로 변환.
// PDF 원문이 있으면 document 블록으로 첨부(고품질), 없으면 메타데이터 텍스트만.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function buildRefContent(ref: Reference): Promise<any[]> {
  const meta = [
    `제목: ${ref.title}`,
    ref.authors?.length ? `저자: ${ref.authors.join(", ")}` : "",
    ref.year ? `연도: ${ref.year}` : "",
    ref.venue ? `게재처: ${ref.venue}` : "",
    ref.topic ? `주제축: ${ref.topic}` : "",
    ref.key_finding ? `핵심 발견: ${ref.key_finding}` : "",
    ref.quotable ? `인용 문장: ${ref.quotable}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const blocks: any[] = [];
  if (ref.pdf) {
    try {
      const data = await fs.readFile(safeJoin(ref.pdf), { encoding: "base64" });
      // 문서를 질문 텍스트보다 먼저 배치(권장)
      blocks.push({
        type: "document",
        source: { type: "base64", media_type: "application/pdf", data },
      });
    } catch {
      /* PDF 접근 실패 → 메타데이터만 사용 */
    }
  }
  blocks.push({ type: "text", text: `다음은 분석 대상 논문이다.\n\n${meta}` });
  return blocks;
}
