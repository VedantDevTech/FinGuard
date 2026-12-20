import { NextResponse } from "next/server";
import { z } from "zod";
import { getFirebaseAdminMessaging } from "@/lib/firebase/admin";
import { inspectRequestAuthUser } from "@/lib/firebase/server-auth-guard";
import { enforceSlidingWindowRateLimit } from "@/lib/security/api-protection";
import {
  listUserFcmDevicesServer,
  registerUserFcmDeviceServer,
  removeUserFcmDeviceServer,
} from "@/features/notifications/server/fcm-http-v1-dispatcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const registerTokenSchema = z.object({
  deviceId: z.string().min(4).max(120),
  fcmToken: z.string().min(30).max(4096),
  deviceLabel: z.string().min(2).max(100).default("Web Browser"),
  platform: z.enum(["web", "android"]).default("web"),
});

const removeTokenSchema = z.object({
  deviceId: z.string().min(4).max(120),
});

export async function GET(request: Request) {
  const auth = await inspectRequestAuthUser(request);
  if (auth.status === "missing_or_invalid_token") {
    return NextResponse.json(
      { error: "Authentication required to inspect FCM device registrations." },
      { status: 401 }
    );
  }
  if (auth.status === "unverified_email") {
    return NextResponse.json(
      { error: "Email verification required before managing push devices." },
      { status: 403 }
    );
  }

  const { projectId, credentialSource } = getFirebaseAdminMessaging();
  const devices = listUserFcmDevicesServer(auth.user.uid);

  return NextResponse.json(
    {
      firebaseProjectId: projectId,
      fcmServerCredentialSource: credentialSource,
      vapidConfigured: Boolean(process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim()),
      serverRegisteredDevices: devices,
    },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function POST(request: Request) {
  const auth = await inspectRequestAuthUser(request);
  if (auth.status === "missing_or_invalid_token") {
    return NextResponse.json(
      { error: "Authentication required to register an FCM token." },
      { status: 401 }
    );
  }
  if (auth.status === "unverified_email") {
    return NextResponse.json(
      { error: "Verify your email address before registering push devices." },
      { status: 403 }
    );
  }

  const allowed = enforceSlidingWindowRateLimit({
    routeName: "fcm-token",
    callerKey: `uid:${auth.user.uid}`,
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many device registration requests. Please wait shortly." },
      { status: 429 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = registerTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid FCM device registration payload." },
      { status: 400 }
    );
  }

  const device = await registerUserFcmDeviceServer({
    uid: auth.user.uid,
    ...parsed.data,
  });

  return NextResponse.json(
    { registered: true, device },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}

export async function DELETE(request: Request) {
  const auth = await inspectRequestAuthUser(request);
  if (auth.status === "missing_or_invalid_token") {
    return NextResponse.json(
      { error: "Authentication required to remove an FCM token." },
      { status: 401 }
    );
  }
  if (auth.status === "unverified_email") {
    return NextResponse.json(
      { error: "Email verification required." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = removeTokenSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid device removal payload." },
      { status: 400 }
    );
  }

  const removed = await removeUserFcmDeviceServer({
    uid: auth.user.uid,
    deviceId: parsed.data.deviceId,
  });

  return NextResponse.json(
    { removed, deviceId: parsed.data.deviceId },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
