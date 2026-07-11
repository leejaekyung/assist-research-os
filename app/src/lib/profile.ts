import fs from "node:fs/promises";
import path from "node:path";
import { safeJoin } from "./paths";

/**
 * 연구자 프로필 — 이 Research OS 인스턴스의 주인이 누구이고 무엇을 연구하는지.
 * vault/_data/profile.json 에 저장되며, 모든 AI 프롬프트·브랜드 표기가 여기서 값을 읽는다.
 * (파일 = 단일 진실 공급원. 코드에 개인 식별자를 하드코딩하지 않는다.)
 */
export interface Profile {
  /** 온보딩 셋업을 마쳤는가 (false 면 최초 설치 상태). */
  configured: boolean;
  /** 연구자 이름/호칭 (비어 있을 수 있음). 예: "Jane Doe", "김하늘". */
  researcher: string;
  /** 분야/학문 영역. 예: "Manufacturing · AI", "Political Science". */
  field: string;
  /** 연구 주제 한 줄(논문 제목 등). 예: "Machine learning for protein folding". */
  topic: string;
  /** 브랜드 부제목용 짧은 라벨. 예: "ML · Proteins". */
  topicShort: string;
  /** 핵심 하위 주제(키워드 군집·문헌 평가 맥락에 쓰임). */
  subtopics: string[];
  /** 대화 언어. "ko" | "en" (기본 ko). */
  language: string;
  /** 사이드바 브랜드 제목. 기본 "Research OS". */
  brandTitle: string;
}

export const PROFILE_PATH = "_data/profile.json";

const DEFAULTS: Profile = {
  configured: false,
  researcher: "",
  field: "",
  topic: "",
  topicShort: "",
  subtopics: [],
  language: "ko",
  brandTitle: "Research OS",
};

/** 현재 프로필을 읽는다. 없으면(최초 설치) 기본값을 반환. */
export async function getProfile(): Promise<Profile> {
  try {
    const raw = await fs.readFile(safeJoin(PROFILE_PATH), "utf8");
    const p = JSON.parse(raw) as Partial<Profile>;
    return {
      ...DEFAULTS,
      ...p,
      subtopics: Array.isArray(p.subtopics) ? p.subtopics.filter((s): s is string => typeof s === "string") : [],
    };
  } catch {
    return { ...DEFAULTS };
  }
}

/** 프로필을 부분 갱신해 저장한다(저장 시 configured=true). */
export async function saveProfile(patch: Partial<Profile>): Promise<Profile> {
  const cur = await getProfile();
  const next: Profile = {
    ...cur,
    ...patch,
    subtopics: Array.isArray(patch.subtopics)
      ? patch.subtopics.filter((s): s is string => typeof s === "string")
      : cur.subtopics,
    configured: true,
  };
  const abs = safeJoin(PROFILE_PATH);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, JSON.stringify(next, null, 2), "utf8");
  return next;
}

/** 프롬프트에서 연구자를 지칭하는 표현. 이름이 없으면 "이 연구자". */
export function researcherRef(p: Profile): string {
  return p.researcher.trim() || "이 연구자";
}

/** 프롬프트에 주입할 연구 맥락 한 문장. */
export function researchContext(p: Profile): string {
  const topic = p.topic.trim() || "(연구 주제 미설정 — 설정 › 프로필에서 지정)";
  const field = p.field.trim() ? ` 분야: ${p.field.trim()}.` : "";
  const subs = p.subtopics.length ? ` 핵심 주제: ${p.subtopics.join(", ")}.` : "";
  return `연구 주제는 "${topic}".${field}${subs}`;
}
