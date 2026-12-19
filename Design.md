# FinGuard AI — Architecture & System Design (`Design.md`)

**Tagline:** *Know what you can truly afford.*  
**Track:** Google Gemini 4 Sprints — Finance Track

---

## 1. Executive Summary & Core Innovation

Indian salaried users routinely hold a primary salary account alongside secondary emergency/goal savings accounts, multiple UPI handles, debit cards, credit cards, and standing NACH/BBPS mandates. Visible bank balances create an **illusion of liquidity**—leading users to spend money that is silently spoken for by rent, EMIs, utility bills, previous-cycle credit card dues, or protected savings.

**FinGuard AI** solves this through a **deterministic integer-paise Virtual Reservation & Safe-to-Spend Engine** paired with a **grounded server-side Gemini Financial Guardian**:

$$\text{Safe-to-Spend} = \text{Eligible Liquid Balances} - \text{Protected Savings} - \text{Remaining Unpaid Obligations} - \text{Remaining Monthly Savings Goal} - \text{Uncovered Credit Commitments}$$

FinGuard AI **never claims to physically block bank accounts or move real money**; instead, it maintains a transparent virtual reservation ledger that prevents double counting across bank transfers, bill payments, ATM cash withdrawals, and credit card cycles.

---

## 2. System Architecture

```mermaid
flowchart LR
    subgraph Client["Next.js App Router Client (React 19 + Zustand)"]
        UI["Unified Overview Dashboard"]
        Modals["Add Transaction & Salary/Budget Editors"]
        Store["Persisted Ledger Store (localStorage)"]
        Engine["Deterministic Safe-to-Spend Engine (Integer Paise)"]
    end

    subgraph Server["Next.js Node.js Server Runtime (Cloud Run Ready)"]
        Route["POST /api/insights"]
        Validator["Zod Request & Structured Output Schemas"]
    end

    subgraph GoogleAI["Google Gemini API (@google/genai >= 3.8)"]
        Helium["gemini-helium (Interactions API, store: false)"]
    end

    UI --> Modals
    Modals --> Store
    Store --> Engine
    Engine --> UI
    Engine -->|"Sanitized rupee aggregates (no raw PII)"| Route
    Route --> Validator
    Validator --> Helium
    Helium -->|"Strict JSON Schema Output"| Route
    Route --> UI
```

### Key Architectural Decisions

1. **Integer Paise Arithmetic (`src/features/finance/currency.ts`)**:
   - Every balance, obligation, credit limit, and transaction is stored and computed in integer paise (`₹1 = 100 paise`) to eliminate IEEE-754 floating-point rounding drift.
   - Custom deterministic Indian numbering formatter (`formatINR`) formats lakhs and crores accurately (`₹1,50,000`, `-₹5,000`, `₹1.15L`).

2. **Anti-Double-Counting Ledger Invariants (`src/features/finance/engine/safe-to-spend.ts`)**:
   - **Internal Self-Transfers**: Transfers between owned accounts (`HDFC → ICICI`) adjust individual balances equally while keeping `combinedBankBalancePaise`, `safeToSpendPaise`, and monthly consumption expenditure unchanged.
   - **Paid Reserved Obligations**: Settling a reserved bill (`₹25,000` rent) reduces both the source bank balance and the remaining unpaid reservation by `₹25,000`, keeping `Safe-to-Spend` steady unless actual spend exceeds the reserved budget.
   - **Credit Card Guardrails**: Unused credit card limits (`₹3,45,000`) are strictly excluded from liquid cash. Previous-cycle statement dues (`₹5,000`) linked to an obligation are counted once; new unbilled credit card purchases immediately increment `uncoveredCreditCommitmentsPaise` and reduce `Safe-to-Spend`. Subsequent credit card bill repayments are classified as `credit_card_repayment` (`liability_settlement`) so card spend is never counted twice in monthly consumption charts.
   - **ATM Cash Wallet**: When cash tracking is enabled, ATM withdrawals transfer value from the bank account into the virtual `Cash Wallet` without inflating consumption expenses until cash is actually spent.

3. **Grounded Server-Only Gemini Integration (`src/app/api/insights/route.ts`)**:
   - Uses the official `@google/genai` SDK (`v3.12.0`) with `ai.interactions.create({ model: "gemini-helium", store: false, ... })` and structured JSON Schema output enforced via Zod (`z.toJSONSchema`).
   - **Zero Hallucinated Math**: Gemini never computes balances or invents transactions. Deterministic TypeScript functions compute all figures first; Gemini receives only formatted aggregates (with masked/omitted account identifiers) to explain financial posture and answer user questions.
   - **Graceful Degradation**: When `GEMINI_API_KEY` is absent, `/api/insights` returns `mode: "missing_credentials"` with a clear configuration notice and a verified deterministic insight—never crashing or faking live AI responses.

4. **Google Cloud Run Deployment Readiness**:
   - `next.config.ts` enables `output: "standalone"`.
   - Multi-stage `Dockerfile` runs as a non-root `nextjs` user listening on `$PORT` (`8080` default).

---

## 3. Feature-Based Directory Structure

```text
public/
├── finguard-logo.png                  # Official F-Shield transparent square logo (#041335 & #00B44C)
├── finguard-shield-logo.png           # High-res 2048x2048 F-Shield asset
└── finguard-shield.svg                # Static brand shield SVG
src/
├── app/
│   ├── api/insights/route.ts          # Server-only Gemini Interactions API endpoint
│   ├── dashboard/                     # Interactive Financial Dashboard (/dashboard)
│   │   ├── loading.tsx
│   │   └── page.tsx
│   ├── fonts/                         # Local Geist & Geist Mono variable fonts
│   ├── globals.css                    # Brand tokens (#041335, #00B44C, #007A38) & reduced-motion
│   ├── icon.png                       # F-Shield browser favicon (128x128 RGBA)
│   ├── layout.tsx                     # Root application layout, fonts & SEO metadata
│   ├── loading.tsx                    # Branded F-Shield loading screen
│   ├── not-found.tsx                  # Branded route fallback
│   └── page.tsx                       # Public SaaS Landing Page (/)
├── components/
│   ├── brand/finguard-logo.tsx        # Original FinGuard AI shield + rupee emblem
│   ├── layout/
│   │   ├── app-shell.tsx              # Responsive desktop sidebar + mobile drawer + header
│   │   └── sidebar-nav.tsx            # Active Phase 1 modules + badged Phase 2 roadmap
│   └── ui/                            # Reusable accessible primitives (Button, Card, Dialog, Badge, Input)
├── features/
│   ├── accounts/components/           # Multi-bank, Cash Wallet, Credit Card & Loan summary cards
│   ├── ai-insights/                   # Gemini Insight card + Zod request/response schemas
│   ├── budget-salary/components/      # Salary allocation bar, Upcoming Bills, Salary & Budget modal
│   ├── dashboard/components/          # Hero KPIs, expandable Safe-to-Spend waterfall, alerts, charts
│   ├── finance/                       # Core deterministic engine, currency utils, 3-month dataset, Vitest tests
│   ├── landing/components/            # Phase 1.5 modular SaaS landing page (12 sections + live engine demos)
│   └── transactions/components/       # Filterable transaction feed, risk review, Add Transaction modal
└── store/
    └── use-finguard-store.ts          # Zustand store with localStorage persistence & Demo Reset
```

---

## 4. Phase 1 Implemented Deliverables vs. Future Phases

### Implemented in Phase 1 & Phase 1.5 (Current)
- **Public SaaS Landing Page (`/`) & Brand Identity**:
  - Official **F-Shield** brand identity (`/public/finguard-logo.png`, `#041335` Midnight Navy, `#00B44C` Emerald, `#007A38` Accessible Green) across Navbar, Dashboard Sidebar, Footer, Browser Favicon (`src/app/icon.png`), and Branded Loading Screen (`src/app/loading.tsx`), paired with local `Geist` and `Geist Mono` variable fonts.
  - 12 modular sections: Sticky Blur Navbar, Progressive Safe-to-Spend Hero Showcase, 5-Slider Interactive Financial Simulator (with anti-double-counting EMI separation), 5-Tab Live Product Showcase reusing real dashboard components, Asymmetric 8-Capability Bento Grid, Server-Connected Gemini AI Advisor Demo, Midnight-Navy Interactive Fraud Review Scenario (`₹12,500` at `02:14 AM`), 3-Step How It Works, Honest Security & Privacy Pillars, Accessible 8-Question FAQ Accordion, Final CTA, and Footer.
- **Interactive Financial Dashboard (`/dashboard`)**:
  - Unified Financial Overview Dashboard with prominent Combined Balance (`₹1,50,000`), Safe-to-Spend (`₹20,000`), Protected Savings (`₹50,000`), Upcoming Obligations (`₹70,000`), and Daily Allowance (`₹1,538/day`).
- Expandable step-by-step Safe-to-Spend formula waterfall.
- Multi-bank account tracking (Primary Salary + 2 Savings + Cash Wallet), 2 linked Debit Cards, 2 Credit Cards, Consolidated Loan summary, and Total Debt (`₹3,47,000`) with masked identifiers and `Simulated` vs `Manual` badges.
- 3 months (Oct, Nov, Dec 2026) of internally consistent synthetic Indian financial transactions across UPI, UPI QR, Debit Card, Credit Card, NEFT, IMPS, BBPS, and NACH.
- Interactive **Add Transaction** modal (discretionary spend, bill settlement, self-transfer, ATM cash withdrawal, income/refund) with live pre-submit Safe-to-Spend impact preview.
- Interactive **Salary & Budget Editor** modal updating salary amount/date, protected savings, monthly savings goal, cash wallet toggle, and per-bill allocations.
- Explainable transaction risk flagging (e.g., 02:18 AM debit card spend, high-value impulse spend, unexpected international card charges) with user **Confirm Mine** / **Mark Suspicious** actions.
- Real server-only Gemini API (`gemini-helium`) insight & Q&A endpoint with graceful missing-key fallback.
- Local demo persistence (`localStorage`) + one-click **Reset Demo Data**.
- Automated Vitest suite covering all 5 mandatory acceptance scenarios and edge cases.

### Planned for Phase 2 & Phase 3
- **Multi-Turn Gemini Financial Agent & Tool Calling**: Dedicated `/advisor` workspace with function-calling tools (`simulatePurchase`, `findSubscriptionLeakage`, `compareMonthOverMonth`, `simulateSalaryDelay`).
- **Interactive Purchase Affordability Simulator**: Upfront vs. no-cost/standard EMI comparison, interest amortization, and post-purchase Safe-to-Spend trajectory.
- **Dedicated Fraud & Behavioral Anomaly Workbench**: Duplicate UPI detection, rapid micro-transaction bursts, payday overspending velocity curves, and merchant category learning rules.
- **Firebase Authentication & Cloud Firestore**: Multi-user authenticated persistence with per-user security rules and CSV bank statement import parser.
- **Indian Localization & Voice Accessibility**: Full UI and Gemini voice/TTS support (`gemini-transcribe-1` & `gemini-3.8-flash-lite-tts`) in English, Hindi (`हिन्दी`), and Marathi (`मराठी`), plus RBI Account Aggregator (AA) consent flow simulation.
