# TeamForge (v1.0 MVP)

> Autonomous Multi-Agent AI Software Engineering Platform

TeamForge enables founders, businesses, and digital agencies to hire a complete team of AI agents (**Manager, Developer, QA, HR**) that transforms a plain-language goal into a tested, production-ready web application running in a secure, sandboxed environment.

---

## Architecture Overview

```
.
├── apps/
│   └── web/                   # Next.js 14 frontend (Dashboard, Kanban, Replay, Scoreboard)
├── packages/
│   ├── db/                    # Prisma PostgreSQL schemas, migrations & client
│   └── gateway/               # Unified Model Gateway (OpenAI, Anthropic, Gemini) + BYOK encryption
├── services/
│   ├── orchestrator/          # State machine, autonomy policies & agent loops
│   └── sandbox-runner/        # Docker container isolation & execution engine
└── docs/
    ├── INVESTOR_ONE_PAGER.md   # Executive summary & market thesis for investors
    └── PITCH_DECK_OUTLINE.md   # 12-slide pre-seed/seed pitch deck framework
```

---

## Core Capabilities (SRS v1.0)

1. **Manager Agent**: Converts plain-language goals into structured specifications, user stories, acceptance criteria, and dependency-mapped tasks.
2. **Developer Agent**: Implements modular file modifications (create, update, delete) and dependency configs.
3. **QA Agent & Sandbox Execution**: Synthesizes real test suites executed inside isolated Docker containers. The authoritative verdict is the real exit code (`0 = pass`).
4. **HR Agent & Cost Router**: Automatically benchmarks models on task difficulties and routes tasks to the most cost-effective qualifying model, lowering costs by 25–40%.
5. **Autonomy Tiers & Human Takeover**: Choose between Level 1 (Suggest only), Level 2 (Act with approval), and Level 3 (Autonomous). The owner can take over any role at any time.

---

## Quickstart (Local Development)

```bash
# 1. Start database and cache services
docker compose up -d

# 2. Install dependencies
npm install

# 3. Generate database client
npm run db:generate
```

---

## Investor & Fundraising Materials
- [Executive One-Pager](docs/INVESTOR_ONE_PAGER.md)
- [Pre-Seed Pitch Deck Outline](docs/PITCH_DECK_OUTLINE.md)
