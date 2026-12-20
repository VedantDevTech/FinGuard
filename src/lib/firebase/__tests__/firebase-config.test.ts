import { afterEach, describe, expect, it, vi } from "vitest";

const mockApps: { name: string }[] = [];
const initializeAdminMock = vi.fn((_opts: unknown, name?: string) => {
  const appObj = { name: name ?? "[DEFAULT]" };
  mockApps.push(appObj);
  return appObj;
});
const certMock = vi.fn((input: unknown) => ({ kind: "cert", input }));
const adcMock = vi.fn(() => ({ kind: "adc" }));

vi.mock("firebase-admin/app", () => ({
  getApps: () => mockApps,
  initializeApp: (opts: unknown, name?: string) =>
    initializeAdminMock(opts, name),
  cert: (input: unknown) => certMock(input),
  applicationDefault: () => adcMock(),
}));

vi.mock("firebase-admin/auth", () => ({
  getAuth: vi.fn(() => ({ kind: "admin-auth" })),
}));

vi.mock("firebase-admin/firestore", () => ({
  getFirestore: vi.fn(() => ({ kind: "admin-firestore" })),
}));

import {
  FINGUARD_ADMIN_APP_NAME,
  getFirebaseAdminApp,
  getFirebaseAdminStatus,
  resolveExplicitFirebaseProjectId,
} from "../admin";
import { validateFinGuardEnvironment } from "../../env-validation";
import {
  checkIsFirebaseClientConfigured,
  getFirebaseClientApp,
  getFirebaseClientAuth,
  getFirebaseClientDb,
  getMissingFirebaseClientKeys,
} from "../client";

describe("Firebase Client & Cross-Project Admin Configuration", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
    mockApps.length = 0;
    initializeAdminMock.mockClear();
    certMock.mockClear();
    adcMock.mockClear();
  });

  it("Reports missing client keys and returns null gracefully without crashing when API key and App ID are blank", () => {
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY = "";
    process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN =
      "finguard-c7d39.firebaseapp.com";
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "finguard-c7d39";
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET =
      "finguard-c7d39.firebasestorage.app";
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID = "653041305906";
    process.env.NEXT_PUBLIC_FIREBASE_APP_ID = "";

    expect(getMissingFirebaseClientKeys()).toEqual([
      "NEXT_PUBLIC_FIREBASE_API_KEY",
      "NEXT_PUBLIC_FIREBASE_APP_ID",
    ]);
    expect(checkIsFirebaseClientConfigured()).toBe(false);
    expect(getFirebaseClientApp()).toBeNull();
    expect(getFirebaseClientAuth()).toBeNull();
    expect(getFirebaseClientDb()).toBeNull();
  });

  it("Explicitly targets Firebase project finguard-c7d39 and ignores Cloud Run host GOOGLE_CLOUD_PROJECT", () => {
    const crossProjectEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      GOOGLE_CLOUD_PROJECT: "geminisprints26pnq-4906",
      GCLOUD_PROJECT: "geminisprints26pnq-4906",
      FIREBASE_PROJECT_ID: "finguard-c7d39",
    };

    expect(resolveExplicitFirebaseProjectId(crossProjectEnv)).toBe(
      "finguard-c7d39"
    );

    const missingFirebaseEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "production",
      GOOGLE_CLOUD_PROJECT: "geminisprints26pnq-4906",
    };
    expect(resolveExplicitFirebaseProjectId(missingFirebaseEnv)).toBeNull();
  });

  it("Returns unconfigured status gracefully when server Admin credentials are not yet provided", () => {
    process.env.FIREBASE_PROJECT_ID = "finguard-c7d39";
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    process.env.FIREBASE_USE_ADC = "false";

    const status = getFirebaseAdminStatus(process.env);
    expect(status.configured).toBe(false);
    expect(status.mode).toBe("unconfigured");
    expect(status.projectId).toBe("finguard-c7d39");
    expect(getFirebaseAdminApp()).toBeNull();
  });

  it("Prevents duplicate Firebase Admin initialization across repeated HMR calls and enforces explicit projectId", () => {
    process.env.GOOGLE_CLOUD_PROJECT = "geminisprints26pnq-4906";
    process.env.FIREBASE_PROJECT_ID = "finguard-c7d39";
    process.env.FIREBASE_STORAGE_BUCKET = "finguard-c7d39.firebasestorage.app";
    process.env.FIREBASE_USE_ADC = "true";

    const first = getFirebaseAdminApp();
    const second = getFirebaseAdminApp();

    expect(first).not.toBeNull();
    expect(first).toBe(second);
    expect(initializeAdminMock).toHaveBeenCalledTimes(1);
    expect(initializeAdminMock).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: "finguard-c7d39",
        storageBucket: "finguard-c7d39.firebasestorage.app",
      }),
      FINGUARD_ADMIN_APP_NAME
    );
  });

  it("Validates required environment variable names without exposing values and detects cross-project separation", () => {
    const sampleEnv: NodeJS.ProcessEnv = {
      NODE_ENV: "development",
      NEXT_PUBLIC_FIREBASE_API_KEY: "test-key",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "finguard-c7d39.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "finguard-c7d39",
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "finguard-c7d39.firebasestorage.app",
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "653041305906",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:653041305906:web:test",
      FIREBASE_PROJECT_ID: "finguard-c7d39",
      GEMINI_API_KEY: "AQ.test-key",
      GEMINI_MODEL: "gemini-helium",
      GOOGLE_CLOUD_PROJECT: "geminisprints26pnq-4906",
      GOOGLE_CLOUD_REGION: "asia-south1",
      NEXT_PUBLIC_APP_NAME: "FinGuard AI",
      NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    };

    const report = validateFinGuardEnvironment(sampleEnv);
    expect(report.valid).toBe(true);
    expect(report.missingRequiredKeys).toEqual([]);
    expect(report.crossProjectSeparationActive).toBe(true);
    expect(report.missingOptionalServerKeys).toEqual([
      "FIREBASE_SERVICE_ACCOUNT_JSON",
      "FIREBASE_CLIENT_EMAIL",
      "FIREBASE_PRIVATE_KEY",
    ]);
  });
});
