import Papa from "papaparse";
import { assertIntegerPaise, type Paise } from "@/features/finance/currency";
import type {
  EssentialObligation,
  MerchantMemoryRule,
  TransactionExecutionStatus,
  TransactionImportSource,
} from "@/features/finance/types";
import type {
  ParsedStatementResult,
  SkippedMalformedRow,
  StagedImportTransaction,
  StatementReconciliationCheck,
} from "../types";
import { categorizeTransactionDeterministic } from "./categorizer";
import {
  extractMerchantAndReferences,
  inferPaymentModeFromEvidence,
} from "./merchant-normalization";

const MONTH_LOOKUP: Record<string, string> = {
  jan: "01",
  january: "01",
  feb: "02",
  february: "02",
  mar: "03",
  march: "03",
  apr: "04",
  april: "04",
  may: "05",
  jun: "06",
  june: "06",
  jul: "07",
  july: "07",
  aug: "08",
  august: "08",
  sep: "09",
  sept: "09",
  september: "09",
  oct: "10",
  october: "10",
  nov: "11",
  november: "11",
  dec: "12",
  december: "12",
};

export interface ParsedIndianDateTime {
  dateIso: string;
  timeStr?: string;
  hasExplicitTime: boolean;
}

function normalizeTwoDigitYear(yr: number): number {
  if (yr >= 100) return yr;
  return yr >= 70 ? 1900 + yr : 2000 + yr;
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (year < 1990 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

function parseOptionalTimeToken(rawRest: string): string | undefined {
  const trimmed = rawRest.trim();
  if (!trimmed) return undefined;

  const match = trimmed.match(
    /^T?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i
  );
  if (!match) return undefined;

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] ? Number(match[3]) : 0;
  const meridiem = match[4]?.toUpperCase();

  if (meridiem === "PM" && hours < 12) hours += 12;
  if (meridiem === "AM" && hours === 12) hours = 0;

  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59 || seconds < 0 || seconds > 59) {
    return undefined;
  }

  // Ignore synthetic midnight "00:00:00" when appended by spreadsheet exports unless explicitly AM/PM
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Parses Indian statement dates (`DD/MM/YYYY`, `DD-MM-YYYY`, `DD MMM YYYY`, `YYYY-MM-DD`)
 * and preserves date-only records WITHOUT inventing timestamps.
 */
export function parseIndianStatementDate(
  rawInput: string | undefined
): ParsedIndianDateTime | null {
  if (!rawInput) return null;
  const raw = rawInput.trim().replace(/^['"]|['"]$/g, "");
  if (!raw) return null;

  // 1. ISO YYYY-MM-DD (optionally with T time)
  const isoMatch = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(.*)$/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (!isValidYmd(year, month, day)) return null;
    const dateIso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const timeStr = parseOptionalTimeToken(isoMatch[4] ?? "");
    return {
      dateIso,
      timeStr,
      hasExplicitTime: Boolean(timeStr),
    };
  }

  // 2. DD/MM/YYYY or DD-MM-YYYY or DD.MM.YY
  const dmyNumeric = raw.match(
    /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})(.*)$/
  );
  if (dmyNumeric) {
    const day = Number(dmyNumeric[1]);
    const month = Number(dmyNumeric[2]);
    const year = normalizeTwoDigitYear(Number(dmyNumeric[3]));
    if (!isValidYmd(year, month, day)) return null;
    const dateIso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const timeStr = parseOptionalTimeToken(dmyNumeric[4] ?? "");
    return {
      dateIso,
      timeStr,
      hasExplicitTime: Boolean(timeStr),
    };
  }

  // 3. DD MMM YYYY or DD-MMM-YY (e.g. "19 Dec 2026", "05-Oct-26")
  const dmyText = raw.match(
    /^(\d{1,2})[\s\-/,]+([A-Za-z]{3,9})[\s\-/,]+(\d{2,4})(.*)$/
  );
  if (dmyText) {
    const day = Number(dmyText[1]);
    const monthStr = MONTH_LOOKUP[(dmyText[2] ?? "").toLowerCase()];
    const year = normalizeTwoDigitYear(Number(dmyText[3]));
    if (!monthStr) return null;
    const month = Number(monthStr);
    if (!isValidYmd(year, month, day)) return null;
    const dateIso = `${year}-${monthStr}-${String(day).padStart(2, "0")}`;
    const timeStr = parseOptionalTimeToken(dmyText[4] ?? "");
    return {
      dateIso,
      timeStr,
      hasExplicitTime: Boolean(timeStr),
    };
  }

  return null;
}

/**
 * Deterministically parses Indian Rupee formatted strings (`₹1,50,000.50`, `25,000.00 Dr`, `(500.00)`)
 * into exact integer paise using string decimal splitting (zero float rounding drift).
 */
export function parseIndianAmountCell(rawCell: string | undefined): {
  amountPaise: Paise;
  indicator?: "DR" | "CR";
  isNegativeSign: boolean;
} | null {
  if (rawCell === undefined || rawCell === null) return null;
  let text = String(rawCell).trim();
  if (!text || text === "-" || text === "--" || /^nil$/i.test(text)) {
    return null;
  }

  let indicator: "DR" | "CR" | undefined;
  if (/\b(dr|debit)\b\.?$/i.test(text) || /^dr\b/i.test(text)) {
    indicator = "DR";
  } else if (/\b(cr|credit)\b\.?$/i.test(text) || /^cr\b/i.test(text)) {
    indicator = "CR";
  }

  const isParenNegative = /^\(.*\)$/.test(text);
  text = text
    .replace(/[()]/g, "")
    .replace(/\b(inr|rs\.?|dr\.?|cr\.?|debit|credit)\b/gi, "")
    .replace(/[₹,\s]/g, "")
    .trim();

  if (!text) return null;

  const isNegativeSign = isParenNegative || text.startsWith("-");
  text = text.replace(/^[+-]/, "");

  if (!/^\d+(\.\d{1,4})?$/.test(text)) {
    return null;
  }

  const [wholePart = "0", fracPartRaw = ""] = text.split(".");
  const paddedFrac = (fracPartRaw + "00").slice(0, 2);
  const thirdDigit = fracPartRaw.length >= 3 ? Number(fracPartRaw[2]) : 0;

  const majorPaise = Number(wholePart) * 100 + Number(paddedFrac);
  const roundedPaise = thirdDigit >= 5 ? majorPaise + 1 : majorPaise;

  if (!Number.isSafeInteger(roundedPaise)) {
    return null;
  }

  return {
    amountPaise: assertIntegerPaise(roundedPaise, "parsedAmount"),
    indicator,
    isNegativeSign,
  };
}

interface ColumnMap {
  dateIdx: number;
  timeIdx?: number;
  valueDateIdx?: number;
  descriptionIdx: number;
  merchantIdx?: number;
  debitIdx?: number;
  creditIdx?: number;
  amountIdx?: number;
  drCrTypeIdx?: number;
  balanceIdx?: number;
  referenceIdx?: number;
  modeIdx?: number;
  currencyIdx?: number;
  statusIdx?: number;
}

function detectHeaderRowAndColumns(rows: string[][]): {
  headerRowIndex: number;
  columns: ColumnMap;
} | null {
  const maxScan = Math.min(rows.length, 30);

  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!row || row.length < 3) continue;

    const normalizedCells = row.map((c) =>
      String(c ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9\s/]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
    );

    let dateIdx = -1;
    let timeIdx: number | undefined;
    let valueDateIdx: number | undefined;
    let descriptionIdx = -1;
    let merchantIdx: number | undefined;
    let debitIdx: number | undefined;
    let creditIdx: number | undefined;
    let amountIdx: number | undefined;
    let drCrTypeIdx: number | undefined;
    let balanceIdx: number | undefined;
    let referenceIdx: number | undefined;
    let modeIdx: number | undefined;
    let currencyIdx: number | undefined;
    let statusIdx: number | undefined;

    for (let i = 0; i < normalizedCells.length; i++) {
      const h = normalizedCells[i]!;
      if (!h) continue;

      if (
        valueDateIdx === undefined &&
        /\b(value\s*dt|value\s*date|val\s*date)\b/.test(h)
      ) {
        valueDateIdx = i;
        continue;
      }
      if (
        dateIdx === -1 &&
        /\b(txn\s*date|tran\s*date|transaction\s*date|date|posting\s*date)\b/.test(
          h
        )
      ) {
        dateIdx = i;
        continue;
      }
      if (timeIdx === undefined && /\b(time|txn\s*time)\b/.test(h)) {
        timeIdx = i;
        continue;
      }
      if (
        merchantIdx === undefined &&
        /\b(merchant|payee|beneficiary|counterparty)\b/.test(h)
      ) {
        merchantIdx = i;
        continue;
      }
      if (
        descriptionIdx === -1 &&
        /\b(narration|description|particulars|remarks|details|transaction\s*details)\b/.test(
          h
        )
      ) {
        descriptionIdx = i;
        continue;
      }
      if (
        debitIdx === undefined &&
        /\b(withdrawal|debit|dr\s*amt|dr\s*amount|withdrawals|spent)\b/.test(h)
      ) {
        debitIdx = i;
        continue;
      }
      if (
        creditIdx === undefined &&
        /\b(deposit|credit|cr\s*amt|cr\s*amount|deposits|received)\b/.test(h)
      ) {
        creditIdx = i;
        continue;
      }
      if (
        drCrTypeIdx === undefined &&
        (/^(type|dr\s*cr|cr\s*dr|dr\/cr|cr\/dr|direction|indicator)$/.test(h) ||
          /\b(debit\s*credit|txn\s*type)\b/.test(h))
      ) {
        drCrTypeIdx = i;
        continue;
      }
      if (
        balanceIdx === undefined &&
        /\b(closing\s*balance|running\s*balance|balance|available\s*balance|bal)\b/.test(
          h
        )
      ) {
        balanceIdx = i;
        continue;
      }
      if (
        amountIdx === undefined &&
        /\b(amount|txn\s*amount|tran\s*amount|amt|value)\b/.test(h)
      ) {
        amountIdx = i;
        continue;
      }
      if (
        referenceIdx === undefined &&
        /\b(ref|reference|chq|cheque|utr|rrn|txn\s*id|transaction\s*id)\b/.test(
          h
        )
      ) {
        referenceIdx = i;
        continue;
      }
      if (
        modeIdx === undefined &&
        /\b(mode|payment\s*mode|payment\s*method|channel)\b/.test(h)
      ) {
        modeIdx = i;
        continue;
      }
      if (currencyIdx === undefined && /\b(currency|ccy)\b/.test(h)) {
        currencyIdx = i;
        continue;
      }
      if (statusIdx === undefined && /\b(status|state)\b/.test(h)) {
        statusIdx = i;
      }
    }

    if (descriptionIdx === -1 && merchantIdx !== undefined) {
      descriptionIdx = merchantIdx;
    }

    const hasAmountColumns =
      debitIdx !== undefined || creditIdx !== undefined || amountIdx !== undefined;

    if (dateIdx !== -1 && descriptionIdx !== -1 && hasAmountColumns) {
      return {
        headerRowIndex: r,
        columns: {
          dateIdx,
          timeIdx,
          valueDateIdx,
          descriptionIdx,
          merchantIdx,
          debitIdx,
          creditIdx,
          amountIdx,
          drCrTypeIdx,
          balanceIdx,
          referenceIdx,
          modeIdx,
          currencyIdx,
          statusIdx,
        },
      };
    }
  }

  return null;
}

function detectPreambleMetadata(rows: string[][], headerRowIdx: number): {
  institution?: string;
  maskedAccount?: string;
} {
  const preambleText = rows
    .slice(0, headerRowIdx)
    .map((r) => r.join(" "))
    .join("\n");

  let institution: string | undefined;
  if (/\bhdfc\s*bank\b/i.test(preambleText)) institution = "HDFC Bank";
  else if (/\bstate\s*bank\s*of\s*india\b|\bsbi\b/i.test(preambleText))
    institution = "State Bank of India";
  else if (/\bicici\s*bank\b/i.test(preambleText)) institution = "ICICI Bank";
  else if (/\baxis\s*bank\b/i.test(preambleText)) institution = "Axis Bank";
  else if (/\bkotak\b/i.test(preambleText)) institution = "Kotak Mahindra Bank";

  let maskedAccount: string | undefined;
  const acctMatch = preambleText.match(
    /(?:account|a\/c|card)\s*(?:no\.?|number)?[\s:*-]*(?:x+|\*+|•+)?(\d{4})\b/i
  );
  if (acctMatch?.[1]) {
    maskedAccount = `•••• ${acctMatch[1]}`;
  }

  return { institution, maskedAccount };
}

function parseExecutionStatus(raw: string | undefined, narration: string): TransactionExecutionStatus {
  const s = `${raw ?? ""} ${narration}`.toUpperCase();
  if (/\b(FAILED|DECLINED|REJECTED)\b/.test(s)) return "failed";
  if (/\b(REVERSED|CHARGEBACK)\b/.test(s)) return "reversed";
  if (/\b(PENDING|IN\s*PROGRESS|HOLD)\b/.test(s)) return "pending";
  return "completed";
}

export function verifyStatementReconciliation(
  rows: StagedImportTransaction[]
): StatementReconciliationCheck {
  const completedRows = rows.filter((r) => r.transactionStatus === "completed");
  let totalCreditsPaise: Paise = 0;
  let totalDebitsPaise: Paise = 0;

  for (const r of completedRows) {
    if (r.direction === "credit") totalCreditsPaise += r.amountPaise;
    else totalDebitsPaise += r.amountPaise;
  }

  const rowsWithBal = completedRows.filter(
    (r) => typeof r.runningBalancePaise === "number"
  );

  if (rowsWithBal.length < 2) {
    return {
      hasRunningBalances: false,
      totalCreditsPaise,
      totalDebitsPaise,
      isBalanced: true,
    };
  }

  // Determine chronological order (statements may be oldest-first or newest-first)
  const first = rowsWithBal[0]!;
  const last = rowsWithBal[rowsWithBal.length - 1]!;
  const isChronological = first.transactionDateIso <= last.transactionDateIso;

  const oldest = isChronological ? first : last;
  const newest = isChronological ? last : first;

  const oldestDelta =
    oldest.direction === "credit" ? oldest.amountPaise : -oldest.amountPaise;
  const inferredOpeningPaise = (oldest.runningBalancePaise ?? 0) - oldestDelta;
  const closingBalancePaise = newest.runningBalancePaise ?? 0;

  const expectedClosingBalancePaise =
    inferredOpeningPaise + totalCreditsPaise - totalDebitsPaise;
  const discrepancyPaise = Math.abs(
    closingBalancePaise - expectedClosingBalancePaise
  );
  // Allow up to ₹1 (100 paise) bank rounding tolerance
  const isBalanced = discrepancyPaise <= 100;

  return {
    hasRunningBalances: true,
    openingBalancePaise: inferredOpeningPaise,
    closingBalancePaise,
    totalCreditsPaise,
    totalDebitsPaise,
    expectedClosingBalancePaise,
    discrepancyPaise,
    isBalanced,
    warningMessage: isBalanced
      ? undefined
      : `Statement running balance discrepancy detected: expected closing balance differs from reported closing balance by ₹${(discrepancyPaise / 100).toLocaleString("en-IN")}. Some rows in the source file may have been omitted or out of order.`,
  };
}

/**
 * Parses a 2D array of tabular cells (from CSV or Excel XLSX) into normalized,
 * integer-paise StagedImportTransactions without mutating any ledger state.
 */
export function parseTabularStatementRows(params: {
  rawRows: string[][];
  fileName: string;
  importSource: Extract<TransactionImportSource, "csv" | "xlsx">;
  isCreditCardStatement?: boolean;
  merchantRules?: MerchantMemoryRule[];
  obligations?: EssentialObligation[];
  maxRows?: number;
}): ParsedStatementResult {
  const {
    rawRows,
    fileName,
    importSource,
    isCreditCardStatement = false,
    merchantRules = [],
    obligations = [],
    maxRows = 2_500,
  } = params;

  const headerInfo = detectHeaderRowAndColumns(rawRows);
  if (!headerInfo) {
    return {
      fileName,
      importSource,
      rows: [],
      skippedMalformedRows: [
        {
          rowNumber: 1,
          reason:
            "Could not locate required statement columns (Date, Narration/Description, and Withdrawal/Deposit/Amount).",
          rawPreview: (rawRows[0] ?? []).join(", ").slice(0, 120),
        },
      ],
      reconciliation: {
        hasRunningBalances: false,
        totalCreditsPaise: 0,
        totalDebitsPaise: 0,
        isBalanced: true,
      },
      extractionNotes: [
        "No valid transaction header row was detected. Verify the uploaded statement format.",
      ],
      usedGeminiMultimodal: false,
    };
  }

  const { headerRowIndex, columns } = headerInfo;
  const preamble = detectPreambleMetadata(rawRows, headerRowIndex);

  const stagedRows: StagedImportTransaction[] = [];
  const skippedMalformedRows: SkippedMalformedRow[] = [];
  const extractionNotes: string[] = [];

  const dataSlice = rawRows.slice(
    headerRowIndex + 1,
    headerRowIndex + 1 + maxRows
  );

  if (rawRows.length - (headerRowIndex + 1) > maxRows) {
    extractionNotes.push(
      `Statement exceeded ${maxRows} row safety cap; first ${maxRows} rows extracted.`
    );
  }

  for (let idx = 0; idx < dataSlice.length; idx++) {
    const row = dataSlice[idx]!;
    const sourceRowNumber = headerRowIndex + 2 + idx;

    const nonEmptyCells = row.filter((c) => String(c ?? "").trim().length > 0);
    if (nonEmptyCells.length === 0) continue;

    // Skip obvious summary / footer lines cleanly
    const joinedLine = nonEmptyCells.join(" ").trim();
    if (
      /^(?:\*+\s*end\s*of\s*statement|statement\s*summary|opening\s*balance|closing\s*balance|total\b|generated\s*on)/i.test(
        joinedLine
      ) &&
      !parseIndianStatementDate(row[columns.dateIdx])
    ) {
      continue;
    }

    const parsedDate = parseIndianStatementDate(row[columns.dateIdx]);
    if (!parsedDate) {
      skippedMalformedRows.push({
        rowNumber: sourceRowNumber,
        reason: "Invalid or missing transaction date",
        rawPreview: joinedLine.slice(0, 120),
      });
      continue;
    }

    // Separate optional time column
    let explicitTime = parsedDate.timeStr;
    let hasExplicitTime = parsedDate.hasExplicitTime;
    if (!hasExplicitTime && columns.timeIdx !== undefined) {
      const colTime = parseOptionalTimeToken(String(row[columns.timeIdx] ?? ""));
      if (colTime) {
        explicitTime = colTime;
        hasExplicitTime = true;
      }
    }

    const parsedValueDate =
      columns.valueDateIdx !== undefined
        ? parseIndianStatementDate(row[columns.valueDateIdx])?.dateIso
        : undefined;

    const rawNarration = String(row[columns.descriptionIdx] ?? "").trim();
    const rawExplicitMerchant =
      columns.merchantIdx !== undefined
        ? String(row[columns.merchantIdx] ?? "").trim()
        : undefined;

    if (!rawNarration && !rawExplicitMerchant) {
      skippedMalformedRows.push({
        rowNumber: sourceRowNumber,
        reason: "Missing transaction description/narration",
        rawPreview: joinedLine.slice(0, 120),
      });
      continue;
    }

    // Parse debit / credit / single amount deterministically
    let direction: "debit" | "credit" | null = null;
    let amountPaise: Paise = 0;

    const parsedDebit =
      columns.debitIdx !== undefined
        ? parseIndianAmountCell(row[columns.debitIdx])
        : null;
    const parsedCredit =
      columns.creditIdx !== undefined
        ? parseIndianAmountCell(row[columns.creditIdx])
        : null;

    if (parsedDebit && parsedDebit.amountPaise > 0 && (!parsedCredit || parsedCredit.amountPaise === 0)) {
      direction = "debit";
      amountPaise = parsedDebit.amountPaise;
    } else if (parsedCredit && parsedCredit.amountPaise > 0 && (!parsedDebit || parsedDebit.amountPaise === 0)) {
      direction = "credit";
      amountPaise = parsedCredit.amountPaise;
    } else if (columns.amountIdx !== undefined) {
      const singleAmt = parseIndianAmountCell(row[columns.amountIdx]);
      if (singleAmt && singleAmt.amountPaise > 0) {
        amountPaise = singleAmt.amountPaise;
        const typeRaw =
          columns.drCrTypeIdx !== undefined
            ? String(row[columns.drCrTypeIdx] ?? "").trim().toUpperCase()
            : "";

        if (typeRaw === "CR" || typeRaw === "CREDIT" || singleAmt.indicator === "CR") {
          direction = "credit";
        } else if (
          typeRaw === "DR" ||
          typeRaw === "DEBIT" ||
          singleAmt.indicator === "DR" ||
          singleAmt.isNegativeSign
        ) {
          direction = "debit";
        } else {
          // For credit card statements without indicator, positive charges are debits unless "CR"/"REFUND"/"PAYMENT RECEIVED"
          direction = /\b(payment\s*received|refund|cashback|cr)\b/i.test(
            rawNarration
          )
            ? "credit"
            : "debit";
        }
      }
    }

    if (!direction || amountPaise <= 0) {
      skippedMalformedRows.push({
        rowNumber: sourceRowNumber,
        reason: "Missing, zero, or unparseable monetary amount",
        rawPreview: joinedLine.slice(0, 120),
      });
      continue;
    }

    const parsedRunningBal =
      columns.balanceIdx !== undefined
        ? parseIndianAmountCell(row[columns.balanceIdx])
        : null;
    const runningBalancePaise =
      parsedRunningBal !== null
        ? parsedRunningBal.isNegativeSign
          ? -parsedRunningBal.amountPaise
          : parsedRunningBal.amountPaise
        : undefined;

    const explicitRefRaw =
      columns.referenceIdx !== undefined
        ? String(row[columns.referenceIdx] ?? "")
            .trim()
            .replace(/^0+$/, "")
        : "";

    const extracted = extractMerchantAndReferences(
      rawExplicitMerchant,
      rawNarration
    );

    const transactionReference =
      explicitRefRaw.length >= 4
        ? explicitRefRaw
        : extracted.inferredReference;

    const currency =
      columns.currencyIdx !== undefined &&
      String(row[columns.currencyIdx] ?? "").trim()
        ? String(row[columns.currencyIdx] ?? "").trim().toUpperCase()
        : "INR";

    const explicitModeRaw =
      columns.modeIdx !== undefined
        ? String(row[columns.modeIdx] ?? "").trim()
        : undefined;

    const { paymentMode, counterpartyKind } = inferPaymentModeFromEvidence(
      explicitModeRaw,
      rawNarration || extracted.merchantDisplay,
      currency,
      isCreditCardStatement
    );

    const statusRaw =
      columns.statusIdx !== undefined
        ? String(row[columns.statusIdx] ?? "").trim()
        : undefined;
    const transactionStatus = parseExecutionStatus(statusRaw, rawNarration);

    const cat = categorizeTransactionDeterministic({
      merchant: extracted.merchantDisplay,
      normalizedMerchant: extracted.normalizedMerchant,
      description: rawNarration || extracted.merchantDisplay,
      direction,
      amountPaise,
      paymentMode,
      merchantRules,
      obligations,
    });

    stagedRows.push({
      stagingId: `stg-row-${sourceRowNumber}-${idx}`,
      includeInImport: transactionStatus === "completed",
      sourceRowOrPage: `Row ${sourceRowNumber}`,
      transactionDateIso: parsedDate.dateIso,
      transactionTime: explicitTime,
      hasExplicitTime,
      valueDateIso: parsedValueDate,
      bankName: preamble.institution,
      maskedAccountIdentifier: preamble.maskedAccount,
      merchant: extracted.merchantDisplay,
      normalizedMerchant: extracted.normalizedMerchant,
      description: rawNarration || extracted.merchantDisplay,
      direction,
      amountPaise,
      runningBalancePaise,
      transactionReference,
      upiReference: extracted.upiReference,
      paymentMode,
      counterpartyKind,
      currency,
      transactionStatus,
      kind: cat.kind,
      detailedCategory: cat.detailedCategory,
      spendingPurpose: cat.spendingPurpose,
      linkedObligationId: cat.linkedObligationId,
      extractionConfidence: 0.98,
      categorizationConfidence: cat.confidence,
      categorizationSource: cat.source,
      duplicateStatus: "unique",
      riskScore: 0,
      riskTier: "low",
      riskFactors: [],
    });
  }

  const reconciliation = verifyStatementReconciliation(stagedRows);

  return {
    fileName,
    importSource,
    detectedInstitution: preamble.institution,
    detectedMaskedAccount: preamble.maskedAccount,
    rows: stagedRows,
    skippedMalformedRows,
    reconciliation,
    extractionNotes,
    usedGeminiMultimodal: false,
  };
}

/**
 * Deterministic CSV statement parser powered by PapaParse.
 */
export function parseCsvStatementText(params: {
  csvText: string;
  fileName: string;
  isCreditCardStatement?: boolean;
  merchantRules?: MerchantMemoryRule[];
  obligations?: EssentialObligation[];
}): ParsedStatementResult {
  const cleanText = params.csvText.replace(/^\uFEFF/, ""); // Strip UTF-8 BOM
  const parsed = Papa.parse<string[]>(cleanText, {
    skipEmptyLines: false,
  });

  return parseTabularStatementRows({
    rawRows: parsed.data,
    fileName: params.fileName,
    importSource: "csv",
    isCreditCardStatement: params.isCreditCardStatement,
    merchantRules: params.merchantRules,
    obligations: params.obligations,
  });
}
