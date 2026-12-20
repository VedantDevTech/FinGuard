# FinGuard AI

> **Know what you can truly afford.**  
> Proactive financial intelligence, multi-format statement & receipt ingestion, and deterministic **Safe-to-Spend** guardian for Indian users — built for **Google Gemini 4 Sprints** (Finance Track).

---

## Overview

Visible bank balances can be misleading when rent, EMIs, utilities, credit card statement dues, and emergency savings share the same liquid accounts. **FinGuard AI** consolidates multi-bank balances, imports bank/card CSV, Excel (`.xlsx`), PDF statements, and UPI payment receipts through a 6-step reconciliation wizard, learns personalized merchant categories (e.g., mapping `RAMESH ENTERPRISES` to `Tea & Snacks`), prevents double counting of historical balances, self-transfers, and credit card repayments, flags unusual transactions with explainable risk factors, and pairs deterministic TypeScript accounting with **Firebase Google Authentication**, **Cloud Firestore**, and **Google Gemini** (`gemini-helium`).

> **Important Disclosure:** FinGuard AI never requests bank passwords, PDF passwords, UPI PINs, OTPs, CVVs, or full card/account numbers, and never accesses SMS or Gmail. Uploaded statements are processed ephemerally in memory and are not permanently stored.

---

## Application Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Public SaaS landing page (shows `Open Dashboard` + profile when signed in; never advertises demo mode) |
| `/login` | Firebase Google Authentication (`GoogleAuthProvider` + `signInWithPopup`) |
| `/onboarding` | 7-step personalized financial setup with `Save & Continue Later` & auto-resume |
| `/dashboard` | Protected personal financial overview backed by Cloud Firestore (`users/{uid}/...`) |
| `/transactions` | Protected transaction management, 6-step statement/receipt import, merchant memory & analytics |
| `/settings` | Protected profile, salary, bank accounts, cards, bills, savings goals, language & logout |
| `/demo` | Separate synthetic Indian evaluation overview (unadvertised on public landing page) |
| `/demo/transactions` | Separate synthetic evaluation transactions, 6-step import wizard & downloadable sample files |

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, `output: "standalone"` for Google Cloud Run)
- **Language:** TypeScript (strict mode + integer paise arithmetic, `₹1 = 100 paise`)
- **Authentication & Database:** Firebase Authentication (Google Sign-In) & Cloud Firestore (`finguard-c7d39`) + `firebase-admin` cross-project server token verification
- **Statement & Document Ingestion:** `PapaParse` (CSV), `ExcelJS` (`.xlsx`), `unpdf` (local readable PDF extraction), and `@google/genai` `gemini-helium` multimodal vision (for scanned PDFs & PNG/JPG/WEBP receipts with explicit user consent)
- **UI & Visualizations:** React 19, Tailwind CSS v4, Radix UI / shadcn primitives, Lucide Icons, Framer Motion, Recharts
- **Validation & Testing:** Zod v4, Vitest (**42 automated tests across 6 suites**)

---

## Fictional Sample Statements for Jury Evaluation (`public/samples/`)

Inside the **Import Statement** wizard (at `/transactions` or `/demo/transactions`), you can download or 1-click load six fictional synthetic files:
1. `hdfc-bank-statement-sample.csv` — 100 realistic fictional Indian transactions (Salary, Rent, EMI, BESCOM, Swiggy, repeated ₹20 `RAMESH ENTERPRISES` payments, self-transfer, ATM cash, refund, and a `02:14` midnight high-value alert).
2. `sbi-bank-statement-sample.csv` — Fictional SBI format (`DD MMM YYYY`).
3. `icici-bank-statement-sample.csv` — Fictional ICICI format (`DD-MM-YYYY` + `CR`/`DR` column).
4. `credit-card-statement-sample.csv` — Fictional Credit Card statement including USD international charge & refund.
5. `synthetic-bank-statement-sample.pdf` — Fictional readable PDF bank statement.
6. `sample-upi-receipt.png` — Fictional `₹480.00` UPI payment receipt image for Gemini Vision testing.

---

## Local Setup & Verification

```bash
# 1. Install dependencies
npm install

# 2. Copy placeholder template and populate .env.local
cp .env.example .env.local

# 3. Start local development server
npm run dev

# 4. Run all 42 Vitest financial, auth & Phase 3 acceptance tests
npm test

# 5. Run strict TypeScript, ESLint, and standalone production build
npm run typecheck
npm run lint
npm run build
```

See [`Design.md`](./Design.md) for the complete system architecture, Firestore schema, [`firestore.rules`](./firestore.rules), and Phase 4 roadmap.
