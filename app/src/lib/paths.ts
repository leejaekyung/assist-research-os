import path from "node:path";

/** 데이터 저장소(Vault) 절대 경로. .env.local 의 RESEARCH_VAULT 로 설정. */
export const VAULT_ROOT = process.env.RESEARCH_VAULT
  ? path.resolve(process.cwd(), process.env.RESEARCH_VAULT)
  : path.resolve(process.cwd(), "..", "vault");

/** vault 내부로 한정된 안전한 절대경로 (path traversal 차단). */
export function safeJoin(rel: string): string {
  const clean = rel.replace(/^[/\\]+/, "");
  const abs = path.resolve(VAULT_ROOT, clean);
  if (abs !== VAULT_ROOT && !abs.startsWith(VAULT_ROOT + path.sep)) {
    throw new Error(`Path escapes vault: ${rel}`);
  }
  return abs;
}

/** 절대경로를 vault 기준 상대경로(슬래시)로 변환. */
export function toRel(abs: string): string {
  return path.relative(VAULT_ROOT, abs).split(path.sep).join("/");
}
