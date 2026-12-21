# FinGuard AI — Financial Integrations Architecture & Setup Guide (`FINANCIAL_INTEGRATIONS.md`)

This document details all implemented financial data integrations, authentication boundaries, encryption controls, exact setup procedures, live-versus-sandbox statuses, and external regulatory dependencies for **FinGuard AI**.

---

## 1. Multi-Source Integration Architecture

```mermaid
flowchart TB
    subgraph Sources["User-Authorized Financial Evidence Channels"]
        AA["Setu Account Aggregator v2 (Sandbox API / Synthetic Fixture)"]
        Gmail["Google Gmail API v1 (Separate gmail.readonly OAuth)"]
        Android["Kotlin Android Companion (Opt-in SMS + UPI Notifications)"]
        Manual["Statement Wizard (CSV/XLSX/PDF), Local jsQR & Manual Entry"]
        DirectBank["Regulated Direct Bank Connector Interface (Coming Soon)"]
    end

    subgraph SecurityBoundary["Server & Privacy Guardrails (Google Cloud Run)"]
        TokenGuard["Firebase ID Token Guard (email_verified == true, aud = finguard-c7d39)"]
        Vault["AES-256-GCM OAuth Token Vault + HMAC-SHA256 Signed OAuth State"]
        OtpStripper["Strict OTP / PIN / CVV / Personal-Chat Exclusion"]
    end

    subgraph Engine["Unified Transaction Intelligence & FinGuard Shield"]
        Parser["22-Class Indian Financial Message Parser"]
        Reconciler["Multi-Source Corroborator (UTR + Account + Merchant + Proximity)"]
        Shield["Sleep Guard, Adaptive Risk Engine & Gemini (gemini-helium) Scam Scanner"]
        Ledger["Canonical Integer-Paise Safe-to-Spend Ledger (Cloud Firestore)"]
    end

    AA --> TokenGuard
    Gmail --> TokenGuard
    Gmail --> Vault
    Android --> TokenGuard
    Manual --> Parser
    TokenGuard --> OtpStripper
    OtpStripper --> Parser
    Parser --> Reconciler
    Reconciler --> Shield
    Reconciler --> Ledger
    DirectBank -.->|"Future Regulated Partnership"| Reconciler
```

---

## 2. Live vs. Sandbox vs. Manual Status Matrix

| Integration Module | Route / Adapter | Current Status Badge | Actual Behavior & Honesty Disclosure |
| :--- | :--- | :--- | :--- |
| **Setu Account Aggregator (AA v2)** | `POST /api/connections/aa` (`setu-aa-adapter.ts`) | **`Sandbox`** | Executes real Setu FIU v2 Sandbox calls (`https://fiu-sandbox.setu.co/v2`) when `SETU_AA_CLIENT_ID` & `SETU_AA_CLIENT_SECRET` are set; otherwise runs clearly labeled **Synthetic ReBIT Sandbox Fixtures** (`HDFC-FIP`, `SBI-FIP`, `ICICI-FIP`, `AXIS-FIP`, `KOTAK-FIP`). Never claims live production `bank_confirmed` status in sandbox mode. |
| **Gmail Financial Sync** | `GET/POST /api/connections/gmail` & `/callback` | **`Live` (`configured: true` on Cloud Run)** | Separate optional OAuth 2.0 flow using narrow `gmail.readonly` scope, Secret Manager credentials (`:1`), AES-256-GCM token vault (`serverOAuthVault/gmail_{uid}` in server-only Firestore with encrypted memory fallback), incremental `users.history.list` sync, and OTP exclusion. |
| **Android Bank SMS & UPI Notifications** | `mobile-android/` + `POST /api/connections/companion-ingest` | **`Disconnected` / Companion Project + Manual Fallback** | Standalone native Kotlin + Jetpack Compose companion project (`FinancialSmsReceiver`, `UpiNotificationListenerService` for GPay/PhonePe/Paytm/BHIM, and zero-permission `ShareFallbackActivity`). Filters OTPs on-device before authenticated sync. |
| **Bank & Card Statement Import** | `/transactions` & `POST /api/transactions/extract` | **`Manual` (Active Now)** | Ephemeral in-memory parsing of CSV (`PapaParse`), Excel (`ExcelJS`), readable PDF (`unpdf`), and consent-gated `gemini-helium` Vision receipts. |
| **UPI QR & Screenshot Evidence** | `/inbox` & `/security` | **`Manual` (Active Now)** | 100% local `jsQR` UPI payload decoding (never initiates payments) + multi-source corroboration. |
| **Direct Bank Partner APIs** | `src/features/connections/direct-bank/bank-connector.ts` | **`Coming Soon`** | Typed `RegulatedDirectBankConnector` interface for HDFC, SBI, ICICI, Axis, and Kotak. Zero screen-scraping or credential collection. |

---

## 3. Required Credentials & Exact Configuration Procedures

### A. Separate Gmail Read-Only OAuth 2.0 Setup (Google Cloud Console)
Gmail synchronization is intentionally decoupled from Firebase Google Sign-In so standard login never requests inbox permissions.

1. Open **Google Cloud Console → APIs & Services → Library** and enable the **Gmail API**.
2. Open **APIs & Services → OAuth consent screen**:
   - Add scope `https://www.googleapis.com/auth/gmail.readonly`.
   - While in `Testing` mode, add your test Gmail address under **Test users** (production public rollout requires Google CASA Tier-2 restricted-scope verification).
3. Open **APIs & Services → Credentials → Create Credentials → OAuth client ID** (`Web application`):
   - Add **Authorized redirect URIs**:
     - Local development: `http://localhost:3000/api/connections/gmail/callback`
     - Google Cloud Run production: `https://finguard-ai-7697654769.asia-south1.run.app/api/connections/gmail/callback`
4. Populate server-only environment variables (never `NEXT_PUBLIC_*`):
   ```env
   GMAIL_OAUTH_CLIENT_ID=your_google_oauth_web_client_id
   GMAIL_OAUTH_CLIENT_SECRET=your_google_oauth_web_client_secret
   GMAIL_OAUTH_REDIRECT_URI=https://finguard-ai-7697654769.asia-south1.run.app/api/connections/gmail/callback
   OAUTH_TOKEN_ENCRYPTION_KEY=generate_a_32_byte_random_secret_for_aes_256_gcm
   ```

### B. Setu Account Aggregator FIU v2 Sandbox Setup
1. Register at **Setu Bridge (`https://bridge.setu.co`)** and create an **Account Aggregator FIU v2 Sandbox** product instance.
2. Configure server-only environment variables:
   ```env
   SETU_AA_CLIENT_ID=your_setu_sandbox_client_id
   SETU_AA_CLIENT_SECRET=your_setu_sandbox_client_secret
   SETU_AA_BASE_URL=https://fiu-sandbox.setu.co/v2
   SETU_AA_PRODUCT_INSTANCE_ID=your_setu_product_instance_id
   ```
3. When these variables are unset, `/connections` and `/demo/connections` automatically label Account Aggregator as **`Sandbox · Synthetic Sandbox Fixture`** for deterministic hackathon evaluation.

### C. Kotlin Android Companion App (`mobile-android/`)
1. Open `mobile-android/` in Android Studio (JDK 17, Android SDK 35).
2. Register `ai.finguard.companion` in Firebase Console (`finguard-c7d39`) and place `google-services.json` in `mobile-android/app/` (excluded via `.gitignore`).
3. Verify `FINGUARD_API_BASE_URL` in `mobile-android/app/build.gradle.kts` points to your deployed Cloud Run URL (`https://finguard-ai-7697654769.asia-south1.run.app`).

### D. Firebase Cloud Messaging (HTTP v1) Cross-Project Web Push Setup
FinGuard AI uses **Firebase Cloud Messaging HTTP v1** (`https://fcm.googleapis.com/v1/projects/finguard-c7d39/messages:send` via `firebase-admin/messaging`) with explicit browser consent, `/public/firebase-messaging-sw.js`, deterministic `dedupeKey` deduplication, and strict lock-screen privacy scrubbing (zero rupee balances, card/account digits, OTPs, or UPI handles on OS lock screens).

1. **Client VAPID Public Key** (`NEXT_PUBLIC_FIREBASE_VAPID_KEY`):
   - Configured in `.env.local`, `Dockerfile`, `cloudbuild.yaml`, and `/api/config/firebase-public`.
2. **Cross-Project Cloud Run Keyless IAM (`geminisprints26pnq-4906` → `finguard-c7d39`)**:
   - Because Cloud Run executes as `finguard-run-sa@geminisprints26pnq-4906.iam.gserviceaccount.com` while Firebase lives in `finguard-c7d39`, grant ONLY the narrow **Firebase Cloud Messaging API Admin** role (`roles/firebasemessaging.admin`) on project `finguard-c7d39` to `finguard-run-sa@geminisprints26pnq-4906.iam.gserviceaccount.com` in **Google Cloud Console → IAM & Admin → IAM** (project `finguard-c7d39`) — zero downloadable service account private keys required.
   - Until that cross-project IAM binding is granted, `POST /api/notifications/send` transparently reports `status: "cross_project_iam_required"` and never fabricates cloud delivery, while allowing verified local Service Worker (`/firebase-messaging-sw.js`) lock-screen previews.

---

## 4. Remaining External Regulatory & Platform Dependencies

1. **Production Account Aggregator (`bank_confirmed`)**: Requires RBI-regulated Financial Information User (FIU) licensing/TSP partnership, ReBIT Sahamati certification, and live FIP onboarding.
2. **Public Gmail OAuth Verification**: Requires Google Trust & Safety restricted-scope review and annual CASA Tier-2 assessment.
3. **Google Play Store Distribution for `RECEIVE_SMS`**: Requires Play Console sensitive-permission declaration; `ShareFallbackActivity` (`ACTION_SEND`) works with zero SMS permissions.
4. **Bank-Authorized Sleep Guard Intervention**: FinGuard's **Sleep Guard** currently provides active sleeping-hours monitoring and high-priority alerts. Pre-settlement payment blocking, biometric step-up challenges, and emergency bank-level account freeze switches require direct regulated issuer/NPCI APIs.

---

## 5. Automated Acceptance Verification Results

Verified by `npm test` (**84 / 84 passing tests across 11 Vitest suites**, including `src/features/connections/__tests__/phase4b-integrations-acceptance.test.ts` and `src/features/notifications/__tests__/fcm-notifications-and-privacy.test.ts`):
- ✅ **Scenario 1**: One `₹450` Swiggy purchase across **5 sources** (PhonePe notification, HDFC SMS, Gmail alert, Swiggy receipt, Setu AA feed) creates **1 canonical transaction** (`supportingEvidenceCount = 5`) and deducts `₹450` once (`₹20,000` → `₹19,550`), while refusing to merge same-amount/same-time payments to different merchants.
- ✅ **Scenario 2**: Two genuine `₹20` tea purchases (`RAMESH ENTERPRISES`) remain separate canonical transactions.
- ✅ **Scenario 3**: Fake/spoofed and unverified `₹1,00,000` salary emails never increase verified available balance or Safe-to-Spend.
- ✅ **Scenario 4**: Suspicious `₹35,000` payment at `02:00 AM` triggers an explainable **Sleep Guard** high-risk alert.
- ✅ **Scenario 5**: Transactions without SMS (`₹180` Namma Metro) reconcile cleanly across Gmail + Account Aggregator (`supportingEvidenceCount = 2`).
- ✅ **Scenario 6**: Credit card repayments settle card dues without duplicating monthly consumption expenses.
- ✅ **Scenario 7**: Disconnecting/revoking a source (`disconnected` / `REVOKED`) immediately stops future synchronization (`HTTP 409`).
- ✅ **Scenario 8**: Strict cross-user isolation enforced across client services, server Firebase ID token guards (`email_verified == true`), AES-256-GCM token encryption, and `firestore.rules`.
- ✅ **Scenario 9**: Production Gmail OAuth consent flow (`POST /api/connections/gmail` `action: "auth_url"`), public Cloud Run callback redirect resolution, and `serverOAuthVault` client-denial rules verified.
- ✅ **FCM Privacy & 9-Category Suite (`5/5` tests)**: Lock-screen scrubbing strips all `₹`/`INR` figures, 4+ digit numbers/OTPs, account endings, and UPI handles; all 9 financial/security triggers evaluate deterministically with zero duplicate notifications; owner-only `fcmDevices` and `notifications` rules verified in `firestore.rules`.
