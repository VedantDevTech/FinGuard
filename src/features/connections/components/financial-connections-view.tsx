"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ExternalLink,
  FileUp,
  Link2,
  Link2Off,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AuthProfile } from "@/features/auth/auth-context";
import { SalaryBudgetEditorModal } from "@/features/budget-salary/components/salary-budget-editor-modal";
import {
  createDefaultFinancialConnections,
  DIRECT_BANK_CONNECTOR_CATALOG,
} from "@/features/connections/direct-bank/bank-connector";
import type {
  ConnectionDisplayMode,
  FinancialConnectionId,
  FinancialConnectionRecord,
  NormalizedAaAccountPayload,
} from "@/features/connections/types";
import { formatINR } from "@/features/finance/currency";
import { calculateSafeToSpend } from "@/features/finance/engine/safe-to-spend";
import type {
  AddTransactionInput,
  SalaryBudgetUpdateInput,
} from "@/features/finance/schemas";
import type { FinancialLedgerState } from "@/features/finance/types";
import type { InboxSourceKind } from "@/features/inbox/types";
import { AddTransactionModal } from "@/features/transactions/components/add-transaction-modal";

interface FinancialConnectionsViewProps {
  workspaceMode: "demo" | "personal";
  ledger: FinancialLedgerState;
  userProfile?: AuthProfile | null;
  getAuthToken?: () => Promise<string | null>;
  onSignOut?: () => void;
  onResetDemo?: () => void;
  onAddTransaction: (input: AddTransactionInput) => void | Promise<void>;
  onUpdateSalaryAndBudget: (
    update: SalaryBudgetUpdateInput
  ) => void | Promise<void>;
  onIngestAaPayload: (
    accounts: NormalizedAaAccountPayload[],
    isAuthoritativeBankFeed?: boolean
  ) => void | Promise<void>;
  onIngestMessageText: (
    rawText: string,
    sourceHint: InboxSourceKind
  ) => void | Promise<void>;
  onUpdateConnection: (
    connectionId: FinancialConnectionId,
    patch: Partial<{
      mode: ConnectionDisplayMode;
      lastSyncAtIso?: string;
      importedTransactionCount?: number;
      lastError?: string;
      aaConsentId?: string;
      aaConsentStatus?: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED";
      aaConsentExpiresAtIso?: string;
      gmailConnectedEmail?: string;
    }>
  ) => void | Promise<void>;
  onDeleteImportedBySource: (sourceKind: InboxSourceKind) => void | Promise<void>;
}

const MODE_BADGE_MAP: Record<
  ConnectionDisplayMode,
  {
    label: string;
    variant: "emerald" | "ai" | "navy" | "amber" | "muted";
  }
> = {
  live: { label: "Live", variant: "emerald" },
  sandbox: { label: "Sandbox", variant: "ai" },
  manual: { label: "Manual", variant: "navy" },
  disconnected: { label: "Disconnected", variant: "amber" },
  coming_soon: { label: "Coming Soon", variant: "muted" },
};

const MONTH_NAMES: Record<string, string> = {
  "01": "Jan",
  "02": "Feb",
  "03": "Mar",
  "04": "Apr",
  "05": "May",
  "06": "Jun",
  "07": "Jul",
  "08": "Aug",
  "09": "Sep",
  "10": "Oct",
  "11": "Nov",
  "12": "Dec",
};

export function FinancialConnectionsView({
  workspaceMode,
  ledger,
  userProfile,
  getAuthToken,
  onSignOut,
  onResetDemo,
  onAddTransaction,
  onUpdateSalaryAndBudget,
  onIngestAaPayload,
  onIngestMessageText,
  onUpdateConnection,
  onDeleteImportedBySource,
}: FinancialConnectionsViewProps) {
  const [addTxnOpen, setAddTxnOpen] = useState(false);
  const [budgetEditorOpen, setBudgetEditorOpen] = useState(false);

  const [busyConnId, setBusyConnId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    tone: "success" | "info" | "error";
    text: string;
  } | null>(null);

  const [gmailReadiness, setGmailReadiness] = useState<{
    configured: boolean;
    missingEnvVars: string[];
    redirectUri: string;
    connected: boolean;
    connectedEmail?: string;
  } | null>(null);

  const [aaRuntimeInfo, setAaRuntimeInfo] = useState<{
    executionMode: string;
    hasLiveSandboxCredentials: boolean;
  } | null>(null);

  const connections: FinancialConnectionRecord[] = useMemo(() => {
    const base =
      ledger.connections && ledger.connections.length > 0
        ? ledger.connections
        : createDefaultFinancialConnections();

    // Compute live imported record counts per source dynamically
    return base.map((conn) => {
      if (!conn.sourceKind) return conn;
      const evCount = (ledger.transactionEvidence ?? []).filter(
        (e) => e.sourceKind === conn.sourceKind
      ).length;
      const manualCount =
        conn.sourceKind === "manual_entry"
          ? ledger.transactions.filter((t) => t.importSource === "manual")
              .length
          : conn.sourceKind === "bank_statement"
            ? ledger.transactions.filter(
                (t) =>
                  t.importSource === "csv" ||
                  t.importSource === "xlsx" ||
                  t.importSource === "pdf"
              ).length
            : evCount;

      return {
        ...conn,
        importedTransactionCount: Math.max(
          conn.importedTransactionCount,
          manualCount
        ),
      };
    });
  }, [ledger.connections, ledger.transactionEvidence, ledger.transactions]);

  const breakdown = useMemo(() => calculateSafeToSpend(ledger), [ledger]);

  const onUpdateConnectionRef = useRef(onUpdateConnection);
  onUpdateConnectionRef.current = onUpdateConnection;

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const headers: Record<string, string> = {};
        if (workspaceMode === "personal" && getAuthToken) {
          const tok = await getAuthToken();
          if (tok) headers.Authorization = `Bearer ${tok}`;
        }
        const [gRes, aaRes] = await Promise.all([
          fetch("/api/connections/gmail", { headers }),
          fetch("/api/connections/aa", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...headers },
            body: JSON.stringify({ scope: workspaceMode, action: "status" }),
          }),
        ]);
        if (!active) return;
        if (gRes.ok) {
          const gJson = (await gRes.json()) as {
            configured: boolean;
            missingEnvVars: string[];
            redirectUri: string;
            connected: boolean;
            connectedEmail?: string;
          };
          setGmailReadiness(gJson);
          if (workspaceMode === "personal" && gJson.connected) {
            void onUpdateConnectionRef.current("conn-gmail-sync", {
              mode: "live",
              gmailConnectedEmail: gJson.connectedEmail,
              lastError: undefined,
            });
          }
        }
        if (aaRes.ok) {
          const aaJson = (await aaRes.json()) as {
            executionMode: string;
            hasLiveSandboxCredentials: boolean;
          };
          setAaRuntimeInfo(aaJson);
        }
      } catch {
        // Keep static UI state if network check fails
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, [getAuthToken, workspaceMode]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const gmailStatus = params.get("gmail");
    const gmailError = params.get("gmail_error");
    if (gmailStatus === "connected") {
      setBanner({
        tone: "success",
        text: "Gmail read-only synchronization authorized. Click Sync Now to import recent financial alerts.",
      });
    } else if (gmailError) {
      setBanner({
        tone: "error",
        text: `Gmail OAuth authorization did not complete (${gmailError}).`,
      });
    }
  }, []);

  const buildAuthHeaders = async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (workspaceMode === "personal" && getAuthToken) {
      const tok = await getAuthToken();
      if (tok) headers.Authorization = `Bearer ${tok}`;
    }
    return headers;
  };

  // ==================== ACCOUNT AGGREGATOR WORKFLOW ====================
  const handleAaCreateAndApproveConsent = async () => {
    setBusyConnId("conn-account-aggregator");
    setBanner(null);
    try {
      const headers = await buildAuthHeaders();
      const createRes = await fetch("/api/connections/aa", {
        method: "POST",
        headers,
        body: JSON.stringify({
          scope: workspaceMode,
          action: "create_consent",
          selectedFipIds: ["HDFC-FIP", "SBI-FIP", "ICICI-FIP"],
        }),
      });
      const createJson = (await createRes.json()) as {
        error?: string;
        consent?: {
          consentId: string;
          status: "PENDING" | "ACTIVE" | "REVOKED" | "EXPIRED";
          executionMode: string;
          approvalUrl?: string;
          expiresAtIso: string;
        };
      };

      if (!createRes.ok || !createJson.consent) {
        const msg = createJson.error ?? "Failed to create AA consent.";
        await onUpdateConnection("conn-account-aggregator", {
          lastError: msg,
        });
        setBanner({ tone: "error", text: msg });
        return;
      }

      if (createJson.consent.approvalUrl) {
        await onUpdateConnection("conn-account-aggregator", {
          mode: "sandbox",
          aaConsentId: createJson.consent.consentId,
          aaConsentStatus: createJson.consent.status,
          aaConsentExpiresAtIso: createJson.consent.expiresAtIso,
          lastError: undefined,
        });
        window.open(createJson.consent.approvalUrl, "_blank", "noopener,noreferrer");
        setBanner({
          tone: "info",
          text: "Setu AA Sandbox consent created. Approve it in the Setu window, then click Sync Now.",
        });
        return;
      }

      // Approve simulated sandbox consent for immediate evaluation
      const approveRes = await fetch("/api/connections/aa", {
        method: "POST",
        headers,
        body: JSON.stringify({
          scope: workspaceMode,
          action: "approve_sandbox_consent",
          consentId: createJson.consent.consentId,
        }),
      });
      const approveJson = (await approveRes.json()) as {
        consent?: {
          consentId: string;
          status: "ACTIVE";
          expiresAtIso: string;
        };
      };

      await onUpdateConnection("conn-account-aggregator", {
        mode: "sandbox",
        aaConsentId: approveJson.consent?.consentId ?? createJson.consent.consentId,
        aaConsentStatus: "ACTIVE",
        aaConsentExpiresAtIso: createJson.consent.expiresAtIso,
        lastError: undefined,
      });

      setBanner({
        tone: "success",
        text: "Sandbox AA Consent ACTIVE (Synthetic ReBIT Fixture Simulation — clearly separated from production banking). Click Sync Now to corroborate transactions.",
      });
    } finally {
      setBusyConnId(null);
    }
  };

  const handleAaSyncNow = async (conn: FinancialConnectionRecord) => {
    if (conn.mode === "disconnected" || conn.aaConsentStatus === "REVOKED") {
      setBanner({
        tone: "error",
        text: "Account Aggregator is disconnected/revoked. Reconnect consent before syncing.",
      });
      return;
    }
    if (!conn.aaConsentId || conn.aaConsentStatus !== "ACTIVE") {
      await handleAaCreateAndApproveConsent();
      return;
    }

    setBusyConnId("conn-account-aggregator");
    setBanner(null);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/connections/aa", {
        method: "POST",
        headers,
        body: JSON.stringify({
          scope: workspaceMode,
          action: "sync_fi_data",
          consentId: conn.aaConsentId,
        }),
      });
      const json = (await res.json()) as {
        error?: string;
        isAuthoritativeBankFeed?: boolean;
        accounts?: NormalizedAaAccountPayload[];
      };

      if (!res.ok || !json.accounts) {
        const msg = json.error ?? "AA FI synchronization failed.";
        await onUpdateConnection("conn-account-aggregator", { lastError: msg });
        setBanner({ tone: "error", text: msg });
        return;
      }

      await onIngestAaPayload(
        json.accounts,
        Boolean(json.isAuthoritativeBankFeed)
      );
      await onUpdateConnection("conn-account-aggregator", {
        mode: "sandbox",
        lastSyncAtIso: new Date().toISOString(),
        lastError: undefined,
      });

      setBanner({
        tone: "success",
        text: `Synced ${json.accounts.length} sandbox bank account(s) via Account Aggregator and corroborated matching UTRs without duplicate deductions.`,
      });
    } finally {
      setBusyConnId(null);
    }
  };

  const handleDisconnectConnection = async (conn: FinancialConnectionRecord) => {
    setBusyConnId(conn.id);
    setBanner(null);
    try {
      const headers = await buildAuthHeaders();
      if (conn.id === "conn-account-aggregator" && conn.aaConsentId) {
        await fetch("/api/connections/aa", {
          method: "POST",
          headers,
          body: JSON.stringify({
            scope: workspaceMode,
            action: "revoke_consent",
            consentId: conn.aaConsentId,
          }),
        }).catch(() => {});
      }
      if (conn.id === "conn-gmail-sync" && workspaceMode === "personal") {
        await fetch("/api/connections/gmail", {
          method: "POST",
          headers,
          body: JSON.stringify({ action: "disconnect" }),
        }).catch(() => {});
      }

      await onUpdateConnection(conn.id, {
        mode: "disconnected",
        aaConsentStatus:
          conn.id === "conn-account-aggregator" ? "REVOKED" : undefined,
        gmailConnectedEmail: undefined,
        lastError: undefined,
      });

      setBanner({
        tone: "info",
        text: `${conn.title} disconnected. Future synchronization is stopped until you explicitly reconnect.`,
      });
    } finally {
      setBusyConnId(null);
    }
  };

  // ==================== GMAIL OAUTH WORKFLOW ====================
  const handleGmailConnect = async () => {
    if (workspaceMode === "demo") {
      setBanner({
        tone: "info",
        text: "Real Gmail OAuth requires an authenticated personal workspace (/connections). In /demo, paste transaction emails in Financial Inbox.",
      });
      return;
    }

    setBusyConnId("conn-gmail-sync");
    setBanner(null);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/connections/gmail", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "auth_url" }),
      });
      const data = (await res.json()) as {
        authUrl?: string;
        error?: string;
      };

      if (!res.ok || !data.authUrl) {
        const msg =
          data.error ?? "Gmail OAuth credentials are not configured on the server.";
        await onUpdateConnection("conn-gmail-sync", {
          mode: "disconnected",
          lastError: msg,
        });
        setBanner({ tone: "error", text: msg });
        return;
      }

      window.location.href = data.authUrl;
    } finally {
      setBusyConnId(null);
    }
  };

  const handleGmailSyncNow = async () => {
    if (workspaceMode === "demo") {
      setBanner({
        tone: "info",
        text: "Demo workspace never accesses real Gmail accounts. Sign in to /connections and configure Gmail OAuth to sync live financial alerts.",
      });
      return;
    }

    setBusyConnId("conn-gmail-sync");
    setBanner(null);
    try {
      const headers = await buildAuthHeaders();
      const res = await fetch("/api/connections/gmail", {
        method: "POST",
        headers,
        body: JSON.stringify({ action: "sync" }),
      });
      const data = (await res.json()) as {
        extractedAlertTexts?: string[];
        skippedOtpCount?: number;
        syncedAtIso?: string;
        error?: string;
      };

      if (!res.ok || !data.extractedAlertTexts) {
        const msg = data.error ?? "Gmail synchronization blocked.";
        await onUpdateConnection("conn-gmail-sync", { lastError: msg });
        setBanner({ tone: "error", text: msg });
        return;
      }

      for (const txt of data.extractedAlertTexts) {
        await onIngestMessageText(txt, "transaction_email");
      }

      await onUpdateConnection("conn-gmail-sync", {
        mode: "live",
        lastSyncAtIso: data.syncedAtIso ?? new Date().toISOString(),
        lastError: undefined,
      });

      setBanner({
        tone: "success",
        text: `Synced ${data.extractedAlertTexts.length} financial email alert(s) (${data.skippedOtpCount ?? 0} OTP messages excluded).`,
      });
    } finally {
      setBusyConnId(null);
    }
  };

  const inboxHref = workspaceMode === "demo" ? "/demo/inbox" : "/inbox";
  const txnsHref =
    workspaceMode === "demo" ? "/demo/transactions" : "/transactions";
  const [yr, mo] = ledger.config.activeCycleMonth.split("-");
  const activeCycleLabel = `${MONTH_NAMES[mo ?? ""] ?? mo ?? ""} ${yr ?? ""}`.trim();

  return (
    <AppShell
      userDisplayName={ledger.config.userDisplayName}
      city={ledger.config.city}
      activeCycleLabel={activeCycleLabel}
      healthStatus={breakdown.healthStatus}
      healthLabel={breakdown.healthLabel}
      onOpenAddTransaction={() => setAddTxnOpen(true)}
      onOpenBudgetEditor={() => setBudgetEditorOpen(true)}
      onResetDemo={onResetDemo}
      workspaceMode={workspaceMode}
      userProfile={userProfile}
      onSignOut={onSignOut}
      initialSection="connections"
    >
      <div className="space-y-6 pb-12">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#041335] sm:text-2xl">
              Financial Connections Center
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B] sm:text-sm">
              Manage Account Aggregator consents, Gmail read-only financial
              sync, mobile companion feeds, and statement imports (
              {formatINR(breakdown.safeToSpendPaise)} safe to spend).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={inboxHref}>Open Financial Inbox</Link>
            </Button>
            <Button type="button" variant="outline" size="sm" asChild>
              <Link href={txnsHref}>
                <FileUp className="h-3.5 w-3.5 text-[#007A38]" />
                Statement Wizard
              </Link>
            </Button>
            <Button
              type="button"
              variant="default"
              size="sm"
              onClick={() => setAddTxnOpen(true)}
            >
              <Plus className="h-3.5 w-3.5" />
              Manual Entry
            </Button>
          </div>
        </div>

        {banner && (
          <div
            role="status"
            data-testid="connections-status-banner"
            className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs leading-relaxed ${
              banner.tone === "success"
                ? "border-emerald-200 bg-emerald-50/75 text-[#007A38]"
                : banner.tone === "info"
                  ? "border-slate-200 bg-[#F7F9FC] text-[#334155]"
                  : "border-amber-200 bg-amber-50/85 text-amber-950"
            }`}
          >
            {banner.tone === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#007A38]" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            )}
            <span>{banner.text}</span>
          </div>
        )}

        {/* 8 Connection Cards Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {connections.map((conn) => {
            const badgeCfg = MODE_BADGE_MAP[conn.mode];
            const isBusy = busyConnId === conn.id;

            return (
              <Card key={conn.id} data-testid={`connection-card-${conn.id}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-sm">
                        {conn.id === "conn-gmail-sync" ? (
                          <Mail className="h-4 w-4 text-[#007A38]" />
                        ) : conn.id.includes("android") ? (
                          <Smartphone className="h-4 w-4 text-[#007A38]" />
                        ) : conn.id === "conn-account-aggregator" ||
                          conn.id === "conn-direct-bank-apis" ? (
                          <Building2 className="h-4 w-4 text-[#007A38]" />
                        ) : (
                          <Link2 className="h-4 w-4 text-[#007A38]" />
                        )}
                        <span>{conn.title}</span>
                      </CardTitle>
                      <CardDescription className="mt-0.5">
                        {conn.providerLabel}
                        {conn.id === "conn-account-aggregator" &&
                          aaRuntimeInfo &&
                          ` · ${aaRuntimeInfo.hasLiveSandboxCredentials ? "Setu Sandbox API" : "Synthetic Sandbox Fixture"}`}
                      </CardDescription>
                    </div>
                    <Badge
                      variant={badgeCfg.variant}
                      data-testid={`connection-badge-${conn.id}`}
                    >
                      {badgeCfg.label}
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 text-xs">
                  <ul className="space-y-1 text-slate-600">
                    {conn.permissionsSummary.map((perm, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007A38]" />
                        <span>{perm}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F9FC] px-3 py-2 text-[11px] text-slate-600">
                    <span>
                      Records:{" "}
                      <strong className="font-mono text-[#041335]">
                        {conn.importedTransactionCount}
                      </strong>
                    </span>
                    <span>
                      Last sync:{" "}
                      <strong className="text-[#041335]">
                        {conn.lastSyncAtIso
                          ? conn.lastSyncAtIso.slice(0, 16).replace("T", " ")
                          : "Not synced yet"}
                      </strong>
                    </span>
                    {conn.aaConsentStatus && (
                      <span>
                        Consent:{" "}
                        <strong className="text-[#041335]">
                          {conn.aaConsentStatus}
                        </strong>
                      </span>
                    )}
                  </div>

                  {conn.id === "conn-gmail-sync" &&
                    gmailReadiness &&
                    !gmailReadiness.configured && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-950">
                        <strong>Server OAuth Configuration Pending:</strong> Set{" "}
                        <code className="font-mono">
                          {gmailReadiness.missingEnvVars.join(", ")}
                        </code>{" "}
                        (Callback:{" "}
                        <code className="font-mono">
                          {gmailReadiness.redirectUri}
                        </code>
                        ). FinGuard never fabricates Gmail sync when credentials
                        are absent.
                      </div>
                    )}

                  {conn.lastError && (
                    <div className="rounded-lg border border-red-200 bg-red-50/60 p-2.5 text-[11px] text-red-900">
                      {conn.lastError}
                    </div>
                  )}

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {conn.id === "conn-account-aggregator" && (
                      <>
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          disabled={isBusy}
                          data-testid="aa-connect-btn"
                          onClick={() => void handleAaCreateAndApproveConsent()}
                          className="h-8 text-xs"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Link2 className="h-3.5 w-3.5" />
                          )}
                          {conn.aaConsentStatus === "ACTIVE" &&
                          conn.mode !== "disconnected"
                            ? "Renew Sandbox Consent"
                            : "Connect Sandbox Consent"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy || conn.mode === "disconnected"}
                          data-testid="aa-sync-btn"
                          onClick={() => void handleAaSyncNow(conn)}
                          className="h-8 text-xs"
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-[#007A38]" />
                          Sync FI Data
                        </Button>
                      </>
                    )}

                    {conn.id === "conn-gmail-sync" && (
                      <>
                        <Button
                          type="button"
                          variant="default"
                          size="sm"
                          disabled={isBusy}
                          data-testid="gmail-connect-btn"
                          onClick={() => void handleGmailConnect()}
                          className="h-8 text-xs"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          {gmailReadiness?.connected
                            ? "Reconnect Gmail"
                            : "Connect Gmail"}
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={
                            isBusy ||
                            (conn.mode === "disconnected" &&
                              !gmailReadiness?.connected)
                          }
                          data-testid="gmail-sync-btn"
                          onClick={() => void handleGmailSyncNow()}
                          className="h-8 text-xs"
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-[#007A38]" />
                          Sync Now
                        </Button>
                      </>
                    )}

                    {(conn.id === "conn-android-sms" ||
                      conn.id === "conn-android-notifications") && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        asChild
                        className="h-8 text-xs"
                      >
                        <Link href={inboxHref}>Use Manual Paste Fallback</Link>
                      </Button>
                    )}

                    {conn.mode !== "coming_soon" &&
                      conn.mode !== "manual" &&
                      conn.mode !== "disconnected" && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          data-testid={`disconnect-${conn.id}`}
                          onClick={() => void handleDisconnectConnection(conn)}
                          className="h-8 text-xs border-amber-200 text-amber-900"
                        >
                          <Link2Off className="h-3.5 w-3.5" />
                          Disconnect
                        </Button>
                      )}

                    {conn.sourceKind && conn.importedTransactionCount > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={isBusy}
                        data-testid={`delete-data-${conn.id}`}
                        onClick={() =>
                          void onDeleteImportedBySource(conn.sourceKind!)
                        }
                        className="h-8 text-xs border-red-200 text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Imported Data
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Module 4 — Regulated Direct Bank Connector Interfaces */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-sm">
                  Direct Bank Partner Connector Architecture
                </CardTitle>
                <CardDescription>
                  Extensible ISO-20022 / Open Banking adapter registry reusing
                  the canonical integer-paise transaction ledger—zero web
                  scraping or credential collection
                </CardDescription>
              </div>
              <Badge variant="muted">Coming Soon · Regulated Partnerships</Badge>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            {DIRECT_BANK_CONNECTOR_CATALOG.map((bank) => (
              <div
                key={bank.connectorId}
                className="rounded-xl border border-slate-200/90 bg-[#F7F9FC] p-3.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#041335]">
                    {bank.institutionName}
                  </span>
                  <Badge variant="muted" className="text-[10px]">
                    Coming Soon
                  </Badge>
                </div>
                <p className="text-[11px] text-slate-600">
                  {bank.supportedCapabilities.join(" · ")}
                </p>
                <p className="text-[11px] text-slate-400">
                  {bank.partnershipRequirement}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <AddTransactionModal
        open={addTxnOpen}
        onOpenChange={setAddTxnOpen}
        ledger={ledger}
        onSubmitTransaction={(input) => void onAddTransaction(input)}
      />

      <SalaryBudgetEditorModal
        open={budgetEditorOpen}
        onOpenChange={setBudgetEditorOpen}
        ledger={ledger}
        onSave={(upd) => void onUpdateSalaryAndBudget(upd)}
      />
    </AppShell>
  );
}
