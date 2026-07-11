import type { NextRequest } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { safeJoin } from "@/lib/paths";
import { getInbox } from "@/lib/vault";

export const dynamic = "force-dynamic";

// 중복 검사 대상: 원본이 머무는 모든 폴더
const SCAN_DIRS = ["_inbox", "_originals", "02_Literature", "06_Figures_Tables/originals", "04_Empirical_Data/_models", "04_Empirical_Data/_data"];

const sha = (b: Buffer) => crypto.createHash("sha256").update(b).digest("hex");

// 크기별 기존 파일 인덱스 (크기 같은 것만 해시 비교 → 효율적)
async function buildSizeIndex(): Promise<Record<number, string[]>> {
  const idx: Record<number, string[]> = {};
  const walk = async (relDir: string) => {
    let entries;
    try { entries = await fs.readdir(safeJoin(relDir), { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const rel = `${relDir}/${e.name}`;
      if (e.isDirectory()) { if (e.name !== ".versions") await walk(rel); }
      else if (e.isFile() && !e.name.endsWith(".ingest.json")) {
        try { const s = await fs.stat(safeJoin(rel)); (idx[s.size] ??= []).push(rel); } catch {}
      }
    }
  };
  for (const d of SCAN_DIRS) await walk(d);
  return idx;
}

async function findDuplicate(buf: Buffer, idx: Record<number, string[]>, cache: Map<string, string>): Promise<string | null> {
  const cands = idx[buf.length];
  if (!cands || !cands.length) return null;
  const h = sha(buf);
  for (const rel of cands) {
    let ch = cache.get(rel);
    if (!ch) { try { ch = sha(await fs.readFile(safeJoin(rel))); cache.set(rel, ch); } catch { continue; } }
    if (ch === h) return rel;
  }
  return null;
}

export async function GET() {
  return Response.json(await getInbox());
}

// 파일 업로드 (multipart). 여러 파일 동시 가능.
export async function POST(req: NextRequest) {
  const form = await req.formData();
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) return Response.json({ error: "no files" }, { status: 400 });

  const sizeIndex = await buildSizeIndex();
  const hashCache = new Map<string, string>();
  const saved: string[] = [];
  const duplicates: { name: string; existing: string }[] = [];

  for (const file of files) {
    const buf = Buffer.from(await file.arrayBuffer());

    // 내용(해시) 중복이면 저장하지 않고 건너뜀
    const dup = await findDuplicate(buf, sizeIndex, hashCache);
    if (dup) {
      duplicates.push({ name: file.name, existing: dup });
      continue;
    }

    const safeName = sanitize(file.name);
    let target = safeJoin(`_inbox/${safeName}`);
    let rel = `_inbox/${safeName}`;
    let n = 1;
    while (await fileExists(target)) {
      const dot = safeName.lastIndexOf(".");
      const base = dot > 0 ? safeName.slice(0, dot) : safeName;
      const ext = dot > 0 ? safeName.slice(dot) : "";
      rel = `_inbox/${base}-${n}${ext}`;
      target = safeJoin(rel);
      n++;
    }
    await fs.writeFile(target, buf);
    saved.push(path.basename(target));
    // 같은 배치 내 동일 파일도 잡히도록 인덱스에 추가
    (sizeIndex[buf.length] ??= []).push(rel);
    hashCache.set(rel, sha(buf));
  }
  return Response.json({ ok: true, saved, duplicates });
}

// 파일 삭제 또는 보관(.filed로 이동):  DELETE /api/inbox?name=...&action=delete|file
export async function DELETE(req: NextRequest) {
  const name = req.nextUrl.searchParams.get("name");
  const action = req.nextUrl.searchParams.get("action") ?? "delete";
  if (!name) return Response.json({ error: "missing name" }, { status: 400 });
  const safeName = sanitize(name);
  const src = safeJoin(`_inbox/${safeName}`);
  try {
    if (action === "file") {
      const dest = safeJoin(`_inbox/.filed/${safeName}`);
      await fs.rename(src, dest);
    } else {
      await fs.rm(src, { force: true });
    }
    // 사이드카 제거
    await fs.rm(safeJoin(`_inbox/${safeName}.ingest.json`), { force: true });
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: String(e) }, { status: 500 });
  }
}

function sanitize(name: string): string {
  return path.basename(name).replace(/[\\/:*?"<>|]/g, "_");
}

async function fileExists(abs: string): Promise<boolean> {
  try {
    await fs.access(abs);
    return true;
  } catch {
    return false;
  }
}
