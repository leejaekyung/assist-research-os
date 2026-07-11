import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { safeJoin } from "@/lib/paths";

export const dynamic = "force-dynamic";

// 새 문서 생성:  POST /api/create  { kind: "concept"|"knowledge"|"chapter", id, title, number? }
export async function POST(req: NextRequest) {
  const { kind, id, title, number } = (await req.json()) as {
    kind: string;
    id: string;
    title: string;
    number?: number;
  };
  if (!id || !/^[a-z0-9-]+$/.test(id)) {
    return Response.json({ error: "id must be kebab-case (a-z0-9-)" }, { status: 400 });
  }
  const today = new Date().toISOString().slice(0, 10);
  let rel: string;
  let content: string;

  if (kind === "concept") {
    rel = `03_Concepts/${id}.md`;
    content = `---\nid: ${id}\nterm: ${title}\nterm_ko: \nstatus: draft\ncategory: supporting\nrelated: []\nupdated: ${today}\n---\n\n## Definition / 정의\n\n## Difference from prior research / 선행연구와 차이\n\n## Role in thesis / 논문 내 역할\n\n## Empirical grounding / 실증 근거\n\n## Anticipated reviewer questions / 예상 심사 질문\n`;
  } else if (kind === "knowledge") {
    rel = `_data/knowledge/${id}.md`;
    content = `---\nid: ${id}\ntitle: ${title}\ncreated: ${today}\nsource: idea\ntags: []\nlinked_concepts: []\n---\n\n`;
  } else if (kind === "chapter") {
    rel = `05_Thesis_Chapters/${id}.md`;
    content = `---\nid: ${id}\nnumber: ${number ?? 0}\ntitle: ${title}\nstatus: outline\nupdated: ${today}\n---\n\n## Argument / 핵심 주장\n\n## Outline / 아웃라인\n\n## Draft / 초안\n`;
  } else if (kind === "diagram") {
    rel = `06_Figures_Tables/diagrams/${id}.mmd`;
    content = `%% title: ${title}\ngraph TD\n  A["${title}"]\n`;
  } else if (kind === "artifact") {
    rel = `_data/artifacts/${id}.md`;
    content = `---\nid: ${id}\ntitle: ${title}\nstatus: seed\ntags: []\ncreated: ${today}\n---\n\n## 아이디어 / Idea\n\n## 왜 중요한가 · 가설\n\n## 연구 갭과의 관계\n\n## 어드바이저 평가\n`;
  } else if (kind === "graph") {
    rel = `06_Figures_Tables/ontology/${id}.graph.json`;
    content = JSON.stringify({ title, nodes: [], edges: [] }, null, 2);
  } else if (kind === "theory") {
    rel = `_data/theory/${id}.md`;
    content = `---\nid: ${id}\ntitle: ${title}\ntags: []\ncreated: ${today}\n---\n\n## 문제 정의 (Problem)\n산문 대신 핵심만. 무엇을 입력받아 무엇을 출력하는가?\n\n## 표기 / Notation\n- 입력 $x$, 파라미터 $\\theta$, 출력 $y$\n\n## 모델 / Model\n$$ f_\\theta(x) \\rightarrow y $$\n\n## 손실함수 / Loss\n$$ \\mathcal{L}(\\theta) = \\frac{1}{n} \\sum_i \\ell(f_\\theta(x_i), y_i) $$\n\n## 업데이트 규칙 / Update\nbatch vs online?\n\n## Pseudo-code\n\`\`\`\nfor each sample:\n    predict -> error\n    theta <- update(theta, error)\n\`\`\`\n\n## 가정 · 한계\n`;
  } else {
    return Response.json({ error: "unknown kind" }, { status: 400 });
  }

  const abs = safeJoin(rel);
  try {
    await fs.access(abs);
    return Response.json({ error: "already exists", path: rel }, { status: 409 });
  } catch {
    /* ok, does not exist */
  }
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, "utf8");
  return Response.json({ ok: true, path: rel });
}
