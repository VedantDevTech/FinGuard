# FinGuard AI — Architecture & System Design (`Design.md`)

**Tagline:** *Know what you can truly afford.*  
**Track:** Google Gemini 4 Sprints — Finance Track

---

## 1. Executive Summary & Core Innovation

Indian salaried users, students, freelancers, and business owners routinely hold a primary salary account alongside secondary emergency/goal savings accounts, multiple UPI handles, debit cards, credit cards, and standing NACH/BBPS mandates. Visible bank balances create an **illusion of liquidity**—leading users to spend money that is silently spoken for by rent, EMIs, utility bills, previous-cycle credit card dues, or protected savings.

**FinGuard AI** solves this through a **deterministic integer-paise Virtual Reservation & Safe-to-Spend Engine**, **multi-format statement & receipt ingestion**, **personalized merchant memory**, **Firebase Google Authentication**, **owner-isolated Cloud Firestore persistence**, and **grounded server-side Google Gemini intelligence**:

$$\text{Safe-to-Spend} = \text{Eligible Liquid Balances} - \text{Protected Savings} - \text{Remaining Unpaid Obligations} - \text{Remaining Monthly Savings Goal} - \text{Uncovered Credit Commitments}$$

FinGuard AI **never claims to physically block bank accounts, connect to live banking/SMS/Gmail APIs, or move real money**; instead, it maintains a transparent virtual reservation ledger that prevents double counting across bank transfers, historical statement imports, bill payments, loan EMIs, ATM cash withdrawals, and credit card cycles.

---

## 2. Cross-Project Cloud, Ingestion & AI Architecture

- **Firebase Authentication & Cloud Firestore Project:** `finguard-c7d39` (`finguard-c7d39.firebaseapp.com`)
- **Google Cloud Run & Gemini API Host Project:** `geminisprints26pnq-4906`

```mermaid
flowchart LR
    subgraph Client["Next.js 15 App Router Client (React 19)"]
        Landing["Public SaaS Landing (/)"]
        AuthUI["Google OAuth (/login)"]
        Wizard["7-Step Onboarding (/onboarding)"]
        PersonalDash["Personal Dashboard (/dashboard)"]
        TxnsUI["Transactions, 6-Step Import & Analytics (/transactions)"]
        SettingsUI["Profile & Settings (/settings)"]
        DemoUI["Isolated Evaluation Workspace (/demo & /demo/transactions)"]
        Parser["Deterministic CSV Parser, Deduplicator & Risk Engine (Integer Paise)"]
    end

    subgraph FirebaseProj["Firebase Project (finguard-c7d39)"]
        FBAuth["Firebase Google Auth (browserLocalPersistence)"]
        Firestore["Cloud Firestore (users/{uid}/...) + Owner-Only Rules"]
    end

    subgraph CloudRunProj["Cloud Run & AI Project (geminisprints26pnq-4906)"]
        TokenGuard["Server Token Guard (Pinned aud/iss = finguard-c7d39)"]
        ExtractAPI["POST /api/transactions/extract (ExcelJS + unpdf + Gemini Vision)"]
        CatAPI["POST /api/transactions/categorize (PII-Redacted Gemini JSON)"]
        InsightsAPI["POST /api/insights"]
        Gemini["Google GenAI SDK (gemini-helium)"]
    end

    AuthUI --> FBAuth
    Wizard --> Firestore
    PersonalDash --> Firestore
    TxnsUI --> Parser
    TxnsUI --> Firestore
    TxnsUI -->|"Explicit Consent + Bearer Token"| ExtractAPI
    TxnsUI -->|"Redacted Merchants + Consent"| CatAPI
    PersonalDash -->|"Bearer Token + Aggregates"| InsightsAPI
    ExtractAPI --> TokenGuard
    CatAPI --> TokenGuard
    InsightsAPI --> TokenGuard
    ExtractAPI --> Gemini
    CatAPI --> Gemini
    InsightsAPI --> Gemini
```

### Key Phase 3 Architectural & Security Decisions

1. **Multi-Format Ingestion & Ephemeral Processing (`src/features/transactions/engine/statement-parser.ts`, `src/app/api/transactions/extract/route.ts`)**:
   - **CSV & Excel (`.xlsx`)**: Parsed 100% deterministically (`PapaParse` & `ExcelJS`) across HDFC, SBI, ICICI, and credit card layouts—auto-detecting header rows past bank preamble metadata, Indian date formats (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD MMM YYYY`, `YYYY-MM-DD`), Indian commas, separate withdrawal/deposit columns, and `CR`/`DR` indicators.
   - **Readable vs. Scanned PDFs & Receipt Images (`PNG`/`JPG`/`WEBP`)**: Verifies file magic bytes, enforces size (`≤ 10 MB`) and page (`≤ 30 pages`) caps, handles `/Encrypt` password-protected PDFs gracefully without requesting passwords, extracts readable PDFs locally via `unpdf`, and uses `gemini-helium` multimodal vision **only when explicit user AI consent is granted**. Raw uploaded statements are processed strictly in ephemeral memory and never stored.
   - **Zero Invented Metadata**: Date-only statement rows remain date-only (`hasExplicitTime: false`) and never trigger false late-night timestamp alerts.

2. **Idempotent Deduplication & Critical Historical Balance Rule (`src/features/transactions/engine/reconciliation-and-risk.ts`)**:
   - Uses reference IDs, `(date, direction, amountPaise, runningBalancePaise, normalizedMerchant)` tuples, and stable FNV-1a hashes to skip confirmed duplicates across repeated or overlapping monthly statements while preserving legitimate same-day repeat purchases (e.g., two `₹20` tea payments).
   - **Historical vs. Live Balance Reconciliation**: Importing past statements into an account whose current balance was already entered during onboarding defaults to `historical_already_reflected` (`₹0` net balance deduction—zero double-counting), while `adjust_current_balance` mode updates live balances and linked obligations accurately.

3. **4-Tier Categorization & Personalized Merchant Memory (`src/features/transactions/engine/categorizer.ts`, `MerchantMemoryModal`)**:
   - Supports 32 granular categories separated cleanly from `SpendingPurpose` (`essential`, `discretionary`, `savings`, `investment`, `debt_repayment`, `internal_transfer`, `business`, `unknown`).
   - Priority order: (1) User-owned `merchantRules` in Firestore (`users/{uid}/merchantRules/{id}`), (2) Deterministic Indian merchant/narration dictionary, (3) Consent-gated PII-redacted Gemini JSON classification (`/api/transactions/categorize`), (4) Interactive `"Teach"` prompt (*"What was RAMESH ENTERPRISES for?"*) that never assumes generic merchant names are wasteful.

4. **Expense Analytics, Recurring Detection & Explainable Risk (`analytics-and-behavior.ts`, `recurring-detector.ts`)**:
   - Computes daily trends, weekday patterns, category/merchant/rail/bank rollups, small-expense monthly totals + `12×` annualized projections, payday concentration, MoM category spikes, subscription loads, and recurring payment candidates (`users/{uid}/recurringCandidates/{id}`, requiring explicit user confirmation before creating obligations).
   - Explainable anomaly scoring (`low`, `review_recommended`, `high`) lists every contributing factor without declaring automatic fraud.

---

## 3. Feature-Based Directory Structure

```text
firestore.rules                            # Owner-only rules for users/{uid} + 13 subcollections
public/
├── finguard-logo.png                      # Official F-Shield transparent square logo
└── samples/                               # 6 clearly labeled fictional sample CSV/PDF/PNG files
src/
├── app/
│   ├── api/
│   │   ├── auth/session/route.ts          # Server Firebase ID token verification endpoint
│   │   ├── insights/route.ts              # Server-only Gemini financial insight route
│   │   └── transactions/
│   │       ├── categorize/route.ts        # Consent-gated PII-redacted Gemini categorizer
│   │       └── extract/route.ts           # Server XLSX, local PDF (unpdf) & Gemini Vision extractor
│   ├── dashboard/page.tsx                 # Protected Firestore-backed Personal Overview
│   ├── demo/
│   │   ├── page.tsx                       # Isolated synthetic evaluation overview (/demo)
│   │   └── transactions/page.tsx          # Isolated synthetic evaluation transactions & import (/demo/transactions)
│   ├── login/page.tsx                     # Firebase Google Authentication (/login)
│   ├── onboarding/page.tsx                # 7-step personalized financial setup (/onboarding)
│   ├── settings/page.tsx                  # Profile, accounts, cards, bills, goals & logout (/settings)
│   ├── transactions/page.tsx              # Protected Personal Transactions & Import Workspace (/transactions)
│   └── page.tsx                           # Production SaaS Landing Page (/)
├── features/
│   ├── accounts/                          # Multi-bank, Cash Wallet, Credit Card & Loan cards
│   ├── ai-insights/                       # Gemini Insight card & schemas
│   ├── auth/                              # Firebase GoogleAuthProvider & session context
│   ├── budget-salary/                     # Salary allocation bar, bills & budget editor
│   ├── dashboard/                         # Personal & Demo dashboard views, KPIs, waterfall
│   ├── finance/                           # Core integer-paise Safe-to-Spend engine & ledger mutations
│   ├── landing/                           # 11-section production SaaS landing page
│   ├── onboarding/                        # 7-step onboarding wizard
│   ├── persistence/                       # Firestore CRUD/chunked-batch service & Zod schemas
│   ├── settings/                          # Personal settings & CRUD manager
│   └── transactions/
│       ├── components/                    # Workspace view, 6-step Import Wizard, Merchant Memory, Analytics
│       ├── engine/                        # CSV/PDF/XLSX parser, categorizer, deduplicator, recurring & behavior
│       └── __tests__/                     # 13 Phase 3 acceptance & multi-format extraction tests
└── lib/firebase/                          # HMR-safe Firebase client & cross-project Admin token verifier
```

---

## 4. Phase Implementation Status & Next Roadmap

### Implemented Through Phase 3
- **Phase 1 & 1.5**: Deterministic integer-paise Safe-to-Spend engine, 3-month synthetic Indian dataset in `/demo`, grounded `gemini-helium` server insight integration, official F-Shield branding, and 11-section production SaaS landing page (`/`).
- **Phase 2**: Firebase Google Authentication, cross-project server token verification (`finguard-c7d39` ↔ `geminisprints26pnq-4906`), 7-step `/onboarding`, owner-isolated Firestore persistence (`firestore.rules`), `/dashboard`, and `/settings`.
- **Phase 3**: Dedicated `/transactions` (and isolated `/demo/transactions`), 6-step multi-format Import Review Wizard (CSV, XLSX, PDF, PNG/JPG/WEBP receipts), 6 fictional downloadable sample files, idempotent duplicate & overlap handling, historical-vs-live balance reconciliation, 32-category + purpose pipeline, personalized Merchant Memory rules, recurring payment detection, daily/weekly/category/behavioral analytics, and explainable risk review.

### Planned for Phase 4
- **Interactive Purchase Affordability Simulator (`/simulator`)**: Upfront vs. no-cost/standard EMI schedules, amortization, and multi-month Safe-to-Spend trajectory.
- **Dedicated Multi-Turn Gemini Financial Advisor (`/advisor`)**: Function-calling agent over verified ledger tools (`simulatePurchase`, `simulateSalaryDelay`, `compareSpendingCycles`).
- **Full Multilingual UI & Voice Assistance**: Complete Hindi (`हिन्दी`) and Marathi (`मराठी`) UI localization and Gemini speech/TTS support.
