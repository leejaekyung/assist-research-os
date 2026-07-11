import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { safeJoin } from "@/lib/paths";

export const dynamic = "force-dynamic";

// 파일 내용 읽기:  GET /api/file?path=05_Thesis_Chapters/ch1-introduction.md
export async function GET(req: NextRequest) {
  const rel = req.nextUrl.searchParams.get("path");
  if (!rel) return Response.json({ error: "missing path" }, { status: 400 });
  try {
    const abs = safeJoin(rel);
    const [content, stat] = await Promise.all([fs.readFile(abs, "utf8"), fs.stat(abs)]);
    return Response.json({ content, mtime: stat.mtimeMs });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 404 });
  }
}

// 파일 저장 (+ 논문 장은 스냅샷):  PUT /api/file  { path, content, snapshot? }
export async function PUT(req: NextRequest) {
  const body = (await req.json()) as { path?: string; content?: string; snapshot?: boolean };
  const rel = body.path;
  if (!rel || typeof body.content !== "string") {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  try {
    const abs = safeJoin(rel);
    if (body.snapshot) await makeSnapshot(rel, body.content);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, body.content, "utf8");
    const stat = await fs.stat(abs);
    return Response.json({ ok: true, mtime: stat.mtimeMs });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

// navigator.sendBeacon 은 POST만 가능 — 새로고침/탭이탈 시 마지막 편집을 안전하게 flush.
export async function POST(req: NextRequest) {
  return PUT(req);
}

async function makeSnapshot(rel: string, content: string): Promise<void> {
  const id = path.basename(rel, ".md");
  const dir = safeJoin(`05_Thesis_Chapters/.versions/${id}`);
  await fs.mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  // 직전 버전과 동일하면 스냅샷 생략
  try {
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".md")).sort();
    if (files.length) {
      const last = await fs.readFile(path.join(dir, files[files.length - 1]), "utf8");
      if (last === content) return;
    }
  } catch {
    /* none yet */
  }
  await fs.writeFile(path.join(dir, `${stamp}.md`), content, "utf8");
}
