import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from "firebase/app";
import { getAuth, GoogleAuthProvider, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

interface FirebaseClientCache {
  app?: FirebaseApp;
  auth?: Auth;
  db?: Firestore;
}

const globalForFirebaseClient = globalThis as typeof globalThis & {
  __finguardFirebaseClient?: FirebaseClientCache;
};

function readClientOptions(): FirebaseOptions {
  return {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY?.trim() || undefined,
    authDomain:
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN?.trim() || undefined,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim() || undefined,
    storageBucket:
      process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
    messagingSenderId:
      process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID?.trim() || undefined,
  };
}

/**
 * Returns the names (never values) of required client env variables that are missing.
 */
export function getMissingFirebaseClientKeys(): string[] {
  const opts = readClientOptions();
  const missing: string[] = [];
  if (!opts.apiKey) missing.push("NEXT_PUBLIC_FIREBASE_API_KEY");
  if (!opts.authDomain) missing.push("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
  if (!opts.projectId) missing.push("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
  if (!opts.appId) missing.push("NEXT_PUBLIC_FIREBASE_APP_ID");
  return missing;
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
