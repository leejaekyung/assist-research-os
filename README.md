# Research OS

An **AI-native operating system for your research**. It turns a folder of plain-text
files into a living research workspace — literature matrix, evidence tables, concept
library, thesis chapters with version history, ontology canvas, keyword network, and a
RAG assistant that answers from *your* material with citations.

> **File = single source of truth.** The app is just an interface that reads and writes
> plain Markdown / JSON / CSV in your `vault/`. Your data is always yours, in the open,
> greppable and git-friendly — no database, no lock-in.

This is a **template**. Clone it, run the one-time conversational setup, and it becomes
*your* research OS. Nothing about any original author is baked into the code — identity,
research topic, and knowledge all come from **your** profile and vault.

---

## Quick start

Requirements: **Node.js 20+** and an **[Anthropic API key](https://console.anthropic.com/)**.

```bash
git clone <your-fork-url> research-os
cd research-os/app

# 1) configure your key
cp .env.example .env.local
#   then edit .env.local and set ANTHROPIC_API_KEY=sk-ant-...

# 2) install + run
npm install
npm run dev            # → http://localhost:3000
```

On Windows you can instead double-click **`start.bat`** at the repo root (it copies the
env template if missing, installs deps on first run, and opens the browser).

### First run — conversational setup

The first time you open the app it takes you to a **chat-based setup** (`/setup`). Just talk:

1. Tell it **your field and research topic** — it saves your profile so every AI feature
   (assistant, literature rating, keyword map, chapter co-author) is grounded in *your* work.
2. **Paste or describe your existing knowledge** — background, key ideas, notes, recurring
   concepts. It distills each into a knowledge note in your vault, seeding the RAG so the
   assistant can cite your own material from day one.

When you're done, click **연구 시작하기 → / Start**. You can revise everything later in
**Settings › Profile**.

---

## What's inside

> Full, per-feature walkthrough (how to use · what the AI does · where data is stored):
> **[docs/GUIDE.md](docs/GUIDE.md)**.

| Area | What it does |
|---|---|
| **Inbox** | Drop any file (PDF, doc, note) → AI classifies and files it into the vault |
| **References** | Literature matrix with AI star-rating relevance/impact against your topic |
| **Evidence** | Empirical data tables with data-governance flags (verified / estimate) |
| **Thesis** | Chapters with live AI co-authoring + version snapshots |
| **Algorithm/Theory** | Distill prose into clean math/algorithms (LaTeX) |
| **Ontology / Canvas** | Mermaid diagrams + a Palantir-style ontology canvas of your research |
| **Keyword Map** | AI-generated keyword network with per-cluster journal suggestions |
| **Defense** | Reviewer-style rubric evaluation of your manuscripts |
| **Assistant** | RAG chat over your entire vault, with source citations |
| **Vault agent** | A floating agent that reads/writes/organizes vault files as you work |

## How it works

- **Data lives in `vault/`** — plain files, grouped into numbered folders (`03_Concepts`,
  `05_Thesis_Chapters`, …) plus `_data/`. Reusable starters are in `vault/templates/`.
- **Your profile** lives in `vault/_data/profile.json` (written by setup / Settings). Every
  AI prompt reads it — no personal identifiers are hardcoded anywhere in the app.
- **AI engine:** Anthropic `claude-opus-4-8` with adaptive thinking, structured output,
  and SSE streaming for real-time co-editing.

## Your data stays local

By default `.gitignore` **does not commit your vault content** — only the empty folder
skeleton and `vault/templates/` are tracked. Your notes, PDFs, data, and `profile.json`
stay on your machine unless you choose to commit them. Your `ANTHROPIC_API_KEY` lives in
`app/.env.local`, which is gitignored.

## Deploying beyond localhost

This app needs a **persistent filesystem + SSE** (not serverless-friendly). For a shared
or always-on instance, run it on a VPS / Docker / NAS and add authentication, HTTPS, and
disk backups. Keep the API key in a server environment variable.

## License

Provided as a template for you to adapt. Add your own license before distributing.
