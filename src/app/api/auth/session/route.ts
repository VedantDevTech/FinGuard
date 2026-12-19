import { NextResponse } from "next/server";
import { resolveExplicitFirebaseProjectId } from "@/lib/firebase/admin";
import { requireVerifiedAuthUser } from "@/lib/firebase/server-auth-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const verifiedUser = await requireVerifiedAuthUser(request);
  if (!verifiedUser) {
    return NextResponse.json(
      {
        authenticated: false,
        error: "Valid Firebase ID token required.",
      },
      { status: 401 }
    );
  }

  return NextResponse.json({
    authenticated: true,
    firebaseProjectId: resolveExplicitFirebaseProjectId(),
    user: verifiedUser,
  });
}
