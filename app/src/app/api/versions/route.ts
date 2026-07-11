import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { safeJoin } from "@/lib/paths";

export const dynamic = "force-dynamic";

// 장 버전 목록:  GET /api/versions?id=ch1-introduction
// 특정 버전 내용:  GET /api/versions?id=...&v=2026-06-28T...md
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const v = req.nextUrl.searchParams.get("v");
  if (!id || !/^[a-z0-9-]+$/.test(id)) {
    return Response.json({ error: "invalid id" }, { status: 400 });
  }
  const dir = safeJoin(`05_Thesis_Chapters/.versions/${id}`);

  if (v) {
    if (!/^[A-Za-z0-9.\-]+\.md$/.test(v)) {
      return Response.json({ error: "invalid version" }, { status: 400 });
    }
    try {
      const content = await fs.readFile(path.join(dir, v), "utf8");
      return Response.json({ content });
    } catch {
      return Response.json({ error: "not found" }, { status: 404 });
    }
  }

  try {
    const files = (await fs.readdir(dir)).filter((f) => f.endsWith(".md")).sort().reverse();
    const versions = files.map((f) => ({
      file: f,
      // 파일명(ISO에서 :.→-)을 표시용 라벨로 복원
      label: f.replace(".md", "").replace("T", " ").replace(/-(\d{2})-(\d{2})-(\d{3})Z$/, ":$1:$2"),
    }));
    return Response.json(versions);
  } catch {
    return Response.json([]);
  }
}
