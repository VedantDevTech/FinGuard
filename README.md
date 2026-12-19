# FinGuard AI

> **Know what you can truly afford.**  
> Proactive financial intelligence and deterministic **Safe-to-Spend** guardian for Indian users — built for **Google Gemini 4 Sprints** (Finance Track).

---

## Overview

Visible bank balances can be misleading when rent, EMIs, utilities, credit card statement dues, and emergency savings share the same liquid accounts. **FinGuard AI** consolidates multi-bank balances, virtually ring-fences essential obligations and protected savings using integer-paise precision, prevents double counting of self-transfers, loan EMIs, and credit card repayments, flags unusual transactions for review, and pairs deterministic TypeScript accounting with **Firebase Google Authentication**, **owner-isolated Cloud Firestore persistence**, and grounded server-side **Google Gemini** insights.

> **Important Disclosure:** FinGuard AI never requests bank passwords, UPI PINs, OTPs, CVVs, or full card/account numbers (only masked last-4 digits are stored). Manually entered accounts are labeled `Manual`—never described as live bank connections—and virtual reservations are accounting guardrails that never physically lock or move real bank funds.

---

## Application Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Public SaaS landing page (shows `Open Dashboard` + profile when signed in) |
| `/login` | Firebase Google Authentication (`GoogleAuthProvider` + `signInWithPopup`) |
| `/onboarding` | 7-step personalized financial setup with `Save & Continue Later` & auto-resume |
| `/dashboard` | Protected personal financial dashboard backed by Cloud Firestore (`users/{uid}/...`) |
| `/settings` | Protected profile, salary, bank accounts, cards, bills, savings goals, language & logout |
| `/demo` | Separate synthetic Indian evaluation workspace (unadvertised on public landing page) |

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, `output: "standalone"` for Google Cloud Run)
- **Language:** TypeScript (strict mode + integer paise arithmetic, `₹1 = 100 paise`)
- **Authentication & Database:** Firebase Authentication (Google Sign-In) & Cloud Firestore (`finguard-c7d39`) + `firebase-admin` cross-project server token verification
- **UI & Styling:** React 19, Tailwind CSS v4, Radix UI / shadcn primitives, Lucide Icons, Framer Motion
- **Visualizations:** Recharts + custom proportional allocation & horizontal category bars
- **Validation & Demo Store:** Zod v4, Zustand (isolated to `/demo`)
- **AI SDK:** Official `@google/genai` (`>= 3.8.0`) using `ai.interactions.create` with `gemini-helium`
- **Testing:** Vitest (28 unit & route-protection tests across 5 suites)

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

Populate `.env.local` with:
1. **Gemini Server Key** (Google Cloud / AI Studio project `geminisprints26pnq-4906`):
   - `GEMINI_API_KEY`
   - `GEMINI_MODEL=gemini-helium`
2. **Firebase Web Client Config** (Firebase Console → Project Settings → General → Your apps for `finguard-c7d39`):
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=finguard-c7d39.firebaseapp.com`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID=finguard-c7d39`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=finguard-c7d39.firebasestorage.app`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=653041305906`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
3. **Firebase Server / Cross-Project Admin Config**:
   - `FIREBASE_PROJECT_ID=finguard-c7d39`
   - Optional for full revocation-checked Admin SDK / server Firestore access across projects: `FIREBASE_SERVICE_ACCOUNT_JSON` (or `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`, or `FIREBASE_USE_ADC=true` when cross-project IAM is granted).

> **Security Note:** `.env.local` is ignored by `.gitignore` and `.dockerignore`. Never prefix `GEMINI_API_KEY` or `FIREBASE_PRIVATE_KEY` with `NEXT_PUBLIC_`.

### 4. Firestore Security Rules
Owner-only Firestore security rules (`request.auth.uid == userId`, integer-paise validation, and default deny) are defined in [`firestore.rules`](./firestore.rules). Review them before publishing to Firebase Console (`finguard-c7d39` → Firestore Database → Rules).

### 5. Start the Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Verification & Scripts

```bash
# Run Vitest financial calculation, onboarding compiler & auth-guard tests
npm test

# Run TypeScript strict type checking
npm run typecheck

# Run ESLint
npm run lint

# Build production standalone bundle
npm run build
```

See [`Design.md`](./Design.md) for the complete cross-project system architecture, Firestore schema, Safe-to-Spend accounting invariants, and Phase 3 roadmap.
