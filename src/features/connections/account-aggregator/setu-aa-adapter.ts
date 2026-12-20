import "server-only";
import { rupeesToPaise } from "@/features/finance/currency";
import type {
  AaSupportedInstitution,
  NormalizedAaAccountPayload,
} from "@/features/connections/types";
import { withRequestTimeout } from "@/lib/security/api-protection";

export const AA_SUPPORTED_FIPS: AaSupportedInstitution[] = [
  {
    fipId: "HDFC-FIP",
    name: "HDFC Bank",
    shortCode: "HDFC",
    supportedAccountTypes: ["SAVINGS", "CURRENT"],
    sandboxSupported: true,
  },
  {
    fipId: "SBI-FIP",
    name: "State Bank of India",
    shortCode: "SBI",
    supportedAccountTypes: ["SAVINGS", "CURRENT"],
    sandboxSupported: true,
  },
  {
    fipId: "ICICI-FIP",
    name: "ICICI Bank",
    shortCode: "ICICI",
    supportedAccountTypes: ["SAVINGS", "CURRENT"],
    sandboxSupported: true,
  },
  {
    fipId: "AXIS-FIP",
    name: "Axis Bank",
    shortCode: "AXIS",
    supportedAccountTypes: ["SAVINGS", "CURRENT"],
    sandboxSupported: true,
  },
  {
    fipId: "KOTAK-FIP",
    name: "Kotak Mahindra Bank",
    shortCode: "KOTAK",
    supportedAccountTypes: ["SAVINGS", "CURRENT"],
    sandboxSupported: true,
  },
];

export type AaExecutionMode =
  | "setu_sandbox_api"
  | "sandbox_fixture_simulation";

export interface AaConsentState {
  consentId: string;
  status: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED";
  executionMode: AaExecutionMode;
  approvalUrl?: string;
  createdAtIso: string;
  expiresAtIso: string;
  selectedFipIds: string[];
}

export interface AccountAggregatorProviderAdapter {
  readonly providerName: string;
  getExecutionMode(): AaExecutionMode;
  createConsent(params: {
    customerVua: string;
    selectedFipIds: string[];
    redirectUrl: string;
  }): Promise<AaConsentState>;
  getConsentStatus(consentId: string): Promise<AaConsentState | null>;
  approveSimulatedConsent(consentId: string): Promise<AaConsentState>;
  fetchNormalizedFiAccounts(
    consentId: string
  ): Promise<{
    executionMode: AaExecutionMode;
    isAuthoritativeBankFeed: boolean;
    accounts: NormalizedAaAccountPayload[];
  }>;
  revokeConsent(consentId: string): Promise<AaConsentState>;
}

const globalForAaSandbox = globalThis as typeof globalThis & {
  __finguardAaConsents?: Map<string, AaConsentState>;
};

function getConsentMap(): Map<string, AaConsentState> {
  if (!globalForAaSandbox.__finguardAaConsents) {
    globalForAaSandbox.__finguardAaConsents = new Map();
  }
  return globalForAaSandbox.__finguardAaConsents;
}

export function getSetuAaConfigurationStatus(): {
  hasLiveSandboxCredentials: boolean;
  baseUrl: string;
  missingEnvVars: string[];
} {
  const clientId = process.env.SETU_AA_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.SETU_AA_CLIENT_SECRET?.trim() ?? "";
  const baseUrl =
    process.env.SETU_AA_BASE_URL?.trim() || "https://fiu-sandbox.setu.co/v2";

  const missingEnvVars: string[] = [];
  if (!clientId) missingEnvVars.push("SETU_AA_CLIENT_ID");
  if (!clientSecret) missingEnvVars.push("SETU_AA_CLIENT_SECRET");

  return {
    hasLiveSandboxCredentials: missingEnvVars.length === 0,
    baseUrl,
    missingEnvVars,
  };
}

/**
 * Synthetic ReBIT AA v2 multi-bank deposit fixtures clearly labeled as Sandbox Simulations.
 * Includes matching UTR `635413309911` (`₹450` Swiggy) so multi-source corroboration across
 * AA + SMS + Email + UPI Notification + Receipt merges cleanly into ONE canonical transaction!
 */
function buildSyntheticSandboxFiAccounts(
  selectedFipIds: string[]
): NormalizedAaAccountPayload[] {
  const wanted = new Set(
    selectedFipIds.length > 0 ? selectedFipIds : ["HDFC-FIP", "SBI-FIP"]
  );
  const accounts: NormalizedAaAccountPayload[] = [];

  if (wanted.has("HDFC-FIP")) {
    accounts.push({
      fipId: "HDFC-FIP",
      institutionName: "HDFC Bank",
      maskedAccountNumber: "•••• 4821",
      accountType: "SAVINGS",
      currentBalancePaise: rupeesToPaise(99_550),
      balanceAsOfIso: "2026-12-20T14:00:00+05:30",
      transactions: [
        {
          txnId: "AA-HDFC-SWIGGY-450",
          utrOrRef: "635413309911",
          fipId: "HDFC-FIP",
          institutionName: "HDFC Bank",
          maskedAccountNumber: "4821",
          transactionDateIso: "2026-12-20",
          transactionTime: "13:30:05",
          hasExplicitTime: true,
          valueDateIso: "2026-12-20",
          amountPaise: rupeesToPaise(450),
          direction: "debit",
          mode: "UPI",
          narration: "UPI/DR/635413309911/SWIGGY/ICIC/swiggy@icici",
          runningBalancePaise: rupeesToPaise(99_550),
        },
        {
          txnId: "AA-HDFC-METRO-180",
          utrOrRef: "635309120044",
          fipId: "HDFC-FIP",
          institutionName: "HDFC Bank",
          maskedAccountNumber: "4821",
          transactionDateIso: "2026-12-19",
          transactionTime: "09:12:00",
          hasExplicitTime: true,
          valueDateIso: "2026-12-19",
          amountPaise: rupeesToPaise(180),
          direction: "debit",
          mode: "UPI",
          narration: "UPI/DR/635309120044/NAMMA METRO BMRCL/SBIN",
          runningBalancePaise: rupeesToPaise(100_000),
        },
      ],
    });
  }

  if (wanted.has("SBI-FIP")) {
    accounts.push({
      fipId: "SBI-FIP",
      institutionName: "State Bank of India",
      maskedAccountNumber: "•••• 1104",
      accountType: "SAVINGS",
      currentBalancePaise: rupeesToPaise(20_000),
      balanceAsOfIso: "2026-12-20T14:00:00+05:30",
      transactions: [
        {
          txnId: "AA-SBI-INT-310",
          utrOrRef: "SBININT2026Q4",
          fipId: "SBI-FIP",
          institutionName: "State Bank of India",
          maskedAccountNumber: "1104",
          transactionDateIso: "2026-12-15",
          hasExplicitTime: false,
          valueDateIso: "2026-12-15",
          amountPaise: rupeesToPaise(310),
          direction: "credit",
          mode: "OTHERS",
          narration: "QUARTERLY SAVINGS INTEREST CREDIT",
          runningBalancePaise: rupeesToPaise(20_000),
        },
      ],
    });
  }

  if (wanted.has("ICICI-FIP")) {
    accounts.push({
      fipId: "ICICI-FIP",
      institutionName: "ICICI Bank",
      maskedAccountNumber: "•••• 7390",
      accountType: "SAVINGS",
      currentBalancePaise: rupeesToPaise(30_000),
      balanceAsOfIso: "2026-12-20T14:00:00+05:30",
      transactions: [],
    });
  }

  return accounts;
}

export class SetuAccountAggregatorAdapter
  implements AccountAggregatorProviderAdapter
{
  readonly providerName = "Setu Account Aggregator v2";

  getExecutionMode(): AaExecutionMode {
    return getSetuAaConfigurationStatus().hasLiveSandboxCredentials
      ? "setu_sandbox_api"
      : "sandbox_fixture_simulation";
  }

  private getSetuHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-client-id": process.env.SETU_AA_CLIENT_ID?.trim() ?? "",
      "x-client-secret": process.env.SETU_AA_CLIENT_SECRET?.trim() ?? "",
    };
    const prodId = process.env.SETU_AA_PRODUCT_INSTANCE_ID?.trim();
    if (prodId) {
      headers["x-product-instance-id"] = prodId;
    }
    return headers;
  }

  async createConsent(params: {
    customerVua: string;
    selectedFipIds: string[];
    redirectUrl: string;
  }): Promise<AaConsentState> {
    const cfg = getSetuAaConfigurationStatus();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 90 * 86_400_000).toISOString();

    if (cfg.hasLiveSandboxCredentials) {
      const dataRangeFrom = new Date(
        now.getTime() - 90 * 86_400_000
      ).toISOString();

      const res = await withRequestTimeout(
        fetch(`${cfg.baseUrl.replace(/\/$/, "")}/consents`, {
          method: "POST",
          headers: this.getSetuHeaders(),
          body: JSON.stringify({
            consentDuration: { unit: "MONTH", value: "3" },
            vua: params.customerVua,
            dataRange: { from: dataRangeFrom, to: now.toISOString() },
            context: [],
            redirectUrl: params.redirectUrl,
          }),
        }),
        20_000
      );

      if (!res.ok) {
        throw new Error(
          `Setu AA sandbox consent creation failed (HTTP ${res.status}).`
        );
      }

      const data = (await res.json()) as {
        id: string;
        status?: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED";
        url?: string;
      };

      const state: AaConsentState = {
        consentId: data.id,
        status: data.status ?? "PENDING",
        executionMode: "setu_sandbox_api",
        approvalUrl: data.url,
        createdAtIso: now.toISOString(),
        expiresAtIso: expiresAt,
        selectedFipIds: params.selectedFipIds,
      };
      getConsentMap().set(state.consentId, state);
      return state;
    }

    // Clearly labeled Sandbox Simulation when Setu API credentials are not configured
    const simId = `sim-aa-consent-${Date.now().toString(36)}`;
    const simState: AaConsentState = {
      consentId: simId,
      status: "PENDING",
      executionMode: "sandbox_fixture_simulation",
      createdAtIso: now.toISOString(),
      expiresAtIso: expiresAt,
      selectedFipIds: params.selectedFipIds,
    };
    getConsentMap().set(simId, simState);
    return simState;
  }

  async getConsentStatus(consentId: string): Promise<AaConsentState | null> {
    const local = getConsentMap().get(consentId);
    const cfg = getSetuAaConfigurationStatus();

    if (cfg.hasLiveSandboxCredentials && (!local || local.executionMode === "setu_sandbox_api")) {
      const res = await withRequestTimeout(
        fetch(
          `${cfg.baseUrl.replace(/\/$/, "")}/consents/${encodeURIComponent(consentId)}`,
          { headers: this.getSetuHeaders() }
        ),
        15_000
      );
      if (!res.ok) return local ?? null;
      const data = (await res.json()) as {
        id: string;
        status: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED";
        url?: string;
      };
      const next: AaConsentState = {
        consentId: data.id,
        status: data.status,
        executionMode: "setu_sandbox_api",
        approvalUrl: data.url,
        createdAtIso: local?.createdAtIso ?? new Date().toISOString(),
        expiresAtIso:
          local?.expiresAtIso ??
          new Date(Date.now() + 90 * 86_400_000).toISOString(),
        selectedFipIds: local?.selectedFipIds ?? ["HDFC-FIP"],
      };
      getConsentMap().set(consentId, next);
      return next;
    }

    if (local && new Date(local.expiresAtIso).getTime() < Date.now()) {
      const expired = { ...local, status: "EXPIRED" as const };
      getConsentMap().set(consentId, expired);
      return expired;
    }

    return local ?? null;
  }

  async approveSimulatedConsent(consentId: string): Promise<AaConsentState> {
    const existing = getConsentMap().get(consentId);
    if (!existing) {
      throw new Error("AA consent record not found.");
    }
    if (existing.status === "REVOKED" || existing.status === "EXPIRED") {
      throw new Error(`Cannot approve a ${existing.status.toLowerCase()} consent.`);
    }
    const updated: AaConsentState = {
      ...existing,
      status: "ACTIVE",
    };
    getConsentMap().set(consentId, updated);
    return updated;
  }

  async fetchNormalizedFiAccounts(consentId: string): Promise<{
    executionMode: AaExecutionMode;
    isAuthoritativeBankFeed: boolean;
    accounts: NormalizedAaAccountPayload[];
  }> {
    const status = await this.getConsentStatus(consentId);
    if (!status) {
      throw new Error("Account Aggregator consent not found.");
    }
    if (status.status !== "ACTIVE") {
      const err = new Error(
        `Account Aggregator consent is ${status.status} — synchronization stopped.`
      );
      (err as Error & { code?: string }).code = "CONSENT_NOT_ACTIVE";
      throw err;
    }

    const cfg = getSetuAaConfigurationStatus();
    if (cfg.hasLiveSandboxCredentials && status.executionMode === "setu_sandbox_api") {
      const sessionRes = await withRequestTimeout(
        fetch(`${cfg.baseUrl.replace(/\/$/, "")}/sessions`, {
          method: "POST",
          headers: this.getSetuHeaders(),
          body: JSON.stringify({
            consentId,
            dataRange: {
              from: new Date(Date.now() - 60 * 86_400_000).toISOString(),
              to: new Date().toISOString(),
            },
            format: "json",
          }),
        }),
        20_000
      );

      if (!sessionRes.ok) {
        throw new Error(
          `Setu AA data session request failed (HTTP ${sessionRes.status}).`
        );
      }

      const sessionData = (await sessionRes.json()) as {
        id: string;
        Payload?: Array<{
          fipID?: string;
          data?: Array<{
            maskedAccNumber?: string;
            decryptedFI?: {
              account?: {
                type?: string;
                summary?: { currentBalance?: string; balanceDateTime?: string };
                transactions?: {
                  transaction?: Array<{
                    txnId?: string;
                    reference?: string;
                    amount?: string;
                    type?: string;
                    mode?: string;
                    narration?: string;
                    currentBalance?: string;
                    transactionTimestamp?: string;
                    valueDate?: string;
                  }>;
                };
              };
            };
          }>;
        }>;
      };

      const normalized: NormalizedAaAccountPayload[] = [];
      for (const fipBlock of sessionData.Payload ?? []) {
        const fipId = fipBlock.fipID ?? "BANK-FIP";
        const inst =
          AA_SUPPORTED_FIPS.find((f) => f.fipId === fipId)?.name ?? fipId;
        for (const item of fipBlock.data ?? []) {
          const acc = item.decryptedFI?.account;
          if (!acc) continue;
          const balRupees = Number(acc.summary?.currentBalance ?? 0);
          const txns = (acc.transactions?.transaction ?? []).map((t, idx) => {
            const ts = t.transactionTimestamp ?? "";
            const dateIso = ts.slice(0, 10) || t.valueDate || "2026-12-20";
            const timePart = ts.includes("T") ? ts.slice(11, 19) : undefined;
            return {
              txnId: t.txnId || `${consentId}-${idx}`,
              utrOrRef: t.reference,
              fipId,
              institutionName: inst,
              maskedAccountNumber: item.maskedAccNumber ?? "XXXX",
              transactionDateIso: dateIso,
              transactionTime: timePart,
              hasExplicitTime: Boolean(timePart),
              valueDateIso: t.valueDate,
              amountPaise: Math.round(Number(t.amount ?? 0) * 100),
              direction:
                String(t.type).toUpperCase() === "CREDIT"
                  ? ("credit" as const)
                  : ("debit" as const),
              mode: t.mode ?? "UPI",
              narration: t.narration ?? "AA Transaction",
              runningBalancePaise: t.currentBalance
                ? Math.round(Number(t.currentBalance) * 100)
                : undefined,
            };
          });

          normalized.push({
            fipId,
            institutionName: inst,
            maskedAccountNumber: item.maskedAccNumber ?? "•••• 0000",
            accountType:
              String(acc.type).toUpperCase() === "CURRENT"
                ? "CURRENT"
                : "SAVINGS",
            currentBalancePaise: Math.round(balRupees * 100),
            balanceAsOfIso:
              acc.summary?.balanceDateTime ?? new Date().toISOString(),
            transactions: txns,
          });
        }
      }

      return {
        executionMode: "setu_sandbox_api",
        // Setu sandbox is still sandbox, never mislabeled as live production banking!
        isAuthoritativeBankFeed: false,
        accounts: normalized,
      };
    }

    // Synthetic Sandbox Fixture Simulation — NEVER marked as live authoritative bank_confirmed!
    return {
      executionMode: "sandbox_fixture_simulation",
      isAuthoritativeBankFeed: false,
      accounts: buildSyntheticSandboxFiAccounts(status.selectedFipIds),
    };
  }

  async revokeConsent(consentId: string): Promise<AaConsentState> {
    const existing = getConsentMap().get(consentId);
    const cfg = getSetuAaConfigurationStatus();

    if (cfg.hasLiveSandboxCredentials && existing?.executionMode === "setu_sandbox_api") {
      await withRequestTimeout(
        fetch(
          `${cfg.baseUrl.replace(/\/$/, "")}/consents/${encodeURIComponent(consentId)}/revoke`,
          { method: "POST", headers: this.getSetuHeaders() }
        ),
        12_000
      ).catch(() => {});
    }

    const revoked: AaConsentState = {
      consentId,
      status: "REVOKED",
      executionMode: existing?.executionMode ?? this.getExecutionMode(),
      createdAtIso: existing?.createdAtIso ?? new Date().toISOString(),
      expiresAtIso: existing?.expiresAtIso ?? new Date().toISOString(),
      selectedFipIds: existing?.selectedFipIds ?? [],
    };
    getConsentMap().set(consentId, revoked);
    return revoked;
  }
}

export const defaultAaAdapter = new SetuAccountAggregatorAdapter();
