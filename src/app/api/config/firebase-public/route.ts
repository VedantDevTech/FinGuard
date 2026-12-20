import { NextResponse } from "next/server";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const publicFirebaseConfigSchema = z.object({
  apiKey: z.string().min(10),
  authDomain: z.string().min(5),
  projectId: z.string().min(2),
  storageBucket: z.string().optional(),
  messagingSenderId: z.string().optional(),
  appId: z.string().min(5),
  vapidKey: z.string().min(20).optional(),
});

/**
 * Returns ONLY public Firebase Web SDK configuration from runtime container
 * environment variables, validated by Zod.
 *
 * Security Invariant: NEVER reads, references, or returns GEMINI_API_KEY,
 * FIREBASE_PRIVATE_KEY, FIREBASE_CLIENT_EMAIL, or FIREBASE_SERVICE_ACCOUNT_JSON.
 */
export async function GET() {
  const candidate = {
    apiKey:
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ||
      process.env.FIREBASE_PUBLIC_API_KEY?.trim() ||
      "",
    authDomain:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ||
      process.env.FIREBASE_PUBLIC_AUTH_DOMAIN?.trim() ||
      "",
    projectId:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
      process.env.FIREBASE_PROJECT_ID?.trim() ||
      "",
    storageBucket:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ||
      process.env.FIREBASE_STORAGE_BUCKET?.trim() ||
      undefined,
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
      process.env.FIREBASE_PUBLIC_MESSAGING_SENDER_ID?.trim() ||
      undefined,
    appId:
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ||
      process.env.FIREBASE_PUBLIC_APP_ID?.trim() ||
      "",
    vapidKey:
      process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim() ||
      process.env.FIREBASE_PUBLIC_VAPID_KEY?.trim() ||
      undefined,
  };

  const missingKeys: string[] = [];
  if (!candidate.apiKey) missingKeys.push("NEXT_PUBLIC_FIREBASE_API_KEY");
  if (!candidate.authDomain)
    missingKeys.push("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
  if (!candidate.projectId) missingKeys.push("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  if (!candidate.appId) missingKeys.push("NEXT_PUBLIC_FIREBASE_APP_ID");

  const parsed = publicFirebaseConfigSchema.safeParse(candidate);
  if (!parsed.success || missingKeys.length > 0) {
    return NextResponse.json(
      {
        configured: false,
        config: null,
        missingKeys,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  return NextResponse.json(
    {
      configured: true,
      config: parsed.data,
      missingKeys: [],
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    }
  );
}
