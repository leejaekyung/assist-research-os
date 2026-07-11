import type { NextRequest } from "next/server";
import { getReferences, saveReferences } from "@/lib/vault";
import type { Reference } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getReferences());
}

// 전체 목록 교체 저장 (클라이언트가 추가/수정/삭제 후 전체 배열 전송)
export async function PUT(req: NextRequest) {
  const refs = (await req.json()) as Reference[];
  if (!Array.isArray(refs)) return Response.json({ error: "expected array" }, { status: 400 });
  await saveReferences(refs);
  return Response.json({ ok: true, count: refs.length });
}
