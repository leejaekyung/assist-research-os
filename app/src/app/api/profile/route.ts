import type { NextRequest } from "next/server";
import { getProfile, saveProfile, type Profile } from "@/lib/profile";

export const dynamic = "force-dynamic";

// GET /api/profile → 현재 연구자 프로필
export async function GET() {
  return Response.json(await getProfile());
}

// PUT /api/profile { ...Partial<Profile> } → 저장(부분 갱신) 후 저장된 프로필 반환
export async function PUT(req: NextRequest) {
  try {
    const patch = (await req.json()) as Partial<Profile>;
    const saved = await saveProfile(patch);
    return Response.json({ ok: true, profile: saved });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
