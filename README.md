# HSK Mentor AI — HSK 3.0 Study Studio, AI Exam Coach & Brazil Test Radar

[![Live Demo](https://img.shields.io/badge/Live%20Demo-hsk--mentor--ai.vercel.app-1B6E53?style=flat&logo=vercel&logoColor=white)](https://hsk-mentor-ai.vercel.app/)
[![CI](https://github.com/mariosantos-05/hsk-mentor-ai/actions/workflows/ci.yml/badge.svg)](https://github.com/mariosantos-05/hsk-mentor-ai/actions/workflows/ci.yml)
[![Weekly Exam Sync](https://github.com/mariosantos-05/hsk-mentor-ai/actions/workflows/sync-exams.yml/badge.svg)](https://github.com/mariosantos-05/hsk-mentor-ai/actions/workflows/sync-exams.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-B83227.svg)](./LICENSE)

**Live App:** [https://hsk-mentor-ai.vercel.app](https://hsk-mentor-ai.vercel.app/)

A **zero-cost ($0/month) full-stack Next.js + TypeScript + AI** Mandarin learning platform built around the **HSK 3.0 standard** (effective globally December 13, 2026), featuring all **11,470 HSK 3.0 & 2.0 vocabulary entries**, deterministic daily word rotations, a **Zod-validated AI Exam Teacher agent**, and a live **Brazil HSK Exam Date Radar** covering all 14 Brazilian Confucius Institutes.

---

## Core Capabilities

1. **Daily Rotation Studio (`/api/vocabulary/daily`)**
   - Deterministic date-seeded daily word batches (mulberry32 PRNG + Fisher-Yates shuffle) for every **HSK 3.0 band (Bands 1–6 + Band 7–9)**, with an optional toggle to classic **HSK 2.0 (Levels 1–6)**.
   - Shuffle extra study batches on the same day, flip cards in Recall Mode, listen to native Mandarin pronunciation via browser `zh-CN` Web Speech synthesis, and persist mastered/weak words locally.
2. **Complete Vocabulary Vault (`/api/vocabulary`)**
   - Server-side indexed search and pagination over all **11,470** vocabulary entries (Simplified Hanzi, Traditional, Tone-Marked Pinyin, tone-stripped Pinyin, English glosses, radicals, POS tags, and HSK 3.0 / 2.0 band badges).
   - Explicitly flags **mandatory same-day Speaking (HSKK)** requirements on HSK 3.0 Bands 3–6 and the 200-minute computer format for HSK 7–9.
3. **AI Exam Teacher Agent (`/api/agent/quiz`)**
   - Generates tailored HSK 3.0 practice quizzes across **Mixed**, **Context Cloze**, **Meaning**, and **Pinyin & Tones** modes, automatically prioritizing the learner's missed/weak words.
   - **Dual-Mode $0 Architecture**:
     - **Live LLM Mode:** When `GEMINI_API_KEY` (Google AI Studio free tier) is configured, generates natural idiomatic HSK 3.0 questions parsed strictly through **Zod schemas** (`LlmQuizBatchSchema`).
     - **$0 Deterministic Corpus Fallback:** When running with zero API keys or if upstream quota/network fails, seamlessly falls back to a part-of-speech-aware distractor & cloze generator built on the full 11,470-word corpus.
4. **Brazil HSK 3.0 Exam Radar (`/api/exams` & `/api/exams/sync`)**
   - Tracks all **11 official 2027 CTI HSK 1–6 + Speaking dates** and **2 HSK 7–9 dates** (May 23 & Nov 20, 2027) with real-time countdowns and live Paper (27-day) / iBT (10-day) registration status badges (`open`, `closing_soon`, `closed`).
   - Directory of **14 Brazilian Confucius Institute test centers** filterable by state/region (including **UnB — Brasília/DF**, FAAP, UNESP, Unicamp, PUC-Rio, UFF, UFMG, UFRGS, UFBA, UFC, UPE, UFG, UEPA, and Chinbra).
   - **Continuous Verification:** On-demand live probe via `POST /api/exams/sync` plus a free weekly **GitHub Actions cron workflow** (`.github/workflows/sync-exams.yml`) that checks upstream CTI/HSK sources every Monday and updates `src/data/brazil-exams.json`.

---

## Architecture

```
src/
├── app/
│   ├── api/
│   │   ├── vocabulary/route.ts        # Paginated search over 11,470 HSK 3.0/2.0 entries
│   │   ├── vocabulary/daily/route.ts  # Deterministic date-seeded daily word rotation
│   │   ├── agent/quiz/route.ts        # Zod-validated AI Exam Teacher endpoint
│   │   ├── exams/route.ts             # 2027 Brazil HSK 3.0 calendar + 14 centers API
│   │   └── exams/sync/route.ts        # Live server-side source verifier
│   ├── layout.tsx                     # Typography (Plus Jakarta Sans, Noto Serif SC, JetBrains Mono) + SEO
│   ├── globals.css                    # Warm Rice-Paper & Cinnabar Ink design system (Vanilla CSS)
│   └── page.tsx                       # SSR bootstrap loading initial HSK 3.0 state
├── components/
│   └── HskMentorApp.tsx               # 4-tab interactive client studio
├── data/
│   ├── hsk-vocabulary.json            # Full MIT-licensed HSK 3.0 + 2.0 corpus (11,470 words, server-only)
│   └── brazil-exams.json              # Verified 2027 CTI HSK 3.0 dates & 14 Brazilian centers
└── lib/
    ├── types.ts                       # End-to-end TypeScript contracts
    ├── vocabulary.ts                  # Band metadata, PRNG rotation, search/pagination
    ├── ai-teacher.ts                  # Gemini structured JSON agent + $0 corpus fallback
    ├── exams.ts                       # Deadline status engine + live HTTP source checker
    └── __tests__/hsk.test.ts          # Vitest unit & integration test suite
```

---

## Quick Start ($0 Local Setup)

```bash
git clone https://github.com/mariosantos-05/hsk-mentor-ai.git
cd hsk-mentor-ai
npm install
npm run dev
```

Open `http://localhost:3000`. Everything works immediately with **$0 cost and zero API keys required**.

### Optional: Enable Live Google Gemini Generation (Free Tier)

```bash
cp .env.example .env.local
# Add your free Google AI Studio key to GEMINI_API_KEY
```

### Run Tests, Lint & Production Build

```bash
npm test          # Vitest unit & integration tests
npm run lint      # ESLint (Next.js core-web-vitals + TypeScript)
npm run build     # Production Next.js App Router build
npm run sync:exams # Verify live HSK 2027 calendar sources
```

---

## Free Deployment (Vercel Hobby — $0/month)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/import?s=https%3A%2F%2Fgithub.com%2Fmariosantos-05%2Fhsk-mentor-ai)

1. Click **Deploy with Vercel** above (or import `mariosantos-05/hsk-mentor-ai` at [vercel.com/new](https://vercel.com/new)).
2. *(Optional)* Add a free Google AI Studio `GEMINI_API_KEY` under **Environment Variables** for live Gemini-generated exam sentences (works at `$0` even without it).
3. Click **Deploy** — Next.js App Router API routes and SSR work out of the box on Vercel's free Hobby tier.

---

## Data Attribution & License

- Vocabulary dataset derived from [`drkameleon/complete-hsk-vocabulary`](https://github.com/drkameleon/complete-hsk-vocabulary) (MIT License), covering HSK 3.0 Bands 1–6 & 7–9 and HSK 2.0 Levels 1–6.
- 2027 HSK 3.0 exam dates sourced from CTI (`chinesetest.cn`) and Brazilian Confucius Institute schedules.
- Licensed under the [MIT License](./LICENSE).

Built by **Mario Augusto Vieira dos Santos** — Computer Engineering @ UnB (Brasília, Brazil) · HSK 3 · Huawei Seeds for The Future Alumni.
