# Research OS — 기능 상세 가이드 / Feature Guide

이 문서는 각 기능을 **어떻게 쓰는가 · AI가 무엇을 하는가 · 데이터가 어디에 저장되는가**로
설명합니다. 큰 그림과 설치는 [README](../README.md)를 먼저 보세요.

## 공통 원칙

- **파일 = 단일 진실 공급원.** 모든 화면은 `vault/`의 평문 파일(Markdown/JSON/CSV)을 읽고
  씁니다. 앱을 꺼도 데이터는 그대로 파일로 남습니다.
- **프로필이 AI를 좌우한다.** `vault/_data/profile.json`(설치 셋업 또는 *설정 › 프로필*에서
  작성)의 연구자·주제·하위주제가 모든 AI 프롬프트의 맥락으로 주입됩니다. 코드에는 개인
  식별자가 없습니다.
- **AI 엔진:** Anthropic `claude-opus-4-8` (adaptive thinking, 구조화 출력, SSE 스트리밍).
  모든 AI 기능은 `app/.env.local`의 `ANTHROPIC_API_KEY`가 필요합니다.
- **데이터 거버넌스(§9):** AI는 인용·수치를 지어내지 않습니다. 미검증(verified=false) 문헌은
  단정 근거로 쓰지 않고, 추정치와 실측치를 구분합니다. 이 규칙이 프롬프트에 내장돼 있습니다.

---

## 0. 최초 설치 셋업 — `/setup`

**용도:** 처음 설치한 연구자가 대화로 도구를 자기 연구에 맞게 설정하고, 자기 지식을 시딩한다.

**사용법:** 첫 실행 시 프로필이 없으면(`configured:false`) 대시보드가 자동으로 `/setup`으로
보냅니다. 채팅으로 (1) 분야·연구 주제를 말하면 프로필이 저장되고, (2) 연구 배경·핵심
아이디어·기존 노트를 풀어놓으면 AI가 요약해 지식 노트로 저장합니다. 끝나면 **연구 시작하기 →**.

**AI 동작:** `save_profile`(프로필 저장/갱신) · `add_knowledge`(지식 노트 작성) 두 도구를 대화
중에 호출합니다. 언제든 *설정 › 프로필*에서 다시 수정할 수 있습니다.

**저장:** `_data/profile.json`, `_data/knowledge/<id>.md`.

---

## 1. Dashboard — 대시보드

**용도:** 연구 상태를 한눈에. 지식 노트·문헌·개념·실증·논문 장의 수치와 **데이터 거버넌스
상태**(미검증 인용 수, 보완 필요 실증, 개념 확정률)를 카드로 보여준다.

**사용법:** 카드를 누르면 해당 모듈로 이동. 상단 부제목에는 프로필의 연구자·주제가 표시됩니다.

**저장:** 읽기 전용 집계(`getStats()`가 vault 전체를 스캔).

---

## 2. Inbox — 파일 인테이크

**용도:** 아무 파일(PDF·워드·메모·이미지·데이터)이나 던지면 AI가 읽고 분류해 vault의 알맞은
곳으로 정리한다.

**사용법:** `vault/_inbox/`에 파일을 넣거나 화면에서 업로드 → 각 파일에 대해 **분류하기**를
누르면 AI가 종류(knowledge/concept/thesis/reference/evidence)·제목·요약·메타데이터를 제안
(사고 과정을 실시간 스트리밍). 확인 후 **적용**하면 원본은 종류별 폴더로 이관되고 정리된 노트가
생성됩니다.

**AI 동작:** `lib/ingest.ts`의 분류기. reference로 판정하면 저자·연도·venue·doi와 함께 문헌의
주제 소분류(topic, 자유 kebab 라벨)를 채웁니다.

**저장:** reference→`02_Literature/<topic>/` + `_data/references.json`,
concept→`03_Concepts/`, thesis→`05_Thesis_Chapters/`, knowledge/evidence→`_data/knowledge/`.
원본은 `_originals/`·`06_Figures_Tables/originals/`·`04_Empirical_Data/` 등으로 보관.

---

## 3. References — 문헌 매트릭스

**용도:** 문헌을 표로 관리(저자·연도·venue·핵심발견·한계·인용문·검증·스크리닝)하고, AI가 내
연구와의 **관련성·영향력**을 별점으로 매긴다.

**사용법:** 행을 직접 추가·편집(자동 저장). **AI 별점** 실행 시 모든 문헌에 1~5점 + 한 줄
근거가 붙습니다. `verified` 토글로 검증 상태, `screening`으로 포함/보류를 관리. topic 열은 현재
문헌들이 쓰는 값에서 드롭다운으로 제공됩니다.

**AI 동작:** `lib/rate-refs.ts`가 프로필의 연구 맥락 + 내 개념·장 목록에 비춰 평점. 피인용수를
지어내지 않고, 미검증 문헌은 근거에 표시.

**저장:** `_data/references.json`.

---

## 4. Evidence — 실증 데이터

**용도:** 실험·측정·사례 수치를 패키지 단위로 표에 정리하고, 각 행에 데이터 유형(실측/추정)과
원자료 출처를 연결한다.

**사용법:** 패키지별로 지표·baseline·결과·개선치·데이터유형·출처파일을 입력. **보완 필요**로
표시된 행은 원자료·계산식 연결이 필요하다는 신호입니다(대시보드 거버넌스에 반영).

**저장:** `_data/evidence/<package>.json`.

---

## 5. Thesis — 논문 (버전관리 + AI 공동저자)

**용도:** 논문 장을 웹 에디터에서 쓰되, AI가 **같은 파일을 실시간으로 함께 편집**하고 모든
저장이 버전 스냅샷으로 남는다.

**사용법:** 장을 열면 좌측 에디터 + 우측 AI 채팅. AI에게 "3장 핵심 주장 문단을 써줘",
"약한 주장을 찾아줘" 등을 시키면 텍스트로 떠드는 대신 **파일을 직접 수정**하고 무엇을 바꿨는지
요약합니다. 심사평·루브릭 파일을 참조로 첨부해 그 기준대로 고치게 할 수도 있습니다.

**AI 동작:** `api/chat`(mode=chapter). 도구: `read_chapter`·`edit_chapter`(replace/rewrite/
append)·`read_context`(concepts/references/evidence/chapters로 근거 조회). 프로필의 논문 제목이
공동저자 페르소나에 주입됩니다.

**저장:** `05_Thesis_Chapters/<id>.md`, 스냅샷은 `05_Thesis_Chapters/.versions/`.

---

## 6. Algorithm / Theory — 수학·알고리즘 정제

**용도:** 산문에 파묻힌 방법을 **깔끔한 수학·알고리즘 구조**(표기→모델→손실함수→업데이트→
pseudo-code→가정/한계)로 증류한다. LaTeX 렌더링.

**사용법:** 이론 노트를 열고 AI에게 "5장 사례분석 산문을 읽어서 핵심 모델을 수식으로 정리해줘"
처럼 지시. 수식은 인라인 `$...$`, 블록 `$$...$$`로 즉시 렌더됩니다.

**AI 동작:** `api/chat`(mode=theory). Thesis와 같은 편집 도구 + `read_context`.

**저장:** `_data/theory/<id>.md`.

---

## 7. Ontology & Canvas — 구조 다이어그램 / 온톨로지 캔버스

**용도:** 연구 구조를 (a) **Mermaid 다이어그램**(Ontology)과 (b) **팔란티어식 노드-엣지
캔버스**(Canvas)로 시각화. 노드는 장·개념·주장·실증·아이디어·이론, 엣지는 의미 관계.

**사용법:**
- *Ontology*: `.mmd` 파일을 AI와 함께 설계("장 구조를 노드로 그려줘"). 저장 시 다이어그램이
  다시 그려집니다.
- *Canvas*: 실제 장·개념·실증 목록에서 AI가 카드와 관계를 생성. 카드의 "원본 열기 →"로 연결된
  파일(문단)로 점프할 수 있습니다.

**AI 동작:** `api/chat`(mode=ontology, Mermaid) 및 `lib/graphgen.ts`(카드 그래프 생성).

**저장:** `06_Figures_Tables/diagrams/<id>.mmd`, `06_Figures_Tables/ontology/<id>.graph.json`.

---

## 8. Keyword Map — 키워드 네트워크

**용도:** 문헌·개념·누적지식 코퍼스에서 핵심 키워드를 뽑아 **연구 지형 네트워크**를 만들고,
군집(주제群)마다 **적합 학술지**를 제안한다.

**사용법:** 전역 키워드맵을 생성하거나, 개별 문헌(References › 문헌 상세)의 키워드맵을 생성.
노드 크기=중요도, 색=군집.

**AI 동작:** `lib/keywordmap.ts`. 프로필 맥락으로 코퍼스를 해석하고, 저널은 지어내지 않도록
"사용자 검증 필요" 전제로 제안.

**저장:** `06_Figures_Tables/keyword-maps/`(전역/문헌별).

---

## 9. Defense — 심사 평가 (루브릭)

**용도:** 원고를 **루브릭으로 채점**하고 Reviewer Attack Sheet·Weak Claim·Data Gap·Revision
Priority를 생성. 라이브러리(문헌·실증)와 대조해 서지 오류·정합성 위반을 적발한다.

**사용법:** 먼저 **AI로 새 루브릭 생성**(대상·심사 기준 지정)으로 루브릭을 만든 뒤, 대상 원고
(장·인사이트·인박스 파일)를 골라 평가 실행. 결과는 점수와 함께 저장돼 다시 열람·후속 수정에
참조할 수 있습니다.

**AI 동작:** `lib/rubric.ts`(루브릭 생성) + `lib/evaluate.ts`(채점). OpenReview 형식 루브릭도
지원.

**저장:** 루브릭 `07_Reviewer_Defense/rubrics/`, 평가 결과 `07_Reviewer_Defense/eval-*.md`.

---

## 10. Assistant — RAG 어시스턴트

**용도:** 내 vault **전체 지식**(아이디어·지식노트·문헌·개념·실증·논문 장·이론·누적지식)을
검색·열람해 대화하고, **출처를 표기**해 답한다.

**사용법:** "내 핵심 주장을 뒷받침하는 자료를 모아줘", "이 주장의 근거는 충분한가?" 등. 답변에
파일 제목·경로가 괄호로 붙고, 근거가 없으면 "라이브러리에 근거 없음"이라고 밝힙니다.

**AI 동작:** `api/assistant`. 도구: `search_vault`·`read_doc`·`list_library`. 프로필의 연구자·
주제가 페르소나에 주입.

**저장:** 대화는 `_data/chat/_assistant.json`.

---

## 11. Insight — 인사이트 인큐베이터

**용도:** 연구 인사이트(씨앗 아이디어)를 기록하고, **AI 어드바이저**가 기존 연구의 갭·영향력에
비춰 유효성을 평가·발전시킨다.

**사용법:** 새 인사이트 생성 후 상세 화면에서 어드바이저와 상담("이 아이디어가 어떤 갭을
메우지?", "심사에서 공격받을 약점은?"). 상태(씨앗/발전중/유망/보류)로 관리. "정리해줘"라고 하면
평가 내용을 파일에 반영합니다.

**AI 동작:** `api/chat`(mode=advisor) — 엄격한 지도교수 페르소나. `read_context(references)`로
연구 지형을 먼저 분석.

**저장:** `_data/artifacts/<id>.md`.

---

## 12. Knowledge — 지식 노트

**용도:** 회의·메모·읽기·아이디어·AI 대화 로그 등 **원자 단위 지식**을 모으는 곳. Inbox 분류와
셋업 시딩의 기본 착지점.

**사용법:** 노트를 생성·편집. 여기 쌓인 노트가 Assistant·Synthesis·Keyword Map의 재료가 됩니다.

**저장:** `_data/knowledge/<id>.md`.

---

## 13. Synthesis — 연구 누적 지식

**용도:** 흩어진 지식 노트·문헌·개념을 **하나의 살아있는 누적 지식 문서**로 통합·갱신한다.

**사용법:** 문서를 열고 재합성(Synthesize) 실행 → 기존 내용을 보존·정교화하며 새 자료를 통합
(중복은 합치고, 모순은 "⚠ 상충" 표기, 출처 괄호). 개별 문서(인사이트 등)의 **누적지식에 반영**
버튼으로 새 핵심점만 날짜별로 덧붙일 수도 있습니다(auto-note).

**AI 동작:** `lib/synthesize.ts`(전체 합성), `lib/auto-note.ts`(증분 노트).

**저장:** `_data/knowledge-synthesis.md`.

---

## 14. Search — 검색

**용도:** vault 전체에서 키워드로 파일·스니펫을 즉시 찾는다.

**사용법:** 좌측 상단 검색창 또는 `/search`. 결과에서 모듈·제목·스니펫을 보고 원본으로 이동.

**AI 동작:** 없음(로컬 전문 검색, `lib/search.ts`).

---

## 15. Vault 에이전트 — 화면 하단 플로팅 챗

**용도:** 어느 화면에서든 **vault 파일을 직접 읽고·쓰고·정리**하는 범용 에이전트. "이 페이지"를
말하면 현재 경로에 해당하는 파일을 우선 대상으로 삼는다.

**사용법:** 하단 바를 열고 지시("이 인박스 자료들을 정리해서 폴더로 옮겨줘", "이 파일에 요약
섹션을 추가해줘"). 파일 삭제 도구는 제공되지 않아 안전합니다(터미널·네트워크 접근 없음).

**AI 동작:** `api/agent`. 도구: `list_dir`·`read_file`·`write_file`·`edit_file`·`move_file`
(모두 vault 내부로 샌드박싱).

---

## 16. Settings — 설정

**프로필 탭:** 연구자 이름·분야·연구 주제·하위 주제·브랜드 제목을 편집 → `_data/profile.json`
저장. 모든 AI 프롬프트와 사이드바 표기에 즉시 반영됩니다.

**GitHub 동기화 탭:** vault를 git 저장소로 백업/동기화(커밋·푸시). 커밋 메시지를 비우면 기본값
"Research OS 동기화"가 쓰입니다. 원격·인증은 로컬 git 설정을 따릅니다.

---

## 저장 위치 요약

| 기능 | vault 경로 |
|---|---|
| 프로필 | `_data/profile.json` |
| 지식 노트 | `_data/knowledge/` |
| 인사이트 | `_data/artifacts/` |
| 이론 | `_data/theory/` |
| 문헌 | `_data/references.json` + `02_Literature/<topic>/` |
| 실증 | `_data/evidence/<package>.json` |
| 개념 | `03_Concepts/` |
| 논문 장(+버전) | `05_Thesis_Chapters/` (+`.versions/`) |
| 다이어그램·온톨로지·키워드맵 | `06_Figures_Tables/` |
| 루브릭·심사 평가 | `07_Reviewer_Defense/` |
| 누적 지식 | `_data/knowledge-synthesis.md` |
| 대화 로그 | `_data/chat/` |
| 미분류 인테이크 | `_inbox/` · 원본 보관 `_originals/` |
| 재사용 템플릿 | `templates/` |
