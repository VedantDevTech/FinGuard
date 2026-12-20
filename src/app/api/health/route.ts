import { NextResponse } from "next/server";
import { resolveExplicitFirebaseProjectId } from "@/lib/firebase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PROCESS_STARTED_AT_MS = Date.now();

/**
 * Lightweight production health & readiness endpoint for Google Cloud Run.
 * Never exposes secret values, private keys, or internal credentials.
 */
export async function GET() {
  const firebasePublicConfigured = Boolean(
    (process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ||
      process.env.FIREBASE_PUBLIC_API_KEY?.trim()) &&
      (process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ||
        process.env.FIREBASE_PUBLIC_AUTH_DOMAIN?.trim()) &&
      (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
        process.env.FIREBASE_PROJECT_ID?.trim()) &&
      (process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ||
        process.env.FIREBASE_PUBLIC_APP_ID?.trim())
  );

  const firebaseTokenVerifierConfigured = Boolean(
    resolveExplicitFirebaseProjectId()
  );

  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const fcmVapidConfigured = Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim() ||
      process.env.FIREBASE_PUBLIC_VAPID_KEY?.trim()
  );

  return NextResponse.json(
    {
      status: "ok",
      service: "finguard-ai",
      timestampIso: new Date().toISOString(),
      uptimeSeconds: Math.floor((Date.now() - PROCESS_STARTED_AT_MS) / 1000),
      capabilities: {
        firebasePublicConfigured,
        firebaseTokenVerifierConfigured,
        geminiConfigured,
        fcmVapidConfigured,
      },
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
