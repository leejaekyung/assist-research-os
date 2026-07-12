# Research OS

**연구를 위한 AI 네이티브 운영체제.** 평문 파일 폴더 하나를 살아있는 연구 워크스페이스로
바꿉니다 — 문헌 매트릭스, 실증 데이터 표, 개념 라이브러리, 버전관리되는 논문 장, 온톨로지
캔버스, 키워드 네트워크, 그리고 *내 자료*에서 출처를 달아 답하는 RAG 어시스턴트.

> **파일 = 단일 진실 공급원.** 앱은 `vault/`의 평문 Markdown / JSON / CSV를 읽고 쓰는 인터페이스일
> 뿐입니다. 데이터는 언제나 내 것이며, 열려 있고, grep·git 친화적입니다 — DB도, 종속도 없습니다.

이것은 **템플릿**입니다. 복제해서 한 번의 대화형 셋업을 거치면 *나만의* Research OS가 됩니다.
원저자와 관련된 그 무엇도 코드에 박혀 있지 않습니다 — 정체성·연구 주제·지식은 모두 **당신의**
프로필과 vault에서 옵니다.

---

## 빠른 시작

필요: **Node.js 20+**, **[Anthropic API 키](https://console.anthropic.com/)**.

```bash
git clone <내-저장소-URL> research-os
cd research-os/app

# 1) API 키 설정
cp .env.example .env.local
#   .env.local 을 열어 ANTHROPIC_API_KEY=sk-ant-... 를 채운다

# 2) 설치 + 실행
npm install
npm run dev            # → http://localhost:3000
```

Windows에서는 저장소 루트의 **`start.bat`**을 더블클릭해도 됩니다(없으면 env 템플릿을 복사하고,
최초 실행 시 의존성을 설치한 뒤 브라우저를 엽니다).

### 첫 실행 — 대화형 셋업

앱을 처음 열면 **대화형 셋업**(`/setup`)으로 안내합니다. 그냥 대화하면 됩니다:

1. **분야와 연구 주제**를 말하면 프로필이 저장되어, 모든 AI 기능(어시스턴트·문헌 평가·키워드
   맵·논문 공동저자)이 *내* 연구에 맞춰집니다.
2. **기존 지식을 붙여넣거나 설명하면** — 배경·핵심 아이디어·노트·자주 쓰는 개념 — AI가 각각을
   지식 노트로 정리해 vault에 저장합니다. RAG가 시딩되어 첫날부터 어시스턴트가 내 자료를 인용할
   수 있습니다.

끝나면 **연구 시작하기 →**. 이후 언제든 **설정 › 프로필**에서 수정할 수 있습니다.

---

## 무엇이 들어 있나

> 기능별 상세 안내(사용법 · AI 동작 · 데이터 저장 위치): **[docs/GUIDE.md](docs/GUIDE.md)**.

| 영역 | 하는 일 |
|---|---|
| **Inbox** | 아무 파일(PDF·문서·메모)이나 던지면 AI가 분류해 vault에 정리 |
| **References** | 문헌 매트릭스 + AI가 내 주제 대비 관련성·영향력을 별점으로 평가 |
| **Evidence** | 실증 데이터 표 + 데이터 거버넌스 플래그(실측/추정) |
| **Thesis** | 논문 장을 AI가 실시간 공동 저술 + 버전 스냅샷 |
| **Algorithm/Theory** | 산문을 깔끔한 수학·알고리즘(LaTeX)으로 증류 |
| **Ontology / Canvas** | Mermaid 다이어그램 + 팔란티어식 온톨로지 캔버스 |
| **Keyword Map** | AI 키워드 네트워크 + 군집별 학술지 제안 |
| **Defense** | 원고를 심사 루브릭으로 채점 |
| **Assistant** | vault 전체 지식 위 RAG 대화(출처 표기) |
| **Vault 에이전트** | 작업 중 vault 파일을 읽고·쓰고·정리하는 플로팅 에이전트 |

## 동작 방식

- **데이터는 `vault/`에.** 평문 파일을 번호 폴더(`03_Concepts`, `05_Thesis_Chapters`, …)와
  `_data/`로 묶습니다. 재사용 가능한 시작 템플릿은 `vault/templates/`에 있습니다.
- **프로필**은 `vault/_data/profile.json`(셋업/설정에서 작성). 모든 AI 프롬프트가 이 값을 읽으며,
  앱 어디에도 개인 식별자가 하드코딩되어 있지 않습니다.
- **AI 엔진:** Anthropic `claude-opus-4-8` (adaptive thinking, 구조화 출력, 실시간 공동 편집용 SSE
  스트리밍).

## 내 데이터는 로컬에 남습니다

기본 `.gitignore`는 **vault 내용을 커밋하지 않습니다** — 빈 폴더 골격과 `vault/templates/`만
추적됩니다. 노트·PDF·데이터·`profile.json`은 직접 커밋하지 않는 한 내 컴퓨터에만 있습니다.
`ANTHROPIC_API_KEY`는 gitignore된 `app/.env.local`에 보관됩니다.

## localhost 너머로 배포하기

이 앱은 **영속 파일시스템 + SSE**가 필요합니다(서버리스에 부적합). 공유·상시 인스턴스는
VPS / Docker / NAS에서 돌리고 인증·HTTPS·디스크 백업을 추가하세요. API 키는 서버 환경변수로
두세요.

## 라이선스

당신이 각색해 쓰라고 제공하는 템플릿입니다. 배포 전 원하는 라이선스를 추가하세요.
