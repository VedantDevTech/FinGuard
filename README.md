<a id="top"></a>

<p align="center">
  <img src="docs/assets/banners/finguard-logo.svg" width="96" height="96" alt="FinGuard AI shield logo" />
</p>

<p align="center">
  <a href="https://finguard.vedantai.me/"><img src="docs/assets/banners/finguard-hero.svg" width="100%" alt="FinGuard AI — Know what you can truly afford. FinGuard counts three alerts for one ₹450 payment as one expense." /></a>
</p>

<p align="center">
  <a href="https://finguard.vedantai.me/"><img src="https://img.shields.io/badge/Website-Live-00875A?style=for-the-badge&amp;labelColor=071B38" alt="Website live — Open FinGuard AI" /></a><br />
  <strong><a href="https://finguard.vedantai.me/">finguard.vedantai.me</a></strong>
</p>

<p align="center">
  <strong>Built by <a href="https://github.com/VedantDevTech">Vedant Chidrawar</a></strong><br />
  Google Gemini 4 Sprints · Pune Edition · Finance
</p>

<p align="center">
  <a href="#demo"><img src="docs/assets/buttons/demo-guide.svg" alt="Explore the demo walkthrough" width="340" /></a>
</p>

<p align="center">
  <a href="#budget"><img src="https://img.shields.io/badge/Safe_to_Spend-Budget_demo-2563EB?style=for-the-badge" alt="Safe-to-Spend demo" /></a>
  <a href="#scenarios"><img src="https://img.shields.io/badge/Financial_Inbox-8_scenarios-0D9488?style=for-the-badge" alt="Eight Inbox scenarios" /></a>
  <a href="#shield"><img src="https://img.shields.io/badge/FinGuard_Shield-Scam_checks-7C3AED?style=for-the-badge" alt="FinGuard Shield" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Gemini-4285F4?style=flat-square&amp;logo=googlegemini&amp;logoColor=white" alt="Gemini" />
  <img src="https://img.shields.io/badge/Azure_Container_Apps-0078D4?style=flat-square" alt="Azure Container Apps" />
  <img src="https://img.shields.io/badge/Cloud_Run-1967D2?style=flat-square&amp;logo=googlecloud&amp;logoColor=white" alt="Cloud Run" />
  <img src="https://img.shields.io/badge/Firebase-C54D07?style=flat-square&amp;logo=firebase&amp;logoColor=white" alt="Firebase" />
  <img src="https://img.shields.io/badge/Next.js_15-111827?style=flat-square&amp;logo=nextdotjs&amp;logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&amp;logo=typescript&amp;logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Kotlin-7951CF?style=flat-square&amp;logo=kotlin&amp;logoColor=white" alt="Kotlin" />
  <img src="https://img.shields.io/badge/Vitest-397543?style=flat-square&amp;logo=vitest&amp;logoColor=white" alt="Vitest" />
</p>

# FinGuard AI

**Can Aarav afford a ₹28,500 phone?**

Aarav has **₹1,50,000** across three accounts. After bills and savings, he has **₹20,000** left until payday. FinGuard shows why the phone would put him **₹8,500 over budget** and checks the payment request for signs of a scam.

<a id="demo"></a>

## 🎬 Demo walkthrough

> [!NOTE]
> [Open the live demo](https://finguard.vedantai.me/demo) to follow along with fictional data, or [run it locally](#setup).

| Explore | Route in the app | What to try |
|---|---|---|
| [Dashboard](#budget) | `/demo` | Expand the balance breakdown and check the daily allowance. |
| [Financial Inbox](#scenarios) | `/demo/inbox` | Select **Run Scenario** for the Swiggy order, then compare the two tea purchases. |
| [FinGuard Shield](#shield) | `/demo/security` | Review a refund request or scan the sample UPI QR code. |
| [Connections](#sources) | `/demo/connections` | Inspect the Setu sandbox and check the status of each source. |
| [Statement imports](public/samples/) | `/demo/transactions` | Import the [fictional HDFC statement](public/samples/hdfc-bank-statement-sample.csv). |

**Explore the project**  
[Problem](#problem) · [Solution](#budget) · [Features](#scenarios) · [Workflow](#workflow) · [Data sources](#sources) · [Architecture](#architecture) · [Tech stack](#stack)  
[Innovation](#innovation) · [Impact](#impact) · [Feasibility](#feasibility) · [Business model](#business) · [Roadmap](#roadmap) · [Setup](#setup)

<a id="problem"></a>

## 🧩 Problem statement

A bank balance includes money already committed to rent, monthly loan instalments (EMIs), credit card bills and savings. Even a careful user can lose track of what remains when one payment generates a bank SMS, a UPI alert and an email receipt.

A different problem arises when someone sends a payment screenshot and demands an immediate refund. **Did the money actually arrive?** A convincing message alone cannot answer that question.

<a id="budget"></a>

## 💡 Proposed solution

FinGuard combines a spending plan with a financial inbox and a scam checker. It matches payment records, calculates what remains until payday and shows the evidence behind a warning.

<img src="docs/assets/infographics/at-a-glance.svg" alt="Three accounts total ₹1,50,000. After ₹50,000 in existing savings, ₹70,000 in bills and ₹10,000 in new savings, ₹20,000 remains for 13 days." width="100%" />

<details>
<summary><strong>See the calculation behind ₹20,000</strong></summary>

| Calculation | Amount |
|---|---:|
| Balance across three bank accounts | ₹1,50,000 |
| Existing savings | −₹50,000 |
| Unpaid bills and essential expenses | −₹70,000 |
| This month’s savings goal | −₹10,000 |
| **Safe-to-Spend** | **₹20,000** |

</details>

With 13 days until payday, Aarav has about **₹1,538 per day**. The reserves only affect the budget. FinGuard cannot move or lock money in an external bank account.

<a id="scenarios"></a>

## 🧪 Core features and eight demo scenarios

Each row corresponds to a fictional example in the Financial Inbox.

| # | Feature | Example | What to check |
|---:|---|---|---|
| 01 | 💰 Salary cycle | ₹1,00,000 salary alert | Confirm the credit before starting the new cycle. Apply reserves once. |
| 02 | 🧾 Payment matching | ₹450 Swiggy order across three sources | Count one expense and retain the matching evidence. |
| 03 | 🌙 Sleep Guard | ₹35,000 to a new payee at 2:34 am | Explain why the time, amount and unfamiliar payee warrant review. |
| 04 | 🛡️ Scam scanner | A fake SBI message threatens account suspension | Identify the suspicious link and pressure to act. |
| 05 | 🔎 Credit verification | A stranger requests a ₹15,000 refund | Look for a matching deposit and exclude unverified income. |
| 06 | ☕ Merchant Memory | Two ₹20 tea purchases hours apart | Preserve both payments and let the user recognize a familiar merchant. |
| 07 | ⚡ Rapid payments | Three ₹4,900 transfers in quick succession | Flag the pattern and show the combined ₹14,700. |
| 08 | 📱 QR Guard | ₹28,500 UPI request | Compare the amount with ₹20,000 available and show the ₹8,500 gap. |

<a id="workflow"></a>

## 🔄 Workflow

<img src="docs/assets/infographics/solution-overview.svg" width="100%" alt="FinGuard checks the merchant, time and payment references to match three alerts. A single ₹450 debit avoids a ₹900 overcount." />

1. **Set up the salary cycle.** Add accounts, payday, outstanding bills, cards and a savings target.
2. **Bring in records.** Choose a connection, paste a message, scan a QR code or import a statement.
3. **Read the transaction.** Extract the amount, payment direction, merchant, timestamp and available reference numbers.
4. **Resolve matches.** Group evidence for the same payment. Keep separate purchases distinct and ask for confirmation when a credit is uncertain.
5. **Update the budget.** Deduct unpaid commitments and protected savings, then divide the remainder across the days until payday.
6. **Review risk.** Check the amount, timing, payee and payment frequency. For suspicious messages or screenshots, review Gemini’s explanation before deciding what to do.

<a id="shield"></a>

### 🛡️ FinGuard Shield in action

> “I sent you ₹15,000 by mistake. Please send it back now.”

Gemini can explain why an urgent refund request deserves caution. FinGuard separately looks for a matching deposit in the available records. If it finds none, **the claim adds ₹0 to the budget**. An incomplete statement can also explain a missing record, so the user should check the bank app before acting.

<a id="sources"></a>

## 🔌 Financial data sources

| Source | How FinGuard receives data | Availability |
|---|---|---|
| Account Aggregator | Setu AA v2 adapter for HDFC, SBI, ICICI, Axis and Kotak | Sandbox with credentials or synthetic fixtures |
| Direct bank APIs | Connector interface for authorized banking partners | Production access pending |
| Bank SMS and UPI | Android companion for permitted SMS and Google Pay, PhonePe, Paytm and BHIM notifications | Device permissions and setup required. Manual paste also works. |
| Email | Gmail API with separate read-only OAuth consent | Requires configuration and opt-in |
| E-commerce | Purchase receipts, order emails and payment screenshots | User-supplied evidence |
| QR codes | Local decoding with jsQR | Manual scan or upload |
| Bank and card records | Readable PDF, Excel, typed transactions and manual CSV upload | File import or manual entry |

See the [integration guide](docs/FINANCIAL_INTEGRATIONS.md) for configuration, consent and connection limits.

<a id="architecture"></a>

## 🏗️ Architecture

```mermaid
flowchart TD
    A["Bank records and payment alerts"] --> D["Financial Inbox"]
    B["Statements and receipts"] --> D
    C["UPI QR code"] --> Q["Local QR decoder"]
    D --> E["Parse and match records"]
    E --> F["Confirmed transactions"]
    E --> G["Credits awaiting review"]
    G -->|User confirms| F
    F --> H["Safe-to-Spend engine"]
    F --> I["Timing and frequency checks"]
    Q --> J["QR affordability check"]
    H --> J
    K["Eligible messages and screenshots"] --> L["Server-side Gemini API"]
    L --> M["FinGuard Shield"]
    I --> M
    J --> M
    H --> N["Dashboard"]
    M --> N
    classDef money fill:#D1FAE5,stroke:#059669,color:#064E3B
    classDef risk fill:#E0E7FF,stroke:#6366F1,color:#312E81
    class H,J,N money
    class L,M,I risk
```

**Identity and storage.** Firebase Authentication identifies each signed-in user. Cloud Firestore stores personal records by user. The isolated jury demo keeps fictional records in the browser.

**Privacy.** The app filters out OTP messages before external AI analysis and keeps Gemini credentials on the server. It avoids permanently storing raw SMS and email bodies. Never enter bank passwords, PINs, CVVs, OTPs or full card numbers. Use fictional data for demonstrations.

<a id="stack"></a>

## 🧰 Technology stack

<img src="docs/assets/infographics/technology-stack.svg" width="100%" alt="Next.js and React, TypeScript, Firebase, Gemini, statement parsers, Android, Cloud Run and Vitest" />

| Component | Responsibility |
|---|---|
| Google Gemini via `@google/genai` | Reviews text and screenshots, suggests categories and explains warning signs. |
| TypeScript and Zod | Validate inputs and calculate financial amounts in integer paise. |
| Firebase Auth, Firestore and Cloud Messaging | Manage identity, per-user records and optional notifications with sensitive lock-screen details removed. |
| PapaParse, ExcelJS, unpdf and jsQR | Read statements and extract UPI QR details. |
| Next.js 15, React 19, Tailwind CSS, Radix UI and Recharts | Present the dashboard, import flow and financial breakdowns. |
| Kotlin and Jetpack Compose | Support the Android companion. |
| Azure Container Apps | Hosts [FinGuard AI](https://finguard.vedantai.me/) in Malaysia West using the Next.js Docker image. |
| Google Cloud Run | Hosted the [original hackathon submission](https://finguard-ai-7697654769.asia-south1.run.app/) in Mumbai. The original link may be unavailable. |

<a id="innovation"></a>

## ✨ Innovation and uniqueness

- **One payment can have several witnesses.** Matching a bank SMS with a UPI alert can strengthen the evidence without adding another expense.
- **The same amount can represent different purchases.** The tea example checks the opposite failure mode, where an overly aggressive filter would erase real spending.
- **A payment can be genuine and still exceed the budget.** QR Guard checks affordability independently of scam risk.
- **AI and arithmetic have separate roles.** Gemini explains suspicious language. The spending engine uses whole paise, so a model response cannot set the available balance.

<a id="impact"></a>

## 🎯 Impact and benefits

These are expected benefits and proposed pilot measures. The demo uses synthetic records.

| People | Expected benefit | What a pilot would measure |
|---|---|---|
| Salaried households | Preserve funds for bills and savings | Salary cycles completed without spending reserved funds |
| Students | Track frequent small payments accurately | Duplicate entries removed and genuine payments merged by mistake |
| First-time UPI users | Recognize refund pressure | Users who verify a deposit in a simulated scam |
| Frequent payers | Spot unusual transfers with fewer distractions | Missed suspicious transfers and false alerts |

<a id="feasibility"></a>

## 📊 Feasibility and viability

The prototype supports statement imports and a synthetic demo without a production banking agreement. The project lists **83 automated tests across 11 suites** covering software behavior. A field pilot would still need to measure detection accuracy and user outcomes.

For a pilot, track monthly Gemini requests, image processing costs, Cloud Run usage, Firestore operations and support time per active household. Compare those costs with subscription income and partner fees before expanding.

<a id="business"></a>

## 💼 Proposed business model

| Offering | Who pays | What they receive |
|---|---|---|
| Free personal plan | No charge | Basic budgeting, manual imports and scam checks |
| Household subscription | Individuals or families | Shared budgets, cash-flow forecasts and EMI simulations |
| Partner licensing | Banks and payment providers | A paid pilot for contextual warnings inside an authorized payment flow |

Pricing and willingness to pay remain open questions. An initial pilot would measure repeat use, conversion and monthly cost per household.

<a id="roadmap"></a>

## 🗺️ Future scope

- Test Hindi and Marathi voice guidance with people who prefer spoken explanations.
- Add purchase simulations that show how a new EMI changes the next salary cycle.
- Validate Android and Gmail imports with consenting pilot users.
- Pursue authorized production banking connections and payment-provider partnerships for extra confirmation on unusual transfers.

FinGuard currently provides warnings. Bank-level restrictions, authentication challenges and payment rejection require a participating issuer or payment provider.

<a id="setup"></a>

## 🛠️ Local setup and verification

```bash
git clone https://github.com/VedantDevTech/FinGuard.git
cd FinGuard
npm install
cp .env.example .env.local
```

Configure Firebase and `GEMINI_API_KEY` in `.env.local` using [the example configuration](.env.example). Keep secrets out of version control. Gmail and Setu have separate settings in the [integration guide](docs/FINANCIAL_INTEGRATIONS.md).

```bash
npm run dev
```

Open [localhost:3000/demo](http://localhost:3000/demo) and use the [sample files](public/samples/). Run the following checks from a second terminal in the project directory.

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

<details>
<summary><strong>Application route reference</strong></summary>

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

</details>

<details>
<summary><strong>Live FinGuard links</strong></summary>

- [Home](https://finguard.vedantai.me/)
- [Jury demo](https://finguard.vedantai.me/demo)
- [Financial Inbox](https://finguard.vedantai.me/demo/inbox)
- [Connections](https://finguard.vedantai.me/demo/connections)
- [Shield](https://finguard.vedantai.me/demo/security)
- [Transactions](https://finguard.vedantai.me/demo/transactions)
- [Health check](https://finguard.vedantai.me/api/health)

</details>

---

<p align="center">
  <a href="#top"><img src="docs/assets/banners/finguard-footer.svg" width="100%" alt="FinGuard AI · Know what you can truly afford. Built by Vedant Chidrawar for Gemini 4 Sprints, Pune Edition." /></a>
</p>

<p align="center">
  <a href="#demo">Demo walkthrough</a> ·
  <a href="Design.md">Design</a> ·
  <a href="docs/IMPLEMENTATION_REPORT.md">Implementation report</a> ·
  <a href="docs/FINANCIAL_INTEGRATIONS.md">Integrations</a> ·
  <a href="https://github.com/VedantDevTech">Vedant Chidrawar</a> ·
  <a href="#top"><strong>Back to top ↑</strong></a>
</p>
