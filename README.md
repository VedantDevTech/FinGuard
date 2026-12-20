# FinGuard AI

> **Know what you can truly afford.**  
> Proactive financial intelligence, multi-source financial inbox reconciliation, FinGuard Shield scam & QR protection, and deterministic **Safe-to-Spend** guardian for Indian users — built for **Google Gemini 4 Sprints** (Finance Track).

## Live Deployment (Google Cloud Run — `asia-south1`)

- **Live Production Application:** https://finguard-ai-7697654769.asia-south1.run.app
- **Direct Jury Evaluation Workspace (Synthetic Demo):** https://finguard-ai-7697654769.asia-south1.run.app/demo
- **Jury Financial Inbox & 8 Scenarios:** https://finguard-ai-7697654769.asia-south1.run.app/demo/inbox
- **Jury Connections Center (Setu AA Sandbox):** https://finguard-ai-7697654769.asia-south1.run.app/demo/connections
- **Jury FinGuard Shield (Live `gemini-helium` & QR Guard):** https://finguard-ai-7697654769.asia-south1.run.app/demo/security
- **Service Health Check:** https://finguard-ai-7697654769.asia-south1.run.app/api/health

---

## Overview

Visible bank balances can be misleading when rent, EMIs, utilities, credit card statement dues, and emergency savings share the same liquid accounts—and fragmented SMS, email, and UPI alerts make duplicate deductions and payment scams difficult to catch. **FinGuard AI**:
- Consolidates multi-bank balances and computes deterministic integer-paise **Safe-to-Spend** and daily allowances.
- Reconciles pasted Indian bank SMS, transaction emails, UPI alerts, receipts, QR codes, and CSV/XLSX/PDF statements in the **Multi-Source Financial Inbox (`/inbox`)** so a single payment arriving from 3 channels is counted **once**, while unverified salary/credit texts never inflate balances prematurely.
- Protects users via **FinGuard Shield (`/security`)** with live server-side **Google Gemini (`gemini-helium`) scam & screenshot detection**, **Fake Money-Received verification**, **local browser UPI QR decoding (`jsQR`)**, configurable **Sleep Guard** behavioral risk thresholds, **Firebase Cloud Messaging (FCM HTTP v1)** privacy-safe Web Push notifications, and direct **`1930`** National Cybercrime Helpline emergency guidance.
- Secures personal data with **Firebase Google Authentication** and owner-isolated **Cloud Firestore** (`finguard-c7d39`).

> **Important Disclosure:** FinGuard AI never requests bank passwords, PDF passwords, UPI PINs, OTPs, CVVs, or full card/account numbers, never claims an account is 100% safe, never claims to physically block external UPI/banking apps, and never claims unauthorized background SMS, Gmail, or live bank API access. Messages containing OTPs are automatically excluded from external AI processing, and raw SMS/email texts are never permanently stored.

---

## Application Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Public SaaS landing page (`Sign In → /login`, `Get Started → /signup`, `Open Dashboard` when signed in) |
| `/login` | Split-screen Email/Password + Google Sign-In with `Remember me` & show/hide password |
| `/signup` | Registration with live password strength meter, confirm password, Terms & Google Sign-In |
| `/verify-email` | Mandatory email verification gate with 60s resend cooldown & `reload()` + ID token refresh |
| `/forgot-password` | Non-enumerating Firebase password reset flow |
| `/onboarding` | 7-step personalized financial setup with `Save & Continue Later` & auto-resume |
| `/dashboard` | Protected personal financial overview backed by Cloud Firestore (`users/{uid}/...`) |
| `/inbox` | Protected Multi-Source Financial Inbox (SMS, email, UPI alert, QR & receipt reconciliation + salary confirmation) |
| `/connections` | Protected Financial Connections Center (Setu AA v2 Sandbox, Gmail OAuth v1 sync, Companion & Direct Bank catalog) |
| `/security` | Protected FinGuard Shield (Gemini scam scanner, Sleep Guard, fake-credit verifier, local UPI QR guard & `1930` help) |
| `/transactions` | Protected transaction management, 6-step statement/receipt import, merchant memory & expense analytics |
| `/settings` | Protected profile, salary, accounts, cards, bills, savings goals, **Financial Connections** & logout |
| `/demo` | Isolated synthetic Indian evaluation overview (unadvertised on public landing page) |
| `/demo/inbox` | Isolated evaluation Multi-Source Financial Inbox with **8 one-click fictional Jury Scenarios** |
| `/demo/connections` | Isolated evaluation Financial Connections Center & Setu AA v2 Sandbox lifecycle |
| `/demo/security` | Isolated evaluation FinGuard Shield scam scanner, Sleep Guard, fake-credit verifier & sample UPI QR guard |
| `/demo/transactions` | Isolated evaluation transactions, 6-step import wizard & downloadable sample files |

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, `output: "standalone"` for Google Cloud Run)
- **Language:** TypeScript (strict mode + integer paise arithmetic, `₹1 = 100 paise`)
- **Authentication, Push & Database:** Firebase Authentication (Email/Password + Google OAuth, mandatory email verification & cross-provider `linkWithCredential`), **Firebase Cloud Messaging HTTP v1** (`NEXT_PUBLIC_FIREBASE_VAPID_KEY`, `/firebase-messaging-sw.js`, privacy-safe lock-screen scrubbing) & Cloud Firestore (`finguard-c7d39`) + `firebase-admin` cross-project server token verification
- **Multi-Source Ingestion & Security:** Deterministic Indian SMS/Email/UPI parser, `jsQR` (local UPI QR decoding), `PapaParse` (CSV), `ExcelJS` (`.xlsx`), `unpdf` (local readable PDF extraction), and `@google/genai` `gemini-helium` structured scam/categorization/vision endpoints
- **UI & Visualizations:** React 19, Tailwind CSS v4, Radix UI / shadcn primitives, Lucide Icons, Framer Motion, Recharts
- **Validation & Testing:** Zod v4, Vitest (**83 automated tests across 11 suites**, including all Phase 1–4B financial, auth, salary-cycle, FCM privacy/deduplication, and 5-source integration acceptance suites)

---

## Fictional Sample Files & Jury Scenarios (`public/samples/` & `/demo/inbox`)

- **8 One-Click Jury Scenarios (`/demo/inbox`)**: Salary cycle confirmation (`₹1,00,000`), 3-source `₹450` Swiggy corroboration, `02:34 AM` `₹35,000` new-beneficiary alert, fake SBI KYC phishing scan, fake `₹15,000` credit refund-pressure check, `₹20` daily tea Merchant Memory, `₹4,900 × 3` rapid split-payment velocity alert, and `₹28,500` QR Safe-to-Spend guard.
- **7 Fictional Sample Files (`public/samples/`)**: `hdfc-bank-statement-sample.csv`, `sbi-bank-statement-sample.csv`, `icici-bank-statement-sample.csv`, `credit-card-statement-sample.csv`, `synthetic-bank-statement-sample.pdf`, `sample-upi-receipt.png`, and `sample-high-value-upi-qr.png`.

---

## Future Roadmap & External Approval Dependencies

The following roadmap capabilities are **planned** (never claimed as currently live) and depend on external regulatory, platform, or banking approvals:
1. **Production Account Aggregator (AA) Integration** — Requires RBI NBFC-AA FIU licensing/onboarding, ReBIT Sahamati certification, and user DEPA consent artifacts.
2. **Automatic Android SMS Ingestion** — Requires a native Android app with Google Play `READ_SMS` policy approval and runtime device permissions (unavailable in web browsers).
3. **Gmail Financial Message Synchronization** — Requires Google OAuth `gmail.readonly` restricted-scope verification, CASA Tier-2 security audit, and separate opt-in consent.
4. **Bank-Integrated Adaptive Authentication** — Requires issuer bank / NPCI risk-signal webhook partnerships.
5. **Bank-Enforced Sleep Guard** — Requires PSP/issuer nocturnal cooling-off enforcement hooks (currently advisory night-window alerting only).
6. **Biometric Transaction Confirmation** — Requires WebAuthn/FIDO2 passkey binding with a licensed payment service provider.
7. **Bank-Authorized Suspicious Payment Rejection** — Requires real-time issuer pre-settlement authorization APIs.
8. **Emergency Bank-Level Payment Restrictions** — Requires official bank freeze APIs (currently provides incident export + **`1930`** / `https://cybercrime.gov.in/` guidance).

---

## Local Setup & Verification

```bash
npm install
cp .env.example .env.local   # Populate Firebase & GEMINI_API_KEY values
npm run dev                  # Start at http://localhost:3000
npm test                     # Run all 83 Vitest automated tests
npm run typecheck            # Run strict TypeScript verification
npm run lint                 # Run ESLint (0 errors, 0 warnings)
npm run build                # Build standalone Google Cloud Run bundle
```

See [`Design.md`](./Design.md), [`docs/FINANCIAL_INTEGRATIONS.md`](./docs/FINANCIAL_INTEGRATIONS.md), and [`docs/IMPLEMENTATION_REPORT.md`](./docs/IMPLEMENTATION_REPORT.md) for the complete architecture, integration setup, Firestore schema, and Cloud Run deployment details.
