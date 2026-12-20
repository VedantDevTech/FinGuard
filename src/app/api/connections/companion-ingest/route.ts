import { NextResponse } from "next/server";
import { z } from "zod";
import {
  containsSensitiveOtpOrCredentials,
  parseFinancialMessageDeterministic,
} from "@/features/inbox/engine/message-parser";
import { requireVerifiedAuthUser } from "@/lib/firebase/server-auth-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const companionIngestSchema = z.object({
  channel: z.enum(["android_sms", "android_upi_notification", "manual_share"]),
  appPackageOrSender: z.string().min(2).max(120),
  sanitizedAlertText: z.string().min(6).max(800),
  deviceTimestampIso: z.string().optional(),
});

/**
 * Authenticated ingestion endpoint for the FinGuard Kotlin Android Companion App (`mobile-android/`).
 * Enforces verified Firebase ID token and strictly blocks OTP/PIN messages.
 */
export async function POST(request: Request) {
  const verifiedUser = await requireVerifiedAuthUser(request);
  if (!verifiedUser) {
    return NextResponse.json(
      { error: "Verified Firebase ID token required for companion sync." },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Malformed JSON payload." },
      { status: 400 }
    );
  }

  const parsedBody = companionIngestSchema.safeParse(rawBody);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Invalid companion evidence payload." },
      { status: 422 }
    );
  }

  const { channel, sanitizedAlertText } = parsedBody.data;

  // Double-check OTP exclusion on server boundary even though Android filters locally
  if (containsSensitiveOtpOrCredentials(sanitizedAlertText)) {
    return NextResponse.json(
      {
        accepted: false,
        reason: "otp_excluded",
        message:
          "Message contains sensitive OTP/authentication code and was discarded without processing.",
      },
      { status: 200 }
    );
  }

  const sourceHint =
    channel === "android_upi_notification" ? "upi_notification" : "bank_sms";
  const parsedMessage = parseFinancialMessageDeterministic({
    rawText: sanitizedAlertText,
    sourceHint,
  });

  return NextResponse.json({
    accepted: true,
    uid: verifiedUser.uid,
    parsed: parsedMessage,
  });
}
