# Research OS — 앱

Research OS의 Next.js 대시보드. 전체 개요·빠른 시작·첫 실행 셋업은 [루트 README](../README.md)를
보세요.

## 실행

```bash
cp .env.example .env.local      # 그다음 ANTHROPIC_API_KEY 설정
npm install
npm run dev                     # http://localhost:3000
```

`.env.local`:

```
RESEARCH_VAULT=../vault
ANTHROPIC_API_KEY=sk-ant-...
```

- **`src/app`** — 라우트(페이지 + `api/` 라우트 핸들러)
- **`src/components`** — UI
- **`src/lib`** — vault 입출력, AI 프롬프트 빌더, 프로필, git 동기화
- 데이터는 형제 폴더 **`../vault`**(평문 파일)에 있습니다.
