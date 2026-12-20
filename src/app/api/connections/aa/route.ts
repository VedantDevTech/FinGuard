import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AA_SUPPORTED_FIPS,
  defaultAaAdapter,
  getSetuAaConfigurationStatus,
} from "@/features/connections/account-aggregator/setu-aa-adapter";
import { requireVerifiedAuthUser } from "@/lib/firebase/server-auth-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const aaActionSchema = z.object({
  scope: z.enum(["demo", "personal"]).optional().default("demo"),
  action: z.enum([
    "status",
    "create_consent",
    "approve_sandbox_consent",
    "sync_fi_data",
    "revoke_consent",
  ]),
  customerVua: z.string().max(80).optional(),
  selectedFipIds: z.array(z.string().max(30)).optional(),
  consentId: z.string().max(120).optional(),
});

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = aaActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid Account Aggregator request parameters." },
      { status: 422 }
    );
  }

  const { scope, action, customerVua, selectedFipIds, consentId } = parsed.data;

  if (scope === "personal") {
    const verified = await requireVerifiedAuthUser(request);
    if (!verified) {
      return NextResponse.json(
        { error: "Verified Firebase authentication required." },
        { status: 401 }
      );
    }
  }

  const setuCfg = getSetuAaConfigurationStatus();

  if (action === "status") {
    const consent = consentId
      ? await defaultAaAdapter.getConsentStatus(consentId)
      : null;
    return NextResponse.json({
      provider: defaultAaAdapter.providerName,
      executionMode: defaultAaAdapter.getExecutionMode(),
      hasLiveSandboxCredentials: setuCfg.hasLiveSandboxCredentials,
      missingEnvVars: setuCfg.missingEnvVars,
      supportedFips: AA_SUPPORTED_FIPS,
      consent,
    });
  }

  try {
    if (action === "create_consent") {
      const consent = await defaultAaAdapter.createConsent({
        customerVua: customerVua?.trim() || "9999999999@onemoney",
        selectedFipIds: selectedFipIds ?? ["HDFC-FIP", "SBI-FIP"],
        redirectUrl: `${origin}/connections`,
      });
      return NextResponse.json({
        consent,
        supportedFips: AA_SUPPORTED_FIPS,
      });
    }

    if (action === "approve_sandbox_consent") {
      if (!consentId) {
        return NextResponse.json(
          { error: "consentId is required." },
          { status: 400 }
        );
      }
      const consent = await defaultAaAdapter.approveSimulatedConsent(consentId);
      return NextResponse.json({ consent });
    }

    if (action === "revoke_consent") {
      if (!consentId) {
        return NextResponse.json(
          { error: "consentId is required." },
          { status: 400 }
        );
      }
      const consent = await defaultAaAdapter.revokeConsent(consentId);
      return NextResponse.json({
        consent,
        message:
          "Account Aggregator consent revoked. Future FI data synchronization is stopped.",
      });
    }

    if (action === "sync_fi_data") {
      if (!consentId) {
        return NextResponse.json(
          { error: "Active consentId is required before syncing FI data." },
          { status: 400 }
        );
      }
      const fiData = await defaultAaAdapter.fetchNormalizedFiAccounts(consentId);
      return NextResponse.json(fiData);
    }
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: string }).code)
        : "";
    if (code === "CONSENT_NOT_ACTIVE") {
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Consent is revoked or inactive.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message.slice(0, 180)
            : "Account Aggregator operation failed.",
      },
      { status: 502 }
    );
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}
