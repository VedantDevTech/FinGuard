import { NextResponse } from "next/server";
import { exchangeGmailCodeAndStoreEncrypted } from "@/features/connections/gmail/gmail-service";
import { verifySignedOAuthState } from "@/lib/security/token-encryption";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      new URL(
        `/connections?gmail_error=${encodeURIComponent(oauthError)}`,
        origin
      )
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      new URL("/connections?gmail_error=missing_code_or_state", origin)
    );
  }

  const verifiedState = verifySignedOAuthState(state);
  if (!verifiedState.valid || !verifiedState.uid) {
    return NextResponse.redirect(
      new URL("/connections?gmail_error=invalid_or_expired_oauth_state", origin)
    );
  }

  try {
    await exchangeGmailCodeAndStoreEncrypted({
      uid: verifiedState.uid,
      code,
      originFallback: origin,
    });
    return NextResponse.redirect(
      new URL("/connections?gmail=connected", origin)
    );
  } catch {
    return NextResponse.redirect(
      new URL("/connections?gmail_error=token_exchange_failed", origin)
    );
  }
}
