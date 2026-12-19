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
  applyPayObligationRemaining,
  applySalaryAndBudgetUpdate,
  applyTransactionRiskDecision,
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
  LoanSummary,
  SalaryAndSavingsConfig,
  SavingsGoal,
  Transaction,
  UserPreferences,
} from "@/features/finance/types";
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

  const hasAnyFinancialData =
    accounts.some((a) => a.accountType !== "cash_wallet") ||
    obligations.length > 0 ||
    creditCards.length > 0 ||
    loans.length > 0 ||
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
  decision: "confirmed_safe" | "marked_suspicious"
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
    await setDoc(
      doc(db, "users", uid, "transactions", transactionId),
      {
        ...updatedTxn,
        updatedAtIso: new Date().toISOString(),
      },
      { merge: true }
    );
  }
  return nextLedger;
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
