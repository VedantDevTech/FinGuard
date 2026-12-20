import { NextResponse } from "next/server";
import { z } from "zod";
import { inspectRequestAuthUser } from "@/lib/firebase/server-auth-guard";
import { enforceSlidingWindowRateLimit } from "@/lib/security/api-protection";
import { dispatchFcmHttpV1Notification } from "@/features/notifications/server/fcm-http-v1-dispatcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sendNotificationSchema = z.object({
  kind: z.enum(["test", "event"]).default("event"),
  dedupeKey: z.string().min(3).max(160),
  category: z.enum([
    "suspicious_transaction",
    "midnight_activity",
    "large_unusual_payment",
    "fraud_phishing_alert",
    "low_safe_to_spend",
    "salary_credited",
    "emi_card_due",
    "savings_goal_progress",
    "upcoming_recurring_bill",
    "system_test",
  ]),
  severity: z.enum(["critical", "warning", "info", "positive"]).default("info"),
  lockScreenTitle: z.string().min(3).max(120),
  lockScreenBody: z.string().min(3).max(260),
  actionHref: z.string().min(1).max(180).default("/dashboard"),
  ownerVerifiedDevices: z
    .array(
      z.object({
        deviceId: z.string().min(4).max(120),
        fcmToken: z.string().min(30).max(4096),
      })
    )
    .max(10)
    .optional(),
});

export async function POST(request: Request) {
  const auth = await inspectRequestAuthUser(request);
  if (auth.status === "missing_or_invalid_token") {
    return NextResponse.json(
      { error: "Authentication required to dispatch FCM notifications." },
      { status: 401 }
    );
  }
  if (auth.status === "unverified_email") {
    return NextResponse.json(
      { error: "Verify your email address before sending push notifications." },
      { status: 403 }
    );
  }

  const allowed = enforceSlidingWindowRateLimit({
    routeName: "fcm-send",
    callerKey: `uid:${auth.user.uid}`,
    maxRequests: 15,
    windowMs: 60_000,
  });
  if (!allowed) {
    return NextResponse.json(
      { error: "Notification rate limit reached. Try again in a minute." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = sendNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid notification dispatch payload." },
      { status: 400 }
    );
  }

  const result = await dispatchFcmHttpV1Notification({
    uid: auth.user.uid,
    dedupeKey: parsed.data.dedupeKey,
    category: parsed.data.category,
    severity: parsed.data.severity,
    lockScreenTitle: parsed.data.lockScreenTitle,
    lockScreenBody: parsed.data.lockScreenBody,
    actionHref: parsed.data.actionHref,
    ownerVerifiedDevices: parsed.data.ownerVerifiedDevices,
    bypassDedupe: parsed.data.kind === "test",
  });

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "no-store" },
  });
}
