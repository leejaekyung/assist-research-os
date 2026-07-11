# Vault — your research data

This folder is the **single source of truth**. The app reads and writes the plain-text
files in here; nothing important lives only in a database. You can edit, grep, back up,
and version these files directly.

## Layout

```
00_Admin/              프로젝트 관리·행정
01_Research_Proposal/  연구 제안서
02_Literature/         문헌 (인테이크가 주제 소분류로 정리)
03_Concepts/           핵심 개념 노트
04_Empirical_Data/     실증 데이터 패키지
05_Thesis_Chapters/    논문 장 (.versions/ 에 스냅샷)
06_Figures_Tables/     그림·도표·다이어그램·온톨로지·키워드맵
07_Reviewer_Defense/   심사 평가·루브릭
08_Prompts_Agents/     프롬프트·에이전트 메모
09_Outputs/            산출물

_data/                 앱 데이터: profile.json, references.json,
                       knowledge/, artifacts/, evidence/, theory/, chat/, knowledge-synthesis.md
_inbox/                미분류 자료를 던져 넣는 곳 (Inbox가 정리)
_originals/            원본 보관
templates/             재사용 가능한 파일 템플릿 (개념·장·지식노트·매트릭스 등)
```

## Notes

- `_data/profile.json` is created by the first-run setup (or Settings › Profile). It holds
  who you are and what you research; every AI feature reads it.
- The numbered folders ship empty (with `.gitkeep`). Fill them via the app or by hand.
- Reuse the starters in `templates/` when creating new files manually.
- By default your content here is **not committed to git** — only the structure and
  `templates/` are tracked. See the root `.gitignore`.
