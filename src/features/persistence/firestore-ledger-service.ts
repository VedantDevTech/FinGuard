import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import { assertIntegerPaise, rupeesToPaise } from "@/features/finance/currency";
import {
  applyAddTransaction,
  applyDeleteTransaction,
  applyEditTransaction,
  applyPayObligationRemaining,
  applySalaryAndBudgetUpdate,
  applySaveMerchantMemoryRule,
  applyTransactionRiskDecision,
  type EditTransactionPatch,
} from "@/features/finance/engine/ledger-mutations";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type {
  BankAccount,
  CreditCard,
  DebitCard,
  EssentialObligation,
  FinancialLedgerState,
  ImportBatchSummary,
  LoanSummary,
  MerchantMemoryRule,
  RecurringPaymentCandidate,
  SalaryAndSavingsConfig,
  SavingsGoal,
  Transaction,
  UserPreferences,
} from "@/features/finance/types";
import {
  applyApprovedImportBatchToLedger,
} from "@/features/transactions/engine/reconciliation-and-risk";
import type {
  BalanceReconciliationMode,
  StagedImportTransaction,
} from "@/features/transactions/types";
import { createDefaultFinancialConnections } from "@/features/connections/direct-bank/bank-connector";
import type {
  FinancialConnectionId,
  FinancialConnectionRecord,
  NormalizedAaAccountPayload,
} from "@/features/connections/types";
import type {
  FcmRegisteredDevice,
  FinGuardNotificationItem,
} from "@/features/notifications/types";
import {
  confirmPendingInboxCredit,
  deleteImportedDataBySourceInLedger,
  ingestAccountAggregatorPayloadToLedger,
  ingestFinancialMessageToLedger,
  splitSupportingEvidenceToNewTransaction,
  updateConnectionStatusInLedger,
} from "@/features/inbox/engine/multi-source-reconciler";
import type {
  FinancialInboxItem,
  InboxSourceKind,
  SecurityAlertNotification,
  SecurityPreferences,
  TransactionSupportingEvidence,
} from "@/features/inbox/types";
import { DEFAULT_SECURITY_PREFERENCES } from "@/features/security/engine/adaptive-risk-engine";
import { getFirebaseClientDb } from "@/lib/firebase/client";
import { onboardingDraftSchema, type OnboardingDraft } from "./schemas";

export interface UserRootDocument {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
  onboardingCompleted: boolean;
  onboardingCurrentStep: number;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface StoredCardDocument {
  cardKind: "debit" | "credit";
  debitCard?: DebitCard;
  creditCard?: CreditCard;
  maskedCardNumber: string;
  updatedAtIso: string;
}

export interface LoadedUserWorkspace {
  profile: UserRootDocument | null;
  preferences: UserPreferences;
  ledger: FinancialLedgerState;
  hasAnyFinancialData: boolean;
}

const DEFAULT_PREFERENCES: UserPreferences = {
  occupation: "",
  employmentType: "salaried",
  preferredLanguage: "en",
  currency: "INR",
  financialPriorities: ["protect_emergency_savings", "pay_bills_on_time"],
  notifications: {
    billReminders: true,
    shortfallAlerts: true,
    unusualSpendAlerts: true,
    weeklyDigest: false,
  },
  updatedAtIso: new Date().toISOString(),
};

/**
 * Enforces strict client-side UID ownership before building any Firestore document path.
 * Never allows cross-user path construction.
 */
export function assertOwnerUid(
  authenticatedUid: string | null | undefined,
  targetUid: string
): string {
  const cleanAuth = authenticatedUid?.trim() ?? "";
  const cleanTarget = targetUid.trim();
  if (!cleanAuth || !cleanTarget || cleanAuth !== cleanTarget) {
    throw new Error("Unauthorized user scope access denied.");
  }
  return cleanAuth;
}

function requireDb(): Firestore {
  const db = getFirebaseClientDb();
  if (!db) {
    throw new Error(
      "Firestore client is not configured. Check NEXT_PUBLIC_FIREBASE_* variables."
    );
  }
  return db;
}

export function createEmptyUserLedger(
  displayName: string,
  city = "India"
): FinancialLedgerState {
  const todayIso = new Date().toISOString().slice(0, 10);
  const activeCycleMonth = todayIso.slice(0, 7);
  const nextMonthDate = new Date();
  nextMonthDate.setMonth(nextMonthDate.getMonth() + 1);
  nextMonthDate.setDate(1);
  const nextSalaryDateIso = nextMonthDate.toISOString().slice(0, 10);

  return {
    config: {
      userDisplayName: displayName || "Account Holder",
      city,
      activeCycleMonth,
      referenceDateIso: todayIso,
      nextSalaryDateIso,
      salaryCreditDay: 1,
      monthlyNetSalaryPaise: 0,
      additionalMonthlyIncomePaise: 0,
      additionalIncomeLabel: "",
      primarySalaryAccountId: "",
      protectedSavingsPaise: 0,
      monthlySavingsGoalPaise: 0,
      savedTowardsGoalThisCyclePaise: 0,
      cashTrackingEnabled: true,
    },
    accounts: [],
    debitCards: [],
    creditCards: [],
    obligations: [],
    loans: [],
    transactions: [],
    goals: [],
  };
}

/**
 * Deterministically compiles an OnboardingDraft into an integer-paise FinancialLedgerState
 * while preventing duplicate counting of:
 * 1. Salary (never added again on top of current bank account balance).
 * 2. Credit card statement dues (linked via `linkedCreditCardId`, never duplicated).
 * 3. Loan EMIs (linked via `linkedLoanId`, never duplicated if already in monthly expenses).
 * 4. Protected savings (max of sum of per-account protected amounts + goal existing reserves, capped sensibly or summed cleanly without double counting).
 */
export function compileOnboardingDraftToLedger(
  draft: OnboardingDraft
): FinancialLedgerState {
  const validated = onboardingDraftSchema.parse(draft);
  const nowIso = new Date().toISOString();
  const todayIso = nowIso.slice(0, 10);
  const activeCycleMonth = todayIso.slice(0, 7);

  const ACCENT_PALETTE = ["#041335", "#007A38", "#1d4ed8", "#0f766e", "#4338ca"];

  // Deduplicate accounts by (bankName + lastFourDigits + accountType)
  const seenAccountKeys = new Set<string>();
  const accounts: BankAccount[] = [];
  const debitCards: DebitCard[] = [];

  for (const [idx, acc] of validated.accounts.entries()) {
    const dedupeKey = `${acc.bankName.toLowerCase()}-${acc.lastFourDigits}-${acc.accountType}`;
    if (seenAccountKeys.has(dedupeKey)) continue;
    seenAccountKeys.add(dedupeKey);

    const shortCode =
      acc.bankName
        .replace(/[^A-Za-z]/g, "")
        .slice(0, 4)
        .toUpperCase() || "BANK";

    const accountId = acc.id || `acc-${idx + 1}`;
    // Current balance is used verbatim — salary is NEVER added again on top of current balance
    const balancePaise = assertIntegerPaise(
      rupeesToPaise(acc.currentBalanceRupees),
      acc.nickname
    );
    const protectedBalancePaise = assertIntegerPaise(
      rupeesToPaise(acc.protectedSavingsRupees),
      `${acc.nickname}.protected`
    );

    accounts.push({
      id: accountId,
      institutionName: acc.bankName,
      shortCode,
      accountLabel: acc.nickname,
      maskedAccountNumber: `•••• ${acc.lastFourDigits}`,
      ifscMasked: `${shortCode}0••••`,
      accountType: acc.accountType,
      isPrimarySalary: acc.isPrimarySalary,
      isLiquidEligible: true,
      balancePaise,
      protectedBalancePaise,
      integrationStatus: "manual_ledger",
      accentHex: ACCENT_PALETTE[idx % ACCENT_PALETTE.length] ?? "#041335",
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });

    if (
      acc.hasDebitCard &&
      acc.debitCardLastFour &&
      /^\d{4}$/.test(acc.debitCardLastFour)
    ) {
      debitCards.push({
        id: `dc-${accountId}`,
        linkedAccountId: accountId,
        cardName: `${acc.bankName} Debit`,
        network: acc.debitCardNetwork ?? "RuPay",
        maskedCardNumber: `•••• ${acc.debitCardLastFour}`,
        dailyPosLimitPaise: rupeesToPaise(50_000),
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
  }

  // Ensure exactly one primary salary account if bank accounts exist
  if (accounts.length > 0 && !accounts.some((a) => a.isPrimarySalary)) {
    accounts[0]!.isPrimarySalary = true;
  }
  const primarySalaryAccountId =
    accounts.find((a) => a.isPrimarySalary)?.id ?? accounts[0]?.id ?? "";

  if (validated.cashTrackingEnabled) {
    accounts.push({
      id: "acc-cash-wallet",
      institutionName: "Cash on Hand",
      shortCode: "CASH",
      accountLabel: "Physical Cash Wallet",
      maskedAccountNumber: "WALLET",
      ifscMasked: "LOCAL",
      accountType: "cash_wallet",
      isPrimarySalary: false,
      isLiquidEligible: true,
      balancePaise: assertIntegerPaise(
        rupeesToPaise(validated.cashOnHandRupees),
        "cashWallet"
      ),
      integrationStatus: "manual_ledger",
      accentHex: "#475569",
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  }

  // Step 4: Monthly Expenses -> EssentialObligation[]
  const obligations: EssentialObligation[] = validated.expenses
    .filter((exp) => exp.amountRupees > 0)
    .map((exp) => {
      const amtPaise = assertIntegerPaise(
        rupeesToPaise(exp.amountRupees),
        exp.title
      );
      return {
        id: exp.id,
        title: exp.title,
        category: exp.category,
        allocatedPaise: amtPaise,
        paidPaise: exp.isPaidThisCycle ? amtPaise : 0,
        dueDateIso: exp.dueDateIso,
        isRecurringMonthly: exp.recurrence === "monthly",
        recurrence: exp.recurrence,
        paymentAccountId: exp.paymentAccountId || primarySalaryAccountId,
        payeeLabel: exp.title,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
    });

  // Step 5A: Credit Cards -> CreditCard[] + linked statement due obligation (deduplicated)
  const seenCardKeys = new Set<string>();
  const creditCards: CreditCard[] = [];
  for (const cc of validated.creditCards) {
    const key = `${cc.issuerName.toLowerCase()}-${cc.lastFourDigits}`;
    if (seenCardKeys.has(key)) continue;
    seenCardKeys.add(key);

    const statementDuePaise = assertIntegerPaise(
      rupeesToPaise(cc.outstandingBalanceRupees),
      cc.cardName
    );
    creditCards.push({
      id: cc.id,
      issuerName: cc.issuerName,
      cardName: cc.cardName,
      network: cc.network,
      maskedCardNumber: `•••• ${cc.lastFourDigits}`,
      creditLimitPaise: assertIntegerPaise(
        rupeesToPaise(cc.creditLimitRupees),
        `${cc.cardName}.limit`
      ),
      statementDuePaise,
      unbilledSpendsPaise: 0,
      minimumDuePaise: assertIntegerPaise(
        rupeesToPaise(cc.minimumDueRupees),
        `${cc.cardName}.minDue`
      ),
      statementDay: cc.statementDay,
      dueDateIso: cc.dueDateIso,
      integrationStatus: "manual_ledger",
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });

    if (statementDuePaise > 0) {
      obligations.push({
        id: `ob-cc-${cc.id}`,
        title: `${cc.issuerName} ${cc.cardName} Statement Due`,
        category: "credit_card_due",
        allocatedPaise: statementDuePaise,
        paidPaise: 0,
        dueDateIso: cc.dueDateIso,
        isRecurringMonthly: false,
        recurrence: "monthly",
        paymentAccountId: primarySalaryAccountId,
        linkedCreditCardId: cc.id,
        payeeLabel: `${cc.issuerName} •••• ${cc.lastFourDigits}`,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
  }

  // Step 5B: Loans -> LoanSummary[] + linked EMI obligation (prevents duplicate EMI counting)
  const loans: LoanSummary[] = [];
  for (const ln of validated.loans) {
    const emiPaise = assertIntegerPaise(
      rupeesToPaise(ln.monthlyEmiRupees),
      `${ln.lenderName}.emi`
    );
    const linkedObligationId = `ob-loan-${ln.id}`;

    loans.push({
      id: ln.id,
      lenderName: ln.lenderName,
      loanType: ln.loanType,
      principalPaise: assertIntegerPaise(
        rupeesToPaise(ln.outstandingPrincipalRupees),
        ln.lenderName
      ),
      outstandingPrincipalPaise: assertIntegerPaise(
        rupeesToPaise(ln.outstandingPrincipalRupees),
        ln.lenderName
      ),
      monthlyEmiPaise: emiPaise,
      interestRatePercent: ln.interestRatePercent,
      remainingTenureMonths: ln.remainingTenureMonths,
      nextDueDateIso: ln.nextDueDateIso,
      linkedObligationId,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });

    // Only create a dedicated EMI obligation if not already recorded under monthly expenses with matching title/amount
    const alreadyRecorded = obligations.some(
      (ob) =>
        ob.linkedLoanId === ln.id ||
        (ob.title.toLowerCase().includes(ln.lenderName.toLowerCase()) &&
          ob.allocatedPaise === emiPaise)
    );

    if (emiPaise > 0 && !alreadyRecorded) {
      obligations.push({
        id: linkedObligationId,
        title: `${ln.lenderName} ${ln.loanType} EMI`,
        category: "loan_emi",
        allocatedPaise: emiPaise,
        paidPaise: 0,
        dueDateIso: ln.nextDueDateIso,
        isRecurringMonthly: true,
        recurrence: "monthly",
        paymentAccountId: primarySalaryAccountId,
        linkedLoanId: ln.id,
        payeeLabel: `${ln.lenderName} Loan EMI`,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      });
    }
  }

  // Step 6: Savings Goals & Virtual Protected Savings Calculation
  const goals: SavingsGoal[] = validated.goals.map((g) => ({
    id: g.id,
    title: g.title,
    category: g.category,
    targetAmountPaise: assertIntegerPaise(rupeesToPaise(g.targetAmountRupees)),
    existingSavedPaise: assertIntegerPaise(
      rupeesToPaise(g.existingSavingsRupees)
    ),
    monthlyContributionPaise: assertIntegerPaise(
      rupeesToPaise(g.monthlyContributionRupees)
    ),
    targetDateIso: g.targetDateIso,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  }));

  const accountProtectedSumPaise = accounts.reduce(
    (sum, a) => sum + (a.protectedBalancePaise ?? 0),
    0
  );
  const goalExistingSumPaise = goals.reduce(
    (sum, g) => sum + g.existingSavedPaise,
    0
  );
  // Prevent double counting between account-level protected savings and goal-level existing savings:
  // take the larger virtual lock of the two so user's existing reserve isn't subtracted twice
  const protectedSavingsPaise = Math.max(
    accountProtectedSumPaise,
    goalExistingSumPaise
  );

  const goalMonthlyContributionSumPaise = goals.reduce(
    (sum, g) => sum + g.monthlyContributionPaise,
    0
  );
  const explicitMonthlyTargetPaise = assertIntegerPaise(
    rupeesToPaise(validated.monthlySavingsTargetRupees)
  );
  const monthlySavingsGoalPaise = Math.max(
    explicitMonthlyTargetPaise,
    goalMonthlyContributionSumPaise
  );

  const primaryIncomePaise = assertIntegerPaise(
    rupeesToPaise(validated.monthlySalaryRupees)
  );
  const additionalIncomePaise = assertIntegerPaise(
    rupeesToPaise(validated.additionalMonthlyIncomeRupees)
  );

  return {
    config: {
      userDisplayName: validated.displayName,
      city: validated.city || "India",
      activeCycleMonth,
      referenceDateIso: todayIso,
      nextSalaryDateIso: validated.expectedNextSalaryDateIso,
      salaryCreditDay: validated.salaryCreditDay,
      monthlyNetSalaryPaise: primaryIncomePaise + additionalIncomePaise,
      additionalMonthlyIncomePaise: additionalIncomePaise,
      additionalIncomeLabel: validated.additionalIncomeLabel,
      primarySalaryAccountId,
      protectedSavingsPaise,
      monthlySavingsGoalPaise,
      savedTowardsGoalThisCyclePaise: 0,
      cashTrackingEnabled: validated.cashTrackingEnabled,
    },
    accounts,
    debitCards,
    creditCards,
    obligations,
    loans,
    transactions: [],
    goals,
  };
}

export async function fetchUserRootStatus(
  authUid: string
): Promise<UserRootDocument | null> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) {
    return null;
  }
  return snap.data() as UserRootDocument;
}

export async function saveOnboardingDraftToFirestore(
  authUid: string,
  draft: OnboardingDraft,
  userMeta: { email: string | null; photoURL: string | null }
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const validated = onboardingDraftSchema.parse(draft);
  const db = requireDb();
  const nowIso = new Date().toISOString();

  const existingRoot = await getDoc(doc(db, "users", uid));
  const createdAtIso = existingRoot.exists()
    ? ((existingRoot.data() as Partial<UserRootDocument>).createdAtIso ?? nowIso)
    : nowIso;
  const alreadyCompleted = existingRoot.exists()
    ? Boolean(
        (existingRoot.data() as Partial<UserRootDocument>).onboardingCompleted
      )
    : false;

  const batch = writeBatch(db);
  batch.set(
    doc(db, "users", uid),
    {
      uid,
      displayName: validated.displayName,
      email: userMeta.email,
      photoURL: userMeta.photoURL,
      onboardingCompleted: alreadyCompleted,
      onboardingCurrentStep: validated.currentStep,
      createdAtIso,
      updatedAtIso: nowIso,
    } satisfies UserRootDocument,
    { merge: true }
  );

  batch.set(doc(db, "users", uid, "preferences", "onboarding_draft"), {
    ...validated,
    updatedAtIso: nowIso,
  });

  await batch.commit();
}

export async function loadOnboardingDraftFromFirestore(
  authUid: string
): Promise<OnboardingDraft | null> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const snap = await getDoc(
    doc(db, "users", uid, "preferences", "onboarding_draft")
  );
  if (!snap.exists()) {
    return null;
  }
  const parsed = onboardingDraftSchema.safeParse(snap.data());
  return parsed.success ? parsed.data : null;
}

async function clearSubcollection(
  db: Firestore,
  uid: string,
  subcollectionName: string
): Promise<void> {
  const snap = await getDocs(collection(db, "users", uid, subcollectionName));
  if (snap.empty) return;
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}

export async function commitCompletedOnboardingToFirestore(
  authUid: string,
  draft: OnboardingDraft,
  userMeta: { email: string | null; photoURL: string | null }
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const ledger = compileOnboardingDraftToLedger(draft);
  const db = requireDb();
  const nowIso = new Date().toISOString();

  // Clear previous onboarding collections cleanly to prevent duplicate stale docs on re-onboarding
  await Promise.all([
    clearSubcollection(db, uid, "accounts"),
    clearSubcollection(db, uid, "cards"),
    clearSubcollection(db, uid, "loans"),
    clearSubcollection(db, uid, "recurringBills"),
    clearSubcollection(db, uid, "goals"),
  ]);

  const batch = writeBatch(db);

  batch.set(
    doc(db, "users", uid),
    {
      uid,
      displayName: draft.displayName,
      email: userMeta.email,
      photoURL: userMeta.photoURL,
      onboardingCompleted: true,
      onboardingCurrentStep: 7,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    } satisfies UserRootDocument,
    { merge: true }
  );

  const preferences: UserPreferences = {
    occupation: draft.occupation,
    employmentType: draft.employmentType,
    preferredLanguage: draft.preferredLanguage,
    currency: "INR",
    financialPriorities: draft.financialPriorities,
    notifications: DEFAULT_PREFERENCES.notifications,
    updatedAtIso: nowIso,
  };
  batch.set(doc(db, "users", uid, "preferences", "main"), preferences);

  batch.set(doc(db, "users", uid, "budgets", "active"), {
    ...ledger.config,
    updatedAtIso: nowIso,
  });

  for (const acc of ledger.accounts) {
    batch.set(doc(db, "users", uid, "accounts", acc.id), {
      ...acc,
      updatedAtIso: nowIso,
    });
  }

  for (const dc of ledger.debitCards) {
    batch.set(doc(db, "users", uid, "cards", dc.id), {
      cardKind: "debit",
      debitCard: dc,
      maskedCardNumber: dc.maskedCardNumber,
      updatedAtIso: nowIso,
    } satisfies StoredCardDocument);
  }

  for (const cc of ledger.creditCards) {
    batch.set(doc(db, "users", uid, "cards", cc.id), {
      cardKind: "credit",
      creditCard: cc,
      maskedCardNumber: cc.maskedCardNumber,
      updatedAtIso: nowIso,
    } satisfies StoredCardDocument);
  }

  for (const ob of ledger.obligations) {
    batch.set(doc(db, "users", uid, "recurringBills", ob.id), {
      ...ob,
      updatedAtIso: nowIso,
    });
  }

  for (const ln of ledger.loans) {
    batch.set(doc(db, "users", uid, "loans", ln.id), {
      ...ln,
      updatedAtIso: nowIso,
    });
  }

  for (const goal of ledger.goals ?? []) {
    batch.set(doc(db, "users", uid, "goals", goal.id), {
      ...goal,
      updatedAtIso: nowIso,
    });
  }

  await batch.commit();
  return ledger;
}

export async function loadUserFinancialWorkspace(
  authUid: string,
  fallbackDisplayName: string
): Promise<LoadedUserWorkspace> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();

  const [
    profileSnap,
    prefsSnap,
    budgetSnap,
    accountsSnap,
    cardsSnap,
    loansSnap,
    billsSnap,
    txnsSnap,
    goalsSnap,
    rulesSnap,
    importsSnap,
    inboxSnap,
    evidenceSnap,
    secAlertsSnap,
    secPrefsSnap,
    connectionsSnap,
    fcmDevicesSnap,
    notificationsSnap,
  ] = await Promise.all([
    getDoc(doc(db, "users", uid)),
    getDoc(doc(db, "users", uid, "preferences", "main")),
    getDoc(doc(db, "users", uid, "budgets", "active")),
    getDocs(collection(db, "users", uid, "accounts")),
    getDocs(collection(db, "users", uid, "cards")),
    getDocs(collection(db, "users", uid, "loans")),
    getDocs(collection(db, "users", uid, "recurringBills")),
    getDocs(collection(db, "users", uid, "transactions")),
    getDocs(collection(db, "users", uid, "goals")),
    getDocs(collection(db, "users", uid, "merchantRules")),
    getDocs(collection(db, "users", uid, "imports")),
    getDocs(collection(db, "users", uid, "financialInbox")),
    getDocs(collection(db, "users", uid, "transactionEvidence")),
    getDocs(collection(db, "users", uid, "securityAlerts")),
    getDoc(doc(db, "users", uid, "securityPreferences", "main")),
    getDocs(collection(db, "users", uid, "connections")),
    getDocs(collection(db, "users", uid, "fcmDevices")).catch(() => null),
    getDocs(collection(db, "users", uid, "notifications")).catch(() => null),
  ]);

  const profile = profileSnap.exists()
    ? (profileSnap.data() as UserRootDocument)
    : null;

  const preferences = prefsSnap.exists()
    ? (prefsSnap.data() as UserPreferences)
    : { ...DEFAULT_PREFERENCES };

  const emptyBase = createEmptyUserLedger(
    profile?.displayName ?? fallbackDisplayName
  );

  const config: SalaryAndSavingsConfig = budgetSnap.exists()
    ? (budgetSnap.data() as SalaryAndSavingsConfig)
    : emptyBase.config;

  const accounts = accountsSnap.docs.map((d) => d.data() as BankAccount);

  const debitCards: DebitCard[] = [];
  const creditCards: CreditCard[] = [];
  for (const d of cardsSnap.docs) {
    const raw = d.data() as StoredCardDocument;
    if (raw.cardKind === "debit" && raw.debitCard) {
      debitCards.push(raw.debitCard);
    } else if (raw.cardKind === "credit" && raw.creditCard) {
      creditCards.push(raw.creditCard);
    }
  }

  const loans = loansSnap.docs.map((d) => d.data() as LoanSummary);
  const obligations = billsSnap.docs.map(
    (d) => d.data() as EssentialObligation
  );
  const transactions = txnsSnap.docs
    .map((d) => d.data() as Transaction)
    .sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
  const goals = goalsSnap.docs.map((d) => d.data() as SavingsGoal);
  const merchantRules = rulesSnap.docs.map(
    (d) => d.data() as MerchantMemoryRule
  );
  const imports = importsSnap.docs
    .map((d) => d.data() as ImportBatchSummary)
    .sort((a, b) => b.importedAtIso.localeCompare(a.importedAtIso));
  const inboxItems = inboxSnap.docs
    .map((d) => d.data() as FinancialInboxItem)
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  const transactionEvidence = evidenceSnap.docs.map(
    (d) => d.data() as TransactionSupportingEvidence
  );
  const securityAlerts = secAlertsSnap.docs
    .map((d) => d.data() as SecurityAlertNotification)
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  const securityPreferences = secPrefsSnap.exists()
    ? (secPrefsSnap.data() as SecurityPreferences)
    : { ...DEFAULT_SECURITY_PREFERENCES };

  const defaultConnections = createDefaultFinancialConnections();
  const storedConnMap = new Map<string, FinancialConnectionRecord>();
  for (const d of connectionsSnap.docs) {
    const rec = d.data() as FinancialConnectionRecord;
    storedConnMap.set(rec.id, rec);
  }
  const connections = defaultConnections.map(
    (def) => storedConnMap.get(def.id) ?? def
  );

  const fcmDevices = fcmDevicesSnap
    ? fcmDevicesSnap.docs
        .map((d) => d.data() as FcmRegisteredDevice)
        .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
    : [];

  const notifications = notificationsSnap
    ? notificationsSnap.docs
        .map((d) => d.data() as FinGuardNotificationItem)
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
    : [];

  const hasAnyFinancialData =
    accounts.some((a) => a.accountType !== "cash_wallet") ||
    obligations.length > 0 ||
    creditCards.length > 0 ||
    loans.length > 0 ||
    transactions.length > 0 ||
    config.monthlyNetSalaryPaise > 0;

  return {
    profile,
    preferences,
    ledger: {
      config,
      accounts,
      debitCards,
      creditCards,
      obligations,
      loans,
      transactions,
      goals,
      merchantRules,
      imports,
      inboxItems,
      transactionEvidence,
      securityAlerts,
      securityPreferences,
      connections,
      fcmDevices,
      notifications,
    },
    hasAnyFinancialData,
  };
}

export async function recordUserTransactionInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  input: AddTransactionInput
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = applyAddTransaction(currentLedger, input);
  const createdTxn = nextLedger.transactions[0];
  const db = requireDb();
  const nowIso = new Date().toISOString();

  const batch = writeBatch(db);
  if (createdTxn) {
    batch.set(doc(db, "users", uid, "transactions", createdTxn.id), {
      ...createdTxn,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  }

  for (const acc of nextLedger.accounts) {
    batch.set(doc(db, "users", uid, "accounts", acc.id), {
      ...acc,
      updatedAtIso: nowIso,
    });
  }

  for (const cc of nextLedger.creditCards) {
    batch.set(doc(db, "users", uid, "cards", cc.id), {
      cardKind: "credit",
      creditCard: cc,
      maskedCardNumber: cc.maskedCardNumber,
      updatedAtIso: nowIso,
    } satisfies StoredCardDocument);
  }

  for (const ob of nextLedger.obligations) {
    batch.set(doc(db, "users", uid, "recurringBills", ob.id), {
      ...ob,
      updatedAtIso: nowIso,
    });
  }

  await batch.commit();
  return nextLedger;
}

export async function payUserObligationInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  obligationId: string,
  sourceAccountId?: string
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = applyPayObligationRemaining(
    currentLedger,
    obligationId,
    sourceAccountId
  );
  if (nextLedger === currentLedger) return currentLedger;

  const createdTxn = nextLedger.transactions[0];
  const db = requireDb();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  if (createdTxn) {
    batch.set(doc(db, "users", uid, "transactions", createdTxn.id), {
      ...createdTxn,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    });
  }

  for (const acc of nextLedger.accounts) {
    batch.set(doc(db, "users", uid, "accounts", acc.id), {
      ...acc,
      updatedAtIso: nowIso,
    });
  }

  for (const cc of nextLedger.creditCards) {
    batch.set(doc(db, "users", uid, "cards", cc.id), {
      cardKind: "credit",
      creditCard: cc,
      maskedCardNumber: cc.maskedCardNumber,
      updatedAtIso: nowIso,
    } satisfies StoredCardDocument);
  }

  for (const ob of nextLedger.obligations) {
    batch.set(doc(db, "users", uid, "recurringBills", ob.id), {
      ...ob,
      updatedAtIso: nowIso,
    });
  }

  await batch.commit();
  return nextLedger;
}

export async function updateUserSalaryAndBudgetInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  update: SalaryBudgetUpdateInput
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = applySalaryAndBudgetUpdate(currentLedger, update);
  const db = requireDb();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(doc(db, "users", uid, "budgets", "active"), {
    ...nextLedger.config,
    updatedAtIso: nowIso,
  });

  for (const ob of nextLedger.obligations) {
    batch.set(doc(db, "users", uid, "recurringBills", ob.id), {
      ...ob,
      updatedAtIso: nowIso,
    });
  }

  await batch.commit();
  return nextLedger;
}

export async function updateUserRiskDecisionInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  transactionId: string,
  decision: "confirmed_safe" | "marked_suspicious" | "dismissed"
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = applyTransactionRiskDecision(
    currentLedger,
    transactionId,
    decision
  );
  const updatedTxn = nextLedger.transactions.find(
    (t) => t.id === transactionId
  );
  if (updatedTxn) {
    const db = requireDb();
    const nowIso = new Date().toISOString();
    const batch = writeBatch(db);
    batch.set(
      doc(db, "users", uid, "transactions", transactionId),
      {
        ...updatedTxn,
        updatedAtIso: nowIso,
      },
      { merge: true }
    );
    batch.set(
      doc(db, "users", uid, "riskAlerts", `risk-${transactionId}`),
      {
        transactionId,
        decision,
        riskScore: updatedTxn.riskScore ?? 0,
        updatedAtIso: nowIso,
      },
      { merge: true }
    );
    await batch.commit();
  }
  return nextLedger;
}

/**
 * Strips undefined values cleanly before writing documents to Firestore.
 */
function sanitizeForFirestore<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

/**
 * Commits an approved statement/receipt import batch to Firestore in safe chunks
 * of <= 350 writes per batch, updating balances ONLY when `adjust_current_balance` is selected.
 */
export async function commitApprovedImportBatchToFirestore(params: {
  authUid: string;
  currentLedger: FinancialLedgerState;
  approvedRows: StagedImportTransaction[];
  targetAccountOrCardId: string;
  reconciliationMode: BalanceReconciliationMode;
  fileName: string;
  sourceFormat: "csv" | "xlsx" | "pdf" | "image_receipt";
}): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(params.authUid, params.authUid);
  const db = requireDb();
  const nowIso = new Date().toISOString();

  const { nextState, importedTransactions, batchSummary } =
    applyApprovedImportBatchToLedger({
      state: params.currentLedger,
      approvedRows: params.approvedRows,
      targetAccountOrCardId: params.targetAccountOrCardId,
      reconciliationMode: params.reconciliationMode,
      fileName: params.fileName,
      sourceFormat: params.sourceFormat,
    });

  // Chunk transaction writes safely below Firestore's 500-operation limit
  const CHUNK_SIZE = 350;
  for (let i = 0; i < importedTransactions.length; i += CHUNK_SIZE) {
    const slice = importedTransactions.slice(i, i + CHUNK_SIZE);
    const txnBatch = writeBatch(db);
    for (const txn of slice) {
      txnBatch.set(
        doc(db, "users", uid, "transactions", txn.id),
        sanitizeForFirestore(txn)
      );
      if (txn.riskTier && txn.riskTier !== "low") {
        txnBatch.set(
          doc(db, "users", uid, "riskAlerts", `risk-${txn.id}`),
          sanitizeForFirestore({
            transactionId: txn.id,
            merchant: txn.merchant,
            amountPaise: txn.amountPaise,
            riskScore: txn.riskScore ?? 0,
            riskTier: txn.riskTier,
            riskFactors: txn.riskFactors ?? [],
            decision: "flagged_review",
            updatedAtIso: nowIso,
          })
        );
      }
    }
    await txnBatch.commit();
  }

  // Commit import summary + updated account/card/obligation documents
  const metaBatch = writeBatch(db);
  metaBatch.set(
    doc(db, "users", uid, "imports", batchSummary.id),
    sanitizeForFirestore(batchSummary)
  );

  if (params.reconciliationMode === "adjust_current_balance") {
    for (const acc of nextState.accounts) {
      metaBatch.set(
        doc(db, "users", uid, "accounts", acc.id),
        sanitizeForFirestore({ ...acc, updatedAtIso: nowIso })
      );
    }
    for (const cc of nextState.creditCards) {
      metaBatch.set(
        doc(db, "users", uid, "cards", cc.id),
        sanitizeForFirestore({
          cardKind: "credit",
          creditCard: cc,
          maskedCardNumber: cc.maskedCardNumber,
          updatedAtIso: nowIso,
        } satisfies StoredCardDocument)
      );
    }
    for (const ob of nextState.obligations) {
      metaBatch.set(
        doc(db, "users", uid, "recurringBills", ob.id),
        sanitizeForFirestore({ ...ob, updatedAtIso: nowIso })
      );
    }
  }

  await metaBatch.commit();
  return nextState;
}

export async function editUserTransactionInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  transactionId: string,
  patch: EditTransactionPatch
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = applyEditTransaction(currentLedger, transactionId, patch);
  const updatedTxn = nextLedger.transactions.find(
    (t) => t.id === transactionId
  );
  if (!updatedTxn) return currentLedger;

  const db = requireDb();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(
    doc(db, "users", uid, "transactions", transactionId),
    sanitizeForFirestore(updatedTxn)
  );

  for (const acc of nextLedger.accounts) {
    batch.set(
      doc(db, "users", uid, "accounts", acc.id),
      sanitizeForFirestore({ ...acc, updatedAtIso: nowIso })
    );
  }
  for (const cc of nextLedger.creditCards) {
    batch.set(
      doc(db, "users", uid, "cards", cc.id),
      sanitizeForFirestore({
        cardKind: "credit",
        creditCard: cc,
        maskedCardNumber: cc.maskedCardNumber,
        updatedAtIso: nowIso,
      } satisfies StoredCardDocument)
    );
  }
  for (const ob of nextLedger.obligations) {
    batch.set(
      doc(db, "users", uid, "recurringBills", ob.id),
      sanitizeForFirestore({ ...ob, updatedAtIso: nowIso })
    );
  }

  await batch.commit();
  return nextLedger;
}

export async function deleteUserTransactionFromFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  transactionId: string
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = applyDeleteTransaction(currentLedger, transactionId);
  const db = requireDb();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  batch.delete(doc(db, "users", uid, "transactions", transactionId));

  for (const acc of nextLedger.accounts) {
    batch.set(
      doc(db, "users", uid, "accounts", acc.id),
      sanitizeForFirestore({ ...acc, updatedAtIso: nowIso })
    );
  }
  for (const cc of nextLedger.creditCards) {
    batch.set(
      doc(db, "users", uid, "cards", cc.id),
      sanitizeForFirestore({
        cardKind: "credit",
        creditCard: cc,
        maskedCardNumber: cc.maskedCardNumber,
        updatedAtIso: nowIso,
      } satisfies StoredCardDocument)
    );
  }
  for (const ob of nextLedger.obligations) {
    batch.set(
      doc(db, "users", uid, "recurringBills", ob.id),
      sanitizeForFirestore({ ...ob, updatedAtIso: nowIso })
    );
  }

  await batch.commit();
  return nextLedger;
}

export async function saveUserMerchantRuleInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  rule: MerchantMemoryRule,
  applyToExistingMatches = true
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = applySaveMerchantMemoryRule(
    currentLedger,
    rule,
    applyToExistingMatches
  );
  const db = requireDb();
  const batch = writeBatch(db);

  batch.set(
    doc(db, "users", uid, "merchantRules", rule.id),
    sanitizeForFirestore(rule)
  );

  // Persist up to 300 retroactively re-categorized transactions in this batch
  if (applyToExistingMatches && rule.enabled) {
    const prevMap = new Map(currentLedger.transactions.map((t) => [t.id, t]));
    let writes = 0;
    for (const t of nextLedger.transactions) {
      if (writes >= 300) break;
      const prev = prevMap.get(t.id);
      if (prev && prev !== t) {
        batch.set(
          doc(db, "users", uid, "transactions", t.id),
          sanitizeForFirestore(t)
        );
        writes++;
      }
    }
  }

  await batch.commit();
  return nextLedger;
}

export async function deleteUserMerchantRuleFromFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  ruleId: string
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "merchantRules", ruleId));
  return {
    ...currentLedger,
    merchantRules: (currentLedger.merchantRules ?? []).filter(
      (r) => r.id !== ruleId
    ),
  };
}

export async function promoteRecurringCandidateToObligationInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  candidate: RecurringPaymentCandidate
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  if (candidate.alreadyLinkedObligationId) {
    return currentLedger;
  }

  const nowIso = new Date().toISOString();
  const newOb: EssentialObligation = {
    id: `ob-rec-${Date.now()}`,
    title: `${candidate.merchantDisplay} (Recurring)`,
    category:
      candidate.detailedCategory === "rent"
        ? "rent"
        : candidate.detailedCategory === "electricity"
          ? "electricity"
          : candidate.detailedCategory === "loan_emi"
            ? "loan_emi"
            : candidate.detailedCategory === "insurance"
              ? "insurance"
              : candidate.detailedCategory === "subscriptions"
                ? "subscriptions"
                : "other_essential",
    allocatedPaise: candidate.averageAmountPaise,
    paidPaise: 0,
    dueDateIso: candidate.estimatedNextDateIso,
    isRecurringMonthly: candidate.cadence === "monthly",
    recurrence: candidate.cadence === "quarterly" ? "quarterly" : "monthly",
    paymentAccountId: currentLedger.config.primarySalaryAccountId,
    payeeLabel: candidate.merchantDisplay,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const db = requireDb();
  const batch = writeBatch(db);
  batch.set(
    doc(db, "users", uid, "recurringBills", newOb.id),
    sanitizeForFirestore(newOb)
  );
  batch.set(
    doc(db, "users", uid, "recurringCandidates", candidate.id),
    sanitizeForFirestore({
      ...candidate,
      alreadyLinkedObligationId: newOb.id,
      status: "confirmed_obligation",
    })
  );
  await batch.commit();

  return {
    ...currentLedger,
    obligations: [...currentLedger.obligations, newOb],
  };
}

// ==================== SETTINGS CRUD OPERATIONS ====================

export async function saveUserProfileAndPreferences(
  authUid: string,
  profileUpdate: { displayName: string; city: string },
  preferences: UserPreferences,
  currentConfig: SalaryAndSavingsConfig
): Promise<SalaryAndSavingsConfig> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const nowIso = new Date().toISOString();
  const nextConfig: SalaryAndSavingsConfig = {
    ...currentConfig,
    userDisplayName: profileUpdate.displayName.trim() || currentConfig.userDisplayName,
    city: profileUpdate.city.trim() || currentConfig.city,
  };

  const batch = writeBatch(db);
  batch.set(
    doc(db, "users", uid),
    {
      uid,
      displayName: nextConfig.userDisplayName,
      onboardingCompleted: true,
      updatedAtIso: nowIso,
    },
    { merge: true }
  );
  batch.set(doc(db, "users", uid, "preferences", "main"), {
    ...preferences,
    updatedAtIso: nowIso,
  });
  batch.set(doc(db, "users", uid, "budgets", "active"), {
    ...nextConfig,
    updatedAtIso: nowIso,
  });

  await batch.commit();
  return nextConfig;
}

export async function upsertUserBankAccountInFirestore(
  authUid: string,
  account: BankAccount,
  allAccounts: BankAccount[],
  currentConfig: SalaryAndSavingsConfig
): Promise<{ accounts: BankAccount[]; config: SalaryAndSavingsConfig }> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const nowIso = new Date().toISOString();

  const normalizedAccounts = allAccounts.some((a) => a.id === account.id)
    ? allAccounts.map((a) => (a.id === account.id ? account : a))
    : [...allAccounts, account];

  // Enforce single primary salary account
  const finalAccounts = account.isPrimarySalary
    ? normalizedAccounts.map((a) => ({
        ...a,
        isPrimarySalary: a.id === account.id,
      }))
    : normalizedAccounts;

  const primaryId =
    finalAccounts.find((a) => a.isPrimarySalary)?.id ??
    currentConfig.primarySalaryAccountId;
  const nextConfig = { ...currentConfig, primarySalaryAccountId: primaryId };

  const batch = writeBatch(db);
  for (const acc of finalAccounts) {
    batch.set(doc(db, "users", uid, "accounts", acc.id), {
      ...acc,
      updatedAtIso: nowIso,
    });
  }
  batch.set(doc(db, "users", uid, "budgets", "active"), {
    ...nextConfig,
    updatedAtIso: nowIso,
  });
  await batch.commit();

  return { accounts: finalAccounts, config: nextConfig };
}

export async function deleteUserBankAccountFromFirestore(
  authUid: string,
  accountId: string
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "accounts", accountId));
}

export async function upsertUserCreditCardInFirestore(
  authUid: string,
  card: CreditCard
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await setDoc(doc(db, "users", uid, "cards", card.id), {
    cardKind: "credit",
    creditCard: card,
    maskedCardNumber: card.maskedCardNumber,
    updatedAtIso: new Date().toISOString(),
  } satisfies StoredCardDocument);
}

export async function deleteUserCreditCardFromFirestore(
  authUid: string,
  cardId: string
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "cards", cardId));
}

export async function upsertUserObligationInFirestore(
  authUid: string,
  obligation: EssentialObligation
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await setDoc(doc(db, "users", uid, "recurringBills", obligation.id), {
    ...obligation,
    updatedAtIso: new Date().toISOString(),
  });
}

export async function deleteUserObligationFromFirestore(
  authUid: string,
  obligationId: string
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "recurringBills", obligationId));
}

export async function upsertUserGoalInFirestore(
  authUid: string,
  goal: SavingsGoal
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await setDoc(doc(db, "users", uid, "goals", goal.id), {
    ...goal,
    updatedAtIso: new Date().toISOString(),
  });
}

export async function deleteUserGoalFromFirestore(
  authUid: string,
  goalId: string
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "goals", goalId));
}

// ==================== PHASE 3.5 INBOX & FINGUARD SHIELD OPERATIONS ====================

export async function ingestUserFinancialMessageInFirestore(params: {
  authUid: string;
  currentLedger: FinancialLedgerState;
  rawText: string;
  sourceHint?: InboxSourceKind;
  targetAccountId?: string;
}): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(params.authUid, params.authUid);
  const outcome = ingestFinancialMessageToLedger({
    state: params.currentLedger,
    rawText: params.rawText,
    sourceHint: params.sourceHint,
    targetAccountId: params.targetAccountId,
  });

  if (outcome.wasIdempotentReplay) {
    return outcome.nextState;
  }

  const db = requireDb();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  batch.set(
    doc(db, "users", uid, "financialInbox", outcome.inboxItem.id),
    sanitizeForFirestore(outcome.inboxItem)
  );

  if (outcome.createdEvidence) {
    batch.set(
      doc(db, "users", uid, "transactionEvidence", outcome.createdEvidence.id),
      sanitizeForFirestore(outcome.createdEvidence)
    );
  }

  if (outcome.createdAlert) {
    batch.set(
      doc(db, "users", uid, "securityAlerts", outcome.createdAlert.id),
      sanitizeForFirestore(outcome.createdAlert)
    );
  }

  if (outcome.inboxItem.linkedTransactionId) {
    const linkedTxn = outcome.nextState.transactions.find(
      (t) => t.id === outcome.inboxItem.linkedTransactionId
    );
    if (linkedTxn) {
      batch.set(
        doc(db, "users", uid, "transactions", linkedTxn.id),
        sanitizeForFirestore(linkedTxn)
      );
    }
  }

  if (outcome.inboxItem.candidateMatchTransactionId) {
    const candTxn = outcome.nextState.transactions.find(
      (t) => t.id === outcome.inboxItem.candidateMatchTransactionId
    );
    if (candTxn) {
      batch.set(
        doc(db, "users", uid, "transactions", candTxn.id),
        sanitizeForFirestore(candTxn)
      );
    }
  }

  for (const acc of outcome.nextState.accounts) {
    batch.set(
      doc(db, "users", uid, "accounts", acc.id),
      sanitizeForFirestore({ ...acc, updatedAtIso: nowIso })
    );
  }

  for (const ob of outcome.nextState.obligations) {
    batch.set(
      doc(db, "users", uid, "recurringBills", ob.id),
      sanitizeForFirestore({ ...ob, updatedAtIso: nowIso })
    );
  }

  await batch.commit();
  return outcome.nextState;
}

export async function confirmUserInboxCreditInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  inboxItemId: string,
  alreadyIncludedInOnboardingBalance = false
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = confirmPendingInboxCredit(currentLedger, inboxItemId, {
    alreadyIncludedInOnboardingBalance,
  });
  if (nextLedger === currentLedger) return currentLedger;

  const db = requireDb();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  const updatedItem = (nextLedger.inboxItems ?? []).find(
    (i) => i.id === inboxItemId
  );
  if (updatedItem) {
    batch.set(
      doc(db, "users", uid, "financialInbox", updatedItem.id),
      sanitizeForFirestore(updatedItem)
    );
    if (updatedItem.linkedTransactionId) {
      const createdTxn = nextLedger.transactions.find(
        (t) => t.id === updatedItem.linkedTransactionId
      );
      if (createdTxn) {
        batch.set(
          doc(db, "users", uid, "transactions", createdTxn.id),
          sanitizeForFirestore(createdTxn)
        );
        if (createdTxn.reconciledWithTransactionId) {
          const origTxn = nextLedger.transactions.find(
            (t) => t.id === createdTxn.reconciledWithTransactionId
          );
          if (origTxn) {
            batch.set(
              doc(db, "users", uid, "transactions", origTxn.id),
              sanitizeForFirestore(origTxn)
            );
          }
        }
      }
    }
  }

  batch.set(
    doc(db, "users", uid, "budgets", "active"),
    sanitizeForFirestore({ ...nextLedger.config, updatedAtIso: nowIso })
  );

  for (const acc of nextLedger.accounts) {
    batch.set(
      doc(db, "users", uid, "accounts", acc.id),
      sanitizeForFirestore({ ...acc, updatedAtIso: nowIso })
    );
  }

  for (const ob of nextLedger.obligations) {
    batch.set(
      doc(db, "users", uid, "recurringBills", ob.id),
      sanitizeForFirestore({ ...ob, updatedAtIso: nowIso })
    );
  }

  const newestAlert = nextLedger.securityAlerts?.[0];
  if (
    newestAlert &&
    newestAlert.category === "salary_received" &&
    !(currentLedger.securityAlerts ?? []).some((a) => a.id === newestAlert.id)
  ) {
    batch.set(
      doc(db, "users", uid, "securityAlerts", newestAlert.id),
      sanitizeForFirestore(newestAlert)
    );
  }

  await batch.commit();
  return nextLedger;
}

export async function dismissUserInboxItemInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  inboxItemId: string
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextInbox = (currentLedger.inboxItems ?? []).map((i) =>
    i.id === inboxItemId ? { ...i, resolutionStatus: "dismissed" as const } : i
  );
  const updated = nextInbox.find((i) => i.id === inboxItemId);
  if (updated) {
    const db = requireDb();
    await setDoc(
      doc(db, "users", uid, "financialInbox", inboxItemId),
      sanitizeForFirestore(updated),
      { merge: true }
    );
  }
  return { ...currentLedger, inboxItems: nextInbox };
}

export async function splitUserEvidenceInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  evidenceId: string
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextLedger = splitSupportingEvidenceToNewTransaction(
    currentLedger,
    evidenceId
  );
  if (nextLedger === currentLedger) return currentLedger;

  const db = requireDb();
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);

  const updatedEv = (nextLedger.transactionEvidence ?? []).find(
    (e) => e.id === evidenceId
  );
  if (updatedEv) {
    batch.set(
      doc(db, "users", uid, "transactionEvidence", updatedEv.id),
      sanitizeForFirestore(updatedEv)
    );
  }

  for (const txn of nextLedger.transactions.slice(0, 5)) {
    batch.set(
      doc(db, "users", uid, "transactions", txn.id),
      sanitizeForFirestore(txn)
    );
  }

  for (const acc of nextLedger.accounts) {
    batch.set(
      doc(db, "users", uid, "accounts", acc.id),
      sanitizeForFirestore({ ...acc, updatedAtIso: nowIso })
    );
  }

  await batch.commit();
  return nextLedger;
}

export async function saveUserSecurityPreferencesInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  prefs: SecurityPreferences
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const updated: SecurityPreferences = {
    ...prefs,
    updatedAtIso: new Date().toISOString(),
  };
  await setDoc(
    doc(db, "users", uid, "securityPreferences", "main"),
    sanitizeForFirestore(updated)
  );
  return { ...currentLedger, securityPreferences: updated };
}

export async function resolveUserSecurityAlertInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  alertId: string,
  status: "recognized_safe" | "marked_suspicious" | "dismissed"
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const nextAlerts = (currentLedger.securityAlerts ?? []).map((a) =>
    a.id === alertId ? { ...a, status } : a
  );
  const target = nextAlerts.find((a) => a.id === alertId);
  if (target) {
    const db = requireDb();
    await setDoc(
      doc(db, "users", uid, "securityAlerts", alertId),
      sanitizeForFirestore(target),
      { merge: true }
    );
  }
  return { ...currentLedger, securityAlerts: nextAlerts };
}

export async function updateUserConnectionInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  connectionId: FinancialConnectionId,
  patch: Parameters<typeof updateConnectionStatusInLedger>[2]
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const baseWithDefaults: FinancialLedgerState = {
    ...currentLedger,
    connections:
      currentLedger.connections && currentLedger.connections.length > 0
        ? currentLedger.connections
        : createDefaultFinancialConnections(),
  };
  const nextLedger = updateConnectionStatusInLedger(
    baseWithDefaults,
    connectionId,
    patch
  );
  const updatedRec = (nextLedger.connections ?? []).find(
    (c) => c.id === connectionId
  );
  if (updatedRec) {
    const db = requireDb();
    await setDoc(
      doc(db, "users", uid, "connections", connectionId),
      sanitizeForFirestore(updatedRec)
    );
  }
  return nextLedger;
}

export async function ingestUserAaPayloadInFirestore(params: {
  authUid: string;
  currentLedger: FinancialLedgerState;
  accounts: NormalizedAaAccountPayload[];
  isAuthoritativeBankFeed?: boolean;
}): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(params.authUid, params.authUid);
  const db = requireDb();
  const nowIso = new Date().toISOString();

  const { nextState } = ingestAccountAggregatorPayloadToLedger({
    state: params.currentLedger,
    accounts: params.accounts,
    isAuthoritativeBankFeed: params.isAuthoritativeBankFeed,
  });

  const batch = writeBatch(db);
  for (const item of (nextState.inboxItems ?? []).slice(0, 40)) {
    batch.set(
      doc(db, "users", uid, "financialInbox", item.id),
      sanitizeForFirestore(item)
    );
  }
  for (const ev of (nextState.transactionEvidence ?? []).slice(0, 40)) {
    batch.set(
      doc(db, "users", uid, "transactionEvidence", ev.id),
      sanitizeForFirestore(ev)
    );
  }
  for (const txn of nextState.transactions.slice(0, 40)) {
    batch.set(
      doc(db, "users", uid, "transactions", txn.id),
      sanitizeForFirestore({ ...txn, updatedAtIso: nowIso })
    );
  }
  for (const acc of nextState.accounts) {
    batch.set(
      doc(db, "users", uid, "accounts", acc.id),
      sanitizeForFirestore({ ...acc, updatedAtIso: nowIso })
    );
  }
  await batch.commit();
  return nextState;
}

export async function deleteUserImportedDataBySourceInFirestore(
  authUid: string,
  currentLedger: FinancialLedgerState,
  sourceKind: InboxSourceKind
): Promise<FinancialLedgerState> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const nextLedger = deleteImportedDataBySourceInLedger(
    currentLedger,
    sourceKind
  );
  const remainingTxnIds = new Set(nextLedger.transactions.map((t) => t.id));
  const remainingInboxIds = new Set(
    (nextLedger.inboxItems ?? []).map((i) => i.id)
  );
  const remainingEvIds = new Set(
    (nextLedger.transactionEvidence ?? []).map((e) => e.id)
  );

  const batch = writeBatch(db);
  for (const t of currentLedger.transactions) {
    if (!remainingTxnIds.has(t.id)) {
      batch.delete(doc(db, "users", uid, "transactions", t.id));
    }
  }
  for (const i of currentLedger.inboxItems ?? []) {
    if (!remainingInboxIds.has(i.id)) {
      batch.delete(doc(db, "users", uid, "financialInbox", i.id));
    }
  }
  for (const e of currentLedger.transactionEvidence ?? []) {
    if (!remainingEvIds.has(e.id)) {
      batch.delete(doc(db, "users", uid, "transactionEvidence", e.id));
    }
  }
  for (const acc of nextLedger.accounts) {
    batch.set(
      doc(db, "users", uid, "accounts", acc.id),
      sanitizeForFirestore(acc)
    );
  }
  await batch.commit();
  return nextLedger;
}

export async function upsertUserFcmDeviceInFirestore(
  authUid: string,
  device: FcmRegisteredDevice
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const nowIso = new Date().toISOString();
  await setDoc(
    doc(db, "users", uid, "fcmDevices", device.deviceId),
    sanitizeForFirestore({
      ...device,
      updatedAtIso: nowIso,
      lastSeenAtIso: nowIso,
    }),
    { merge: true }
  );
}

export async function deleteUserFcmDeviceFromFirestore(
  authUid: string,
  deviceId: string
): Promise<void> {
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  await deleteDoc(doc(db, "users", uid, "fcmDevices", deviceId));
}

export async function upsertUserNotificationsInFirestore(
  authUid: string,
  items: FinGuardNotificationItem[]
): Promise<void> {
  if (items.length === 0) return;
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const batch = writeBatch(db);
  for (const item of items.slice(0, 50)) {
    batch.set(
      doc(db, "users", uid, "notifications", item.id),
      sanitizeForFirestore(item),
      { merge: true }
    );
  }
  await batch.commit();
}

export async function markUserNotificationsReadInFirestore(
  authUid: string,
  notificationIds: string[]
): Promise<string> {
  const nowIso = new Date().toISOString();
  if (notificationIds.length === 0) return nowIso;
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const batch = writeBatch(db);
  for (const id of notificationIds.slice(0, 100)) {
    batch.set(
      doc(db, "users", uid, "notifications", id),
      { readAtIso: nowIso, updatedAtIso: nowIso },
      { merge: true }
    );
  }
  await batch.commit();
  return nowIso;
}

export async function clearUserNotificationsInFirestore(
  authUid: string,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;
  const uid = assertOwnerUid(authUid, authUid);
  const db = requireDb();
  const batch = writeBatch(db);
  for (const id of notificationIds.slice(0, 100)) {
    batch.delete(doc(db, "users", uid, "notifications", id));
  }
  await batch.commit();
}
