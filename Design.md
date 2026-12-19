# FinGuard AI — Architecture & System Design (`Design.md`)

**Tagline:** *Know what you can truly afford.*  
**Track:** Google Gemini 4 Sprints — Finance Track

---

## 1. Executive Summary & Core Innovation

Indian salaried users, students, freelancers, and business owners routinely hold a primary salary account alongside secondary emergency/goal savings accounts, multiple UPI handles, debit cards, credit cards, and standing NACH/BBPS mandates. Visible bank balances create an **illusion of liquidity**—leading users to spend money that is silently spoken for by rent, EMIs, utility bills, previous-cycle credit card dues, or protected savings.

**FinGuard AI** solves this through a **deterministic integer-paise Virtual Reservation & Safe-to-Spend Engine** paired with **Firebase Google Authentication**, **owner-isolated Cloud Firestore persistence**, and a **grounded server-side Gemini Financial Guardian**:

$$\text{Safe-to-Spend} = \text{Eligible Liquid Balances} - \text{Protected Savings} - \text{Remaining Unpaid Obligations} - \text{Remaining Monthly Savings Goal} - \text{Uncovered Credit Commitments}$$

FinGuard AI **never claims to physically block bank accounts, connect to live banking APIs, or move real money**; instead, it maintains a transparent virtual reservation ledger that prevents double counting across bank transfers, bill payments, loan EMIs, ATM cash withdrawals, and credit card cycles.

---

## 2. Cross-Project Cloud & Firebase Architecture

FinGuard AI uses a clean **cross-project cloud separation**:
- **Firebase Authentication & Cloud Firestore Project:** `finguard-c7d39` (`finguard-c7d39.firebaseapp.com`)
- **Google Cloud Run & Gemini API Host Project:** `geminisprints26pnq-4906`

```mermaid
flowchart LR
    subgraph Client["Next.js 15 App Router Client (React 19)"]
        Landing["Public SaaS Landing (/)"]
        AuthUI["Google OAuth (/login)"]
        Wizard["7-Step Onboarding (/onboarding)"]
        PersonalDash["Personal Dashboard (/dashboard)"]
        SettingsUI["Profile & Settings (/settings)"]
        DemoDash["Isolated Synthetic Demo (/demo)"]
        Engine["Deterministic Safe-to-Spend Engine (Integer Paise)"]
    end

    subgraph FirebaseProj["Firebase Project (finguard-c7d39)"]
        FBAuth["Firebase Google Auth (browserLocalPersistence)"]
        Firestore["Cloud Firestore (users/{uid}/...) + Owner-Only Rules"]
    end

    subgraph CloudRunProj["Cloud Run & AI Project (geminisprints26pnq-4906)"]
        TokenGuard["Server Token Guard (Pinned aud/iss = finguard-c7d39)"]
        SessionAPI["GET /api/auth/session"]
        InsightsAPI["POST /api/insights"]
        Gemini["Google GenAI SDK (gemini-helium, store: false)"]
    end

    AuthUI --> FBAuth
    Wizard --> Firestore
    PersonalDash --> Firestore
    SettingsUI --> Firestore
    PersonalDash --> Engine
    DemoDash --> Engine
    PersonalDash -->|"Bearer Firebase ID Token + Sanitized Aggregates"| InsightsAPI
    InsightsAPI --> TokenGuard
    SessionAPI --> TokenGuard
    InsightsAPI --> Gemini
```

### Key Architectural & Security Decisions

1. **Integer Paise Arithmetic (`src/features/finance/currency.ts`)**:
   - Every balance, obligation, credit limit, EMI, goal, and transaction is stored and computed in integer paise (`₹1 = 100 paise`) across both memory and Cloud Firestore.
   - Custom deterministic Indian numbering formatter (`formatINR`) formats lakhs and crores accurately (`₹1,50,000`, `-₹5,000`, `₹1.15L`).

2. **Cross-Project Server Token Verification (`src/lib/firebase/admin.ts` & `src/lib/firebase/server-auth-guard.ts`)**:
   - Never trusts client-provided user IDs in JSON bodies or query strings, and never assumes the Cloud Run default service account in `geminisprints26pnq-4906` automatically has IAM rights on `finguard-c7d39`.
   - `verifyFirebaseIdToken(idToken)` verifies tokens strictly against explicit `FIREBASE_PROJECT_ID=finguard-c7d39`—using full Firebase Admin revocation verification (`checkRevoked = true`) when cross-project credentials/ADC are configured, or RS256 Google SecureToken public X.509 certificate verification pinned strictly to `iss = https://securetoken.google.com/finguard-c7d39` and `aud = finguard-c7d39`.

3. **User-Specific Firestore Data Model & Security Rules (`firestore.rules`, `src/features/persistence/`)**:
   - Hierarchical owner-scoped schema:
     - `users/{uid}` — Root user profile & onboarding completion state
     - `users/{uid}/accounts/{id}` — Multi-bank accounts & cash wallet (`manual_ledger`, masked 4 digits only)
     - `users/{uid}/cards/{id}` — Linked debit cards & credit cards (masked 4 digits only)
     - `users/{uid}/loans/{id}` — Loans & EMI terms
     - `users/{uid}/transactions/{id}` — Recorded transactions in integer paise
     - `users/{uid}/recurringBills/{id}` — Monthly/recurring essential obligations
     - `users/{uid}/budgets/{id}` — `active` salary, virtual protected savings, & monthly goal document
     - `users/{uid}/goals/{id}` — Virtual savings goals (`emergency_fund`, `travel`, `education`, `vehicle`, `home_purchase`, `custom`)
     - `users/{uid}/alerts/{id}` — Persisted financial & anomaly alerts
     - `users/{uid}/preferences/{id}` — `main` preferences (`en`/`hi`/`mr`, occupation, notification toggles) + `onboarding_draft` auto-resume state
   - Client-side `assertOwnerUid(authenticatedUid, targetUid)` blocks cross-user path construction before any SDK call, backed by `firestore.rules` enforcing `request.auth.uid == userId`, integer-paise checks, and default-deny on all other paths.

4. **Anti-Double-Counting Ledger & Onboarding Compiler Invariants**:
   - **Salary vs. Current Balance**: During onboarding, `monthlySalaryRupees` records income cadence and never adds salary a second time on top of `currentBalanceRupees`.
   - **Loan EMIs & Credit Card Dues**: Step 5 loan EMIs check existing Step 4 monthly expenses before creating `ob-loan-*` obligations so EMIs are never subtracted twice. Credit card statement dues link via `linkedCreditCardId` so billed dues are reserved once while unused credit limits are strictly excluded from cash.
   - **Virtual Protected Savings**: Account-level protected balances and goal-level existing savings reconcile via `Math.max(accountProtectedSum, goalExistingSum)` so existing reserves are never subtracted twice.
   - **Zero Silent Demo Fallback**: `/dashboard` never falls back to synthetic data; users without accounts see a clear empty workspace CTA, while `/demo` remains isolated for jury evaluation.

5. **Grounded Server-Only Gemini Integration (`src/app/api/insights/route.ts`)**:
   - Uses `@google/genai` (`v3.12.0`) with `ai.interactions.create({ model: "gemini-helium", store: false, ... })` and Zod v4 `z.toJSONSchema`.
   - Enforces `requireVerifiedAuthUser(request)` (`HTTP 401`) whenever `scope === "personal"`.

---

## 3. Feature-Based Directory Structure

```text
firestore.rules                            # Owner-only Firestore security & integer-paise validation rules
public/
├── finguard-logo.png                      # Official F-Shield transparent square logo (#041335 & #00B44C)
├── finguard-shield-logo.png               # High-res 2048x2048 F-Shield asset
└── finguard-shield.svg                    # Static brand shield SVG
src/
├── app/
│   ├── api/
│   │   ├── auth/session/route.ts          # Protected server token verification endpoint
│   │   └── insights/route.ts              # Server-only Gemini Interactions API endpoint (auth-guarded for personal)
│   ├── dashboard/page.tsx                 # Protected Firestore-backed Personal Financial Dashboard
│   ├── demo/page.tsx                      # Isolated synthetic evaluation workspace (/demo)
│   ├── login/page.tsx                     # Premium Google Authentication page (/login)
│   ├── onboarding/page.tsx                # 7-step personalized financial setup wizard (/onboarding)
│   ├── settings/page.tsx                  # Profile, accounts, cards, bills, goals, language & logout (/settings)
│   ├── fonts/                             # Local Geist & Geist Mono variable fonts
│   ├── globals.css                        # Brand tokens (#041335, #00B44C, #007A38, #F7F9FC)
│   ├── icon.png                           # F-Shield browser favicon
│   ├── layout.tsx                         # Root layout + AuthProvider
│   └── page.tsx                           # Production SaaS Landing Page (/)
├── components/
│   ├── brand/finguard-logo.tsx            # Unified FinGuard AI F-Shield + wordmark
│   ├── layout/                            # AppShell & SidebarNav (supports personal & demo workspaces)
│   └── ui/                                # Accessible UI primitives
├── features/
│   ├── accounts/components/               # Multi-bank, Cash Wallet, Credit Card & Loan summary cards
│   ├── ai-insights/                       # Gemini Insight card + Zod schemas + API route tests
│   ├── auth/auth-context.tsx              # Firebase GoogleAuthProvider, persistence, onboarding status & logout
│   ├── budget-salary/components/          # Salary allocation bar, Upcoming Bills, Salary & Budget modal
│   ├── dashboard/components/              # PersonalizedDashboardView, Demo DashboardView, SavingsGoalsCard, KPIs
│   ├── finance/                           # Deterministic Safe-to-Spend engine, currency utils, synthetic demo data
│   ├── landing/components/                # 11-section production SaaS landing page
│   ├── onboarding/                        # 7-step wizard, Step 1–7 components & default draft factory
│   ├── persistence/                       # Firestore CRUD/batch service, Zod schemas & Phase 2 Vitest suite
│   ├── settings/settings-view.tsx         # Full personal settings & CRUD management
│   └── transactions/components/           # Filterable transaction feed, risk review, Add Transaction modal
├── lib/firebase/
│   ├── client.ts                          # HMR-safe Firebase Auth & Firestore client SDK initializer
│   ├── admin.ts                           # Server-only cross-project Firebase Admin & RS256 token verifier
│   └── server-auth-guard.ts               # Bearer token request guard
└── store/
    └── use-finguard-store.ts              # Isolated Zustand store used exclusively by /demo
```

---

## 4. Phase Implementation Status & Next Roadmap

### Implemented Through Phase 2
- **Phase 1 & 1.5**: Deterministic integer-paise Safe-to-Spend engine, 3-month synthetic Indian dataset in `/demo`, grounded `gemini-helium` server insight integration, official F-Shield branding, and 11-section production SaaS landing page (`/`).
- **Phase 2A & 2B**: Real Firebase Google Authentication (`GoogleAuthProvider` + `signInWithPopup` + `browserLocalPersistence`), popup/error states, cross-project server ID token verification (`finguard-c7d39`), protected API routes, and two-column `/login` experience.
- **Phase 2C**: Interactive 7-step personalized financial onboarding (`/onboarding`) with progress bar, `Previous`, `Next`, `Save & Continue Later`, automatic resume, Indian Rupee formatting, and editable Step 7 Financial Summary.
- **Phase 2D**: Complete `users/{uid}` + 9-subcollection Cloud Firestore persistence layer with batched writes, duplicate protection, Zod validation, and strict owner-only `firestore.rules`.
- **Phase 2E & 2F**: Personalized `/dashboard` (zero synthetic fallback, helpful empty state, live recalculation) and `/settings` (profile, language `en`/`hi`/`mr`, income, accounts, credit cards, recurring bills, virtual savings goals, notifications, logout).

### Planned for Phase 3
- **Multi-Turn Gemini Financial Agent (`/advisor`)**: Dedicated conversational workspace with structured tool calling (`simulatePurchase`, `findSubscriptionLeakage`, `compareMonthOverMonth`, `simulateSalaryDelay`).
- **Interactive Purchase Affordability Simulator (`/simulator`)**: Upfront vs. EMI comparison, interest amortization, and post-purchase Safe-to-Spend timeline.
- **Dedicated Fraud & Anomaly Workbench & CSV Statement Import**: Behavioral anomaly scoring, merchant category rule learning, and bank statement CSV import.
- **Full Multilingual Copy & Voice Assistance**: Complete Hindi (`हिन्दी`) and Marathi (`मराठी`) UI translations and Gemini speech/TTS assistance.
