# FinGuard AI

> **Know what you can truly afford.**  
> Proactive financial intelligence and deterministic **Safe-to-Spend** guardian for Indian users — built for **Google Gemini 4 Sprints** (Finance Track).

---

## Overview

Visible bank balances can be misleading when rent, EMIs, utilities, credit card statement dues, and emergency savings share the same liquid accounts. **FinGuard AI** consolidates multi-bank balances, virtually ring-fences essential obligations and protected savings using integer-paise precision, prevents double counting of self-transfers and credit card repayments, flags unusual transactions for review, and pairs deterministic TypeScript accounting with grounded server-side **Google Gemini** insights.

> **Important Prototype Disclosure:** All bank accounts, cards, UPI handles, and 3-month transaction histories (Oct–Dec 2026) in this prototype use **synthetic Indian financial data**. Virtual reservations are accounting guardrails and do not physically block or move real bank funds.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, `output: "standalone"` for Google Cloud Run)
- **Language:** TypeScript (strict mode + integer paise arithmetic)
- **UI & Styling:** React 19, Tailwind CSS v4, Radix UI / shadcn primitives, Lucide Icons, Framer Motion
- **Visualizations:** Recharts + custom proportional allocation & horizontal category bars
- **State & Validation:** Zustand (`localStorage` persistence + Demo Reset), Zod v4
- **AI SDK:** Official `@google/genai` (`>= 3.8.0`) using `ai.interactions.create` with `gemini-helium`
- **Testing:** Vitest

---

## Local Setup Instructions

### 1. Prerequisites
- **Node.js** `>= 22.0.0`
- **npm** `>= 10.0.0`

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env.local`:

```bash
cp .env.example .env.local
```

Edit `.env.local` and set your server-side Gemini API key (obtainable from [Google AI Studio](https://aistudio.google.com/apikey)):

```env
GEMINI_API_KEY=your_google_ai_studio_api_key_here
GEMINI_MODEL=gemini-helium
```

- **Security Note:** Never prefix `GEMINI_API_KEY` with `NEXT_PUBLIC_`. All Gemini calls execute strictly on the server inside `src/app/api/insights/route.ts`.
- **Running Without an API Key:** If `GEMINI_API_KEY` is omitted, the app runs seamlessly and clearly indicates that it is operating in **Deterministic Fallback Mode** without faking AI calls.

### 4. Start the Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Verification & Scripts

```bash
# Run Vitest financial calculation & acceptance tests
npm test

# Run TypeScript strict type checking
npm run typecheck

# Run ESLint
npm run lint

# Build production standalone bundle
npm run build
```

---

## Google Cloud Run Deployment (Ready for Phase 2+)

The repository includes a multi-stage `Dockerfile` configured for Next.js `standalone` output on port `8080`:

```bash
gcloud run deploy finguard-ai \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_MODEL=gemini-helium \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
```

See [Design.md](./Design.md) for the complete system architecture, Safe-to-Spend accounting invariants, and Phase 2 roadmap.
