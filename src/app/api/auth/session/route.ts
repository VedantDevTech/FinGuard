import { NextResponse } from "next/server";
import { resolveExplicitFirebaseProjectId } from "@/lib/firebase/admin";
import { inspectRequestAuthUser } from "@/lib/firebase/server-auth-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const inspection = await inspectRequestAuthUser(request);

  if (inspection.status === "missing_or_invalid_token") {
    return NextResponse.json(
      {
        authenticated: false,
        emailVerified: false,
        error: "Valid Firebase ID token required.",
      },
      { status: 401 }
    );
  }

  if (inspection.status === "unverified_email") {
    return NextResponse.json(
      {
        authenticated: false,
        emailVerified: false,
        error:
          "Email verification is required before accessing personal financial data.",
      },
      { status: 403 }
    );
  }

  return NextResponse.json({
    authenticated: true,
    emailVerified: true,
    firebaseProjectId: resolveExplicitFirebaseProjectId(),
    user: inspection.user,
  });
}
