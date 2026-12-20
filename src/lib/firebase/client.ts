import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import {
  getMessaging,
  isSupported as isMessagingSupported,
  type Messaging,
} from "firebase/messaging";
import { z } from "zod";

const runtimePublicFirebaseSchema = z.object({
  apiKey: z.string().min(10),
  authDomain: z.string().min(5),
  projectId: z.string().min(2),
  storageBucket: z.string().optional(),
  messagingSenderId: z.string().optional(),
  appId: z.string().min(5),
  vapidKey: z.string().min(20).optional(),
});

interface FirebaseClientCache {
  app?: FirebaseApp;
  auth?: Auth;
  db?: Firestore;
  messaging?: Messaging;
  runtimeOptions?: FirebaseOptions;
  runtimeVapidKey?: string;
}

const globalForFirebaseClient = globalThis as typeof globalThis & {
  __finguardFirebaseClient?: FirebaseClientCache;
};

function readClientOptions(): FirebaseOptions {
  const runtimeOpts = globalForFirebaseClient.__finguardFirebaseClient?.runtimeOptions;
  return {
    apiKey:
      process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() ||
      runtimeOpts?.apiKey ||
      undefined,
    authDomain:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() ||
      runtimeOpts?.authDomain ||
      undefined,
    projectId:
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() ||
      runtimeOpts?.projectId ||
      undefined,
    storageBucket:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() ||
      runtimeOpts?.storageBucket ||
      undefined,
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() ||
      runtimeOpts?.messagingSenderId ||
      undefined,
    appId:
      process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() ||
      runtimeOpts?.appId ||
      undefined,
  };
}

/**
 * Hydrates public Firebase client configuration at runtime from `/api/config/firebase-public`
 * when build-time `NEXT_PUBLIC_FIREBASE_*` variables were not embedded in the image.
 */
export async function hydrateRuntimeFirebasePublicConfig(): Promise<boolean> {
  if (checkIsFirebaseClientConfigured()) {
    return true;
  }
  if (typeof window === "undefined") {
    return false;
  }

  try {
    const res = await fetch("/api/config/firebase-public", {
      method: "GET",
      cache: "no-store",
    });
    if (!res.ok) return false;
    const data = (await res.json()) as {
      configured?: boolean;
      config?: unknown;
    };
    if (!data.configured || !data.config) return false;

    const validated = runtimePublicFirebaseSchema.safeParse(data.config);
    if (!validated.success) return false;

    const cache = globalForFirebaseClient.__finguardFirebaseClient ?? {};
    const { vapidKey, ...firebaseOpts } = validated.data;
    cache.runtimeOptions = firebaseOpts;
    if (vapidKey) {
      cache.runtimeVapidKey = vapidKey;
    }
    globalForFirebaseClient.__finguardFirebaseClient = cache;
    return checkIsFirebaseClientConfigured();
  } catch {
    return false;
  }
}

/**
 * Returns the names (never values) of required client env variables that are missing.
 */
export function getMissingFirebaseClientKeys(): string[] {
  const opts = readClientOptions();
  const missing: string[] = [];
  if (!opts.apiKey) missingKeysPush(missing, "NEXT_PUBLIC_FIREBASE_API_KEY");
  if (!opts.authDomain)
    missingKeysPush(missing, "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
  if (!opts.projectId)
    missingKeysPush(missing, "NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  if (!opts.appId) missingKeysPush(missing, "NEXT_PUBLIC_FIREBASE_APP_ID");
  return missing;
}

function missingKeysPush(list: string[], key: string) {
  list.push(key);
}

export function checkIsFirebaseClientConfigured(): boolean {
  return getMissingFirebaseClientKeys().length === 0;
}

export const isFirebaseAuthConfigured = checkIsFirebaseClientConfigured();

/**
 * Returns a singleton Firebase client app in browser environments, preventing
 * duplicate initialization across Next.js hot module reloads.
 * Returns null gracefully when required client env vars are not yet populated.
 */
export function getFirebaseClientApp(): FirebaseApp | null {
  if (typeof window === "undefined" || !checkIsFirebaseClientConfigured()) {
    return null;
  }

  const cache = globalForFirebaseClient.__finguardFirebaseClient ?? {};
  if (cache.app) {
    return cache.app;
  }

  const app =
    getApps().length > 0 ? getApp() : initializeApp(readClientOptions());
  cache.app = app;
  globalForFirebaseClient.__finguardFirebaseClient = cache;
  return app;
}

/**
 * Reusable client Firebase Authentication singleton.
 */
export function getFirebaseClientAuth(): Auth | null {
  const app = getFirebaseClientApp();
  if (!app) return null;

  const cache = globalForFirebaseClient.__finguardFirebaseClient ?? {};
  if (!cache.auth) {
    cache.auth = getAuth(app);
    globalForFirebaseClient.__finguardFirebaseClient = cache;
  }
  return cache.auth;
}

/**
 * Reusable client Cloud Firestore singleton.
 */
export function getFirebaseClientDb(): Firestore | null {
  const app = getFirebaseClientApp();
  if (!app) return null;

  const cache = globalForFirebaseClient.__finguardFirebaseClient ?? {};
  if (!cache.db) {
    cache.db = getFirestore(app);
    globalForFirebaseClient.__finguardFirebaseClient = cache;
  }
  return cache.db;
}

export function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

/**
 * Returns the configured Firebase Web Push VAPID public key (RFC 8292 P-256 public key).
 */
export function getFirebaseClientVapidKey(): string | null {
  const buildTimeKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY?.trim();
  if (buildTimeKey) return buildTimeKey;
  const runtimeKey =
    globalForFirebaseClient.__finguardFirebaseClient?.runtimeVapidKey?.trim();
  return runtimeKey || null;
}

/**
 * Reusable browser-only Firebase Cloud Messaging singleton.
 * Safely checks `isSupported()` before initializing so SSR and unsupported browsers never throw.
 */
export async function getFirebaseClientMessaging(): Promise<Messaging | null> {
  if (typeof window === "undefined") {
    return null;
  }
  if (!checkIsFirebaseClientConfigured()) {
    await hydrateRuntimeFirebasePublicConfig();
  }
  const app = getFirebaseClientApp();
  if (!app) return null;

  const cache = globalForFirebaseClient.__finguardFirebaseClient ?? {};
  if (cache.messaging) {
    return cache.messaging;
  }

  try {
    const supported = await isMessagingSupported();
    if (!supported) {
      return null;
    }
    const messaging = getMessaging(app);
    cache.messaging = messaging;
    globalForFirebaseClient.__finguardFirebaseClient = cache;
    return messaging;
  } catch {
    return null;
  }
}
