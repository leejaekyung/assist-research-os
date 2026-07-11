import fs from "node:fs/promises";
import path from "node:path";
import { safeJoin } from "./paths";

// 장 파일 저장 + .versions 스냅샷 (직전 버전과 동일하면 생략).
export async function saveChapterWithSnapshot(rel: string, content: string): Promise<void> {
  const abs = safeJoin(rel);
  const id = path.basename(rel, ".md");
  const dir = safeJoin(`05_Thesis_Chapters/.versions/${id}`);
  await fs.mkdir(dir, { recursive: true });
  try {
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".md")).sort();
    if (files.length) {
      const last = await fs.readFile(path.join(dir, files[files.length - 1]), "utf8");
      if (last !== content) {
        const stamp = new Date().toISOString().replace(/[:.]/g, "-");
        await fs.writeFile(path.join(dir, `${stamp}.md`), content, "utf8");
      }
    } else {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      await fs.writeFile(path.join(dir, `${stamp}.md`), content, "utf8");
    }
  } catch {
    /* ignore snapshot errors */
  }
  await fs.writeFile(abs, content, "utf8");
}
