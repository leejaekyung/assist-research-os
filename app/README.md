# Research OS — app

Next.js dashboard for Research OS. See the [root README](../README.md) for the full
overview, quick start, and first-run setup.

## Run

```bash
cp .env.example .env.local      # then set ANTHROPIC_API_KEY
npm install
npm run dev                     # http://localhost:3000
```

`.env.local`:

```
RESEARCH_VAULT=../vault
ANTHROPIC_API_KEY=sk-ant-...
```

- **`src/app`** — routes (pages + `api/` route handlers)
- **`src/components`** — UI
- **`src/lib`** — vault I/O, AI prompt builders, profile, git sync
- Data lives in the sibling **`../vault`** folder (plain files).
