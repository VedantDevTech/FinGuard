# FinGuard AI — Architecture & System Design (`Design.md`)

**Tagline:** *Know what you can truly afford.*  
**Track:** Google Gemini 4 Sprints — Finance Track

---

## 1. Executive Summary & Core Innovation

Indian salaried users, students, freelancers, and business owners routinely hold a primary salary account alongside secondary emergency/goal savings accounts, multiple UPI handles, debit cards, credit cards, and standing NACH/BBPS mandates. Visible bank balances create an **illusion of liquidity**—leading users to spend money that is silently spoken for by rent, EMIs, utility bills, previous-cycle credit card dues, or protected savings, while fragmented SMS, email, and UPI alerts make duplicate counting and social-engineering scams hard to spot.

**FinGuard AI** solves this through:
1. **Deterministic Integer-Paise Virtual Reservation & Safe-to-Spend Engine**
2. **Multi-Source Financial Inbox & Cross-Channel Corroboration (`/inbox`)** — unifying pasted bank SMS, transaction emails, UPI notifications, QR codes, receipts, and CSV/XLSX/PDF statements into **one canonical transaction** with supporting evidence (`₹450` Swiggy across PhonePe + HDFC SMS + Email deducts `₹450` once).
3. **FinGuard Shield (`/security`)** — combining real server-side **Google Gemini (`gemini-helium`) scam & screenshot analysis**, **Fake Money-Received / Refund-Pressure Verification**, **local UPI QR code decoding (`jsQR`)**, **adaptive behavioral risk indicators**, and an **Emergency Cybercrime Assistance Centre (`1930`)**.
4. **Firebase Google Authentication & Strict Owner-Only Cloud Firestore Persistence (`finguard-c7d39`)**.

$$\text{Safe-to-Spend} = \text{Eligible Liquid Balances} - \text{Protected Savings} - \text{Remaining Unpaid Obligations} - \text{Remaining Monthly Savings Goal} - \text{Uncovered Credit Commitments}$$

> **Strict Honesty & Boundary Disclosures:** FinGuard AI **never claims that an account is 100% safe, never claims to physically lock bank balances or block payments in external banking/UPI apps, never marks manually uploaded/pasted items as `bank_confirmed`, and never claims live banking, background Android SMS, or Gmail API connectivity**.

---

## 2. Cross-Project Cloud, Multi-Source Inbox & Shield Architecture

- **Firebase Authentication & Cloud Firestore Project:** `finguard-c7d39` (`finguard-c7d39.firebaseapp.com`)
- **Google Cloud Run & Gemini API Host Project:** `geminisprints26pnq-4906` (`asia-south1`, `gemini-helium`, live service `https://finguard-ai-7697654769.asia-south1.run.app`)

```mermaid
flowchart LR
    subgraph Client["Next.js 15 App Router Client (React 19)"]
        Landing["Public SaaS Landing (/)"]
        AuthUI["Email/Password & Google Auth (/login, /signup, /verify-email, /forgot-password)"]
        PersonalDash["Personal Dashboard (/dashboard) & 7-Step Onboarding (/onboarding)"]
        InboxUI["Multi-Source Financial Inbox (/inbox)"]
        ShieldUI["FinGuard Shield & Local jsQR Guard (/security)"]
        TxnsUI["Transactions, 6-Step Import & Analytics (/transactions)"]
        SettingsUI["Profile, Preferences & Source Connections (/settings)"]
        DemoUI["Isolated Jury Suite (/demo, /demo/inbox, /demo/security, /demo/transactions)"]
    end

    subgraph FirebaseProj["Firebase Project (finguard-c7d39)"]
        FBAuth["Firebase Auth (Email/Password + Google OAuth + Email Verification)"]
        Firestore["Cloud Firestore (users/{uid}/...) + Verified-Email Owner-Only Rules"]
    end

    subgraph CloudRunProj["Cloud Run & AI Project (geminisprints26pnq-4906)"]
        TokenGuard["Server Token Guard (Pinned aud/iss = finguard-c7d39)"]
        ScanAPI["POST /api/security/scan-message (Rate-Limited + OTP-Excluded)"]
        ExtractAPI["POST /api/transactions/extract (ExcelJS + unpdf + Gemini Vision)"]
        CatAPI["POST /api/transactions/categorize (PII-Redacted Gemini JSON)"]
        InsightsAPI["POST /api/insights"]
        Gemini["Google GenAI SDK (gemini-helium)"]
    end

    AuthUI --> FBAuth
    PersonalDash --> Firestore
    InboxUI --> Firestore
    ShieldUI --> Firestore
    TxnsUI --> Firestore
    SettingsUI --> Firestore
    ShieldUI -->|"Sanitized Message/Image + Rate Limit"| ScanAPI
    TxnsUI -->|"Explicit Consent + Bearer Token"| ExtractAPI
    TxnsUI -->|"Redacted Merchants + Consent"| CatAPI
    PersonalDash -->|"Bearer Token + Aggregates"| InsightsAPI
    ScanAPI --> TokenGuard
    ExtractAPI --> TokenGuard
    CatAPI --> TokenGuard
    InsightsAPI --> TokenGuard
    ScanAPI --> Gemini
    ExtractAPI --> Gemini
    CatAPI --> Gemini
    InsightsAPI --> Gemini
```

### Key Phase 3 & Phase 3.5 Architectural Decisions

1. **Multi-Source Financial Inbox & 7-State Corroboration (`src/features/inbox/engine/message-parser.ts`, `multi-source-reconciler.ts`)**:
   - Classifies Indian financial messages across HDFC, SBI, ICICI, Axis, Bank of Baroda, Kotak Mahindra, PNB, and generic formats into **22 classifications** and **10 credit/income subtypes** (`salary`, `freelance_income`, `business_income`, `personal_transfer`, `refund`, `loan_disbursement`, `interest`, `cashback`, `internal_account_transfer`, `unknown_credit`).
   - Raw SMS/email bodies are **never permanently stored**—only sanitized metadata summaries and extracted financial fields are persisted. Unrelated personal messages and promotional loan/card spam are discarded (`discarded_non_financial`) without creating ledger entries.
   - **Cross-Source Reconciliation**: Matches UPI reference/RRN/UTR or cross-channel proximity (`amountPaise`, `direction`, `account`, `normalizedMerchant`, and explicit IST timestamp proximity across distinct source channels) into a single canonical transaction with linked `TransactionSupportingEvidence` records, while keeping legitimate same-day repeat purchases (e.g., two `₹20` tea payments) separate. Users can inspect all supporting sources and split/unmerge evidence at any time.
   - **7 Verification States**: `detected`, `pending_verification`, `corroborated`, `user_confirmed`, `bank_confirmed` (*strictly reserved for future authenticated bank APIs—never assigned to manual pastes or uploads*), `conflicting_evidence`, and `reversed`.
   - **Unverified Credit & Salary Guard**: Incoming credit and salary messages default to `pending_verification` and **never inflate balances or Safe-to-Spend automatically**. Once confirmed by the user, salary credits update the primary balance, salary cycle, and daily allowance **exactly once** (idempotent). Confirmed refunds reconcile against matching original expenses (`verificationStatus: "reversed"`) and offset monthly consumption spend.

2. **FinGuard Shield — Scam Scanner, Fake Credit Verifier, Local QR Guard & Adaptive Risk (`/security`, `/api/security/scan-message`)**:
   - **Gemini Scam Scanner**: Combines deterministic Indian phishing rules with `gemini-helium` structured JSON output validated by Zod across **17 Indian scam archetypes** (fake KYC, tonight electricity disconnect, Digital Arrest CBI/Police coercion, UPI collect PIN traps, fake tax/customs notices, `.apk` malware, lottery/job/loan scams). Enforces sliding-window rate limiting (`15 req/min`), **strictly blocks OTP/PIN/CVV/password messages from external AI processing (`mode: "otp_excluded"`)**, never visits external links, and returns a transparent `HTTP 503 missing_credentials` notice if `GEMINI_API_KEY` is absent.
   - **Fake Money-Received Verifier**: Cross-checks claimed incoming payment texts against verified ledger credits (`corroborated` / `user_confirmed` / `bank_confirmed`), flags urgent refund-pressure language, never alters balances, and displays `"Payment not verified. Check your official bank application before returning any money."` when unmatched.
   - **Local UPI QR Guard (`jsQR`)**: Decodes uploaded QR images 100% locally in browser canvas memory, parses `upi://pay` (`pa`, `pn`, `am`, `cu`, `tn`), checks Safe-to-Spend affordability, unknown payee thresholds, and *"scan QR to receive money"* traps without ever opening `upi://` URLs or initiating payments.
   - **Adaptive Behavioral Risk & Editable Thresholds**: Evaluates night-window (`23:00–06:00`, `₹2,000` — strictly skipped when `hasExplicitTime === false`), large payments (`₹20,000`), first-time beneficiaries (`₹5,000`), rapid bursts (`5 in 2 mins`), and `₹4,900` split-payment structuring patterns, presenting heuristic risk factors transparently alongside India's **`1930`** Cybercrime Helpline and `https://cybercrime.gov.in/`.

3. **Multi-Format Statement Ingestion & Merchant Memory (`/transactions`)**:
   - Deterministic CSV (`PapaParse`) and `.xlsx` (`ExcelJS`) parsing, local readable PDF extraction (`unpdf`), consent-gated `gemini-helium` receipt vision, 6-step reconciliation wizard (`historical_already_reflected` vs. `adjust_current_balance`), and owner-isolated Firestore `merchantRules`.

4. **Dual-Provider Authentication, Mandatory Email Verification & Account Linking (`src/features/auth/`)**:
   - Supports genuine **Firebase Email/Password** (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`, `updateProfile`, `sendEmailVerification`, `sendPasswordResetEmail`, `setPersistence` with `browserLocalPersistence` vs. `browserSessionPersistence` for *Remember me*) alongside **Google OAuth** (`GoogleAuthProvider` + `signInWithPopup`)—never storing passwords in Firestore or `localStorage`.
   - Enforces verified email (`email_verified == true`) across client protected routes (gating unverified email accounts at `/verify-email` with 60s resend cooldown and `reload()` + `getIdToken(true)` token refresh), server `requireVerifiedAuthUser` API guards, and `firestore.rules`.
   - Protects existing UIDs from duplicate profiles by supporting cross-provider `linkWithCredential` **only after** the user authenticates with their existing provider, and uses non-enumerating generic confirmation messages on `/forgot-password`.

5. **Automatic Financial Integrations, Salary-Cycle Rollover & Cloud Run Production Hardening (`src/features/connections/`, `mobile-android/`)**:
   - **Financial Connections Center (`/connections`, `/demo/connections`)**: Manages Setu Account Aggregator v2 (`Sandbox` API / synthetic ReBIT fixtures), optional read-only Gmail sync (`gmail.readonly` OAuth + AES-256-GCM server token vault + incremental `users.history.list`), isolated Kotlin Android Companion (`mobile-android/`), and Direct Bank Partner interfaces (`Coming Soon`).
   - **Salary-Cycle Reservation Engine**: Prevents duplicate same-cycle salary addition, carries forward only unpaid arrears into new salary cycles while reserving new cycle recurring obligations and savings targets once, and detects delayed paydays.
   - **Cloud Run Production Hardening**: Public-only `NEXT_PUBLIC_FIREBASE_*` Docker build `ARG`s + `/api/config/firebase-public` runtime fallback, `/api/health` readiness check, Secret Manager `GEMINI_API_KEY` binding on least-privilege `finguard-run-sa`, and sliding-window rate limits + upstream timeouts across all AI routes.

---

## 3. Feature-Based Directory Structure

```text
firestore.rules                            # Strict verified-email owner-only rules (users/{uid} + 18 subcollections)
cloudbuild.yaml                            # Cloud Build config (public Firebase build args only; zero private secrets)
mobile-android/                            # Isolated native Kotlin + Jetpack Compose companion app
docs/
├── FINANCIAL_INTEGRATIONS.md              # Gmail OAuth, Setu AA v2, Android companion & Direct Bank guide
└── IMPLEMENTATION_REPORT.md               # Complete milestone, test, audit & Cloud Run verification log
public/
├── finguard-logo.png                      # Official F-Shield transparent square logo
├── firebase-messaging-sw.js               # Privacy-safe FCM Web Push Service Worker (zero keys in file)
└── samples/                               # 7 clearly labeled fictional sample CSV/PDF/PNG/QR files
src/
├── app/
│   ├── api/
│   │   ├── auth/session/route.ts          # Server Firebase ID token verification endpoint
│   │   ├── config/firebase-public/route.ts# Runtime Zod-validated public Firebase + VAPID config endpoint
│   │   ├── connections/                   # Gmail OAuth v1, Setu AA v2 Sandbox & Android companion routes
│   │   ├── health/route.ts                # Secret-free Cloud Run health & capability probe
│   │   ├── insights/route.ts              # Server-only Gemini financial insight route
│   │   ├── notifications/                 # FCM HTTP v1 token registration (/token) & push dispatch (/send)
│   │   ├── security/scan-message/route.ts # Rate-limited, OTP-safe Gemini scam & screenshot scanner
│   │   └── transactions/
│   │       ├── categorize/route.ts        # Consent-gated PII-redacted Gemini categorizer
│   │       └── extract/route.ts           # Server XLSX, local PDF (unpdf) & Gemini Vision extractor
│   ├── dashboard/page.tsx                 # Protected Personal Financial Overview
│   ├── inbox/page.tsx                     # Protected Multi-Source Financial Inbox (/inbox)
│   ├── security/page.tsx                  # Protected FinGuard Shield Security Centre (/security)
│   ├── transactions/page.tsx              # Protected Transactions, Import & Analytics (/transactions)
│   ├── settings/page.tsx                  # Profile, Accounts, Cards, Bills, Goals & Source Connections
│   ├── demo/                              # Isolated Evaluation Suite (/demo, /demo/inbox, /demo/security, /demo/transactions)
│   ├── forgot-password/page.tsx           # Non-enumerating Firebase password reset (/forgot-password)
│   ├── login/page.tsx                     # Email/Password + Google Sign-In with Remember Me (/login)
│   ├── onboarding/page.tsx                # 7-step personalized financial setup (/onboarding)
│   ├── signup/page.tsx                    # Email registration with password strength meter (/signup)
│   ├── verify-email/page.tsx              # Mandatory email verification & cooldown resend (/verify-email)
│   └── page.tsx                           # Production SaaS Landing Page (/)
├── features/
│   ├── auth/                              # AuthProvider, cross-provider linking, password strength & auth split UI
│   ├── connections/                       # Connections Center, Gmail OAuth v1, Setu AA v2 & Direct Bank types
│   ├── finance/                           # Integer-paise Safe-to-Spend engine & ledger mutations
│   ├── inbox/                             # SMS/email/UPI parser, multi-source reconciler, source adapters, 8 Jury scenarios & 15 Phase 3.5 tests
│   ├── notifications/                     # FCM HTTP v1 server dispatcher, 9-category privacy engine, Bell Center & Device Manager
│   ├── security/                          # FinGuard Shield UI, Sleep Guard, scam/fake-credit/jsQR engines & adaptive risk engine
│   ├── transactions/                      # 6-step statement/receipt wizard, merchant memory, recurring & behavioral analytics
│   ├── persistence/                       # Firestore CRUD/batch service across 20 user-isolated collections
│   └── settings/                          # Profile, FCM devices/preferences & Data Source Connection Centre
└── lib/firebase/                          # HMR-safe Firebase client & cross-project Admin token verifier
```

---

## 4. Future Roadmap & External Integration Dependencies

The capabilities below are **intentionally NOT claimed as active** in the current web platform because they require formal external regulatory licensing, banking partnerships, or native mobile OS approvals:

| Planned Capability | Current Status | External Integration & Approval Dependencies |
| :--- | :--- | :--- |
| **1. Production Account Aggregator (AA) Integration** | Planned Adapter (`planned_future`) | Requires onboarding as an RBI-regulated Financial Information User (FIU) via a licensed NBFC-AA (e.g., Finvu, OneMoney, Setu), ReBIT Sahamati technical certification, and signed DEPA electronic consent artifacts. |
| **2. Automatic Android SMS Ingestion** | Planned Adapter (`planned_future`) | Web browsers cannot read device SMS messages. Requires a dedicated native Android application passing Google Play's strict `READ_SMS` / `RECEIVE_SMS` sensitive-permission policy audit and explicit on-device runtime user consent. |
| **3. Gmail Financial Message Synchronization** | Planned Adapter (`planned_future`) | Requires separate OAuth 2.0 `gmail.readonly` restricted-scope approval from Google Trust & Safety, an independent CASA Tier-2 security assessment, and granular opt-in decoupled from standard Google Sign-In. |
| **4. Bank-Integrated Adaptive Authentication** | Roadmap | Requires direct issuer bank / NPCI risk-webhook partnerships so high-risk anomaly signals can trigger step-up challenge flows prior to settlement. |
| **5. Automated Bank-Enforced Sleep Guard** | Roadmap *(Advisory night monitoring active)* | Currently FinGuard flags nocturnal (`23:00–06:00`) high-value transactions for review; enforcing pre-settlement nocturnal cooling-off locks requires licensed PSP / issuer bank API controls. |
| **6. Biometric Transaction Confirmation** | Roadmap | Requires FIDO2 / WebAuthn device passkey binding integrated into a licensed UPI PSP or bank payment-initiation flow. |
| **7. Bank-Authorized Suspicious Payment Rejection** | Roadmap | FinGuard is an analytical guardian and cannot intercept or block external UPI/bank apps; real-time payment rejection requires issuer-side authorization hooks. |
| **8. Emergency Bank-Level Payment Restrictions** | Roadmap *(1930 & incident export active)* | Direct account/card freeze switches require official bank API partnerships; FinGuard currently generates downloadable incident summaries and directs users immediately to **`1930`** and `https://cybercrime.gov.in/`. |

### Planned Application Modules for Phase 4
- **Interactive Purchase Affordability Simulator (`/simulator`)**: Upfront vs. EMI schedules, interest cost, and multi-month Safe-to-Spend impact.
- **Multi-Turn Gemini Financial Advisor (`/advisor`)**: Grounded conversational agent invoking deterministic financial tools.
- **Multilingual UI & Voice Assistance**: Full Hindi (`हिन्दी`) and Marathi (`मराठी`) UI localization and Gemini speech/TTS workflows.
