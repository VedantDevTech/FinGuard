import { NextResponse } from "next/server";
import {
  buildGmailOAuthConsentUrl,
  disconnectAndRevokeGmailForUser,
  getGmailConnectionStatusForUser,
  getGmailOAuthReadiness,
  syncAuthorizedGmailMessages,
} from "@/features/connections/gmail/gmail-service";
import { requireVerifiedAuthUser } from "@/lib/firebase/server-auth-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function resolvePublicOrigin(request: Request): string {
  const fwdHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const fwdProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (fwdHost && !fwdHost.includes("0.0.0.0")) {
    return `${fwdProto}://${fwdHost}`;
  }
  return new URL(request.url).origin;
}

export async function GET(request: Request) {
  const origin = resolvePublicOrigin(request);
  const readiness = getGmailOAuthReadiness(origin);
  const verifiedUser = await requireVerifiedAuthUser(request);

  if (!verifiedUser) {
    return NextResponse.json({
      configured: readiness.configured,
      missingEnvVars: readiness.missingEnvVars,
      redirectUri: readiness.redirectUri,
      requiredScope: readiness.requiredScope,
      connected: false,
    });
  }

  const status = await getGmailConnectionStatusForUser(verifiedUser.uid);
  return NextResponse.json({
    configured: readiness.configured,
    missingEnvVars: readiness.missingEnvVars,
    redirectUri: readiness.redirectUri,
    requiredScope: readiness.requiredScope,
    ...status,
  });
}

export async function POST(request: Request) {
  const origin = resolvePublicOrigin(request);
  let body: { action?: string } = {};
  try {
    body = (await request.json()) as { action?: string };
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const verifiedUser = await requireVerifiedAuthUser(request);
  if (!verifiedUser) {
    return NextResponse.json(
      {
        error:
          "Verified Firebase authentication is required to manage Gmail financial sync.",
      },
      { status: 401 }
    );
  }

  if (body.action === "auth_url") {
    const res = buildGmailOAuthConsentUrl(verifiedUser.uid, origin);
    if (!res.ok) {
      return NextResponse.json(
        {
          mode: "missing_credentials",
          missingEnvVars: res.missingEnvVars,
          error: res.message,
        },
        { status: 503 }
      );
    }
    return NextResponse.json({
      mode: "ready",
      authUrl: res.authUrl,
    });
  }

  if (body.action === "disconnect") {
    await disconnectAndRevokeGmailForUser(verifiedUser.uid);
    return NextResponse.json({
      disconnected: true,
      message:
        "Gmail access revoked and encrypted server tokens deleted. Future synchronization is stopped.",
    });
  }

  if (body.action === "sync") {
    const readiness = getGmailOAuthReadiness(origin);
    if (!readiness.configured) {
      return NextResponse.json(
        {
          mode: "missing_credentials",
          missingEnvVars: readiness.missingEnvVars,
          error: `Gmail API sync blocked: server environment is missing ${readiness.missingEnvVars.join(", ")}. Never fabricating synchronization.`,
        },
        { status: 503 }
      );
    }

    try {
      const syncResult = await syncAuthorizedGmailMessages(verifiedUser.uid);
      return NextResponse.json({
        mode: "gmail_live_synced",
        ...syncResult,
      });
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: string }).code)
          : "";
      if (code === "SOURCE_DISCONNECTED") {
        return NextResponse.json(
          {
            mode: "disconnected",
            error:
              "Gmail connection is disconnected. Reconnect Gmail before running synchronization.",
          },
          { status: 409 }
        );
      }
      const safeMsg =
        err instanceof Error ? err.message.slice(0, 160) : "Gmail sync failed.";
      return NextResponse.json({ error: safeMsg }, { status: 502 });
    }
  }

  return NextResponse.json(
    { error: "Unsupported Gmail connection action." },
    { status: 400 }
  );
}
