"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  browserLocalPersistence,
  getAdditionalUserInfo,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { fetchUserRootStatus } from "@/features/persistence/firestore-ledger-service";
import {
  checkIsFirebaseClientConfigured,
  createGoogleProvider,
  getFirebaseClientAuth,
  getMissingFirebaseClientKeys,
} from "./firebase-client";

export interface AuthProfile {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
}

export type OnboardingStateStatus = "unknown" | "incomplete" | "completed";

export interface SignInOutcome {
  ok: boolean;
  cancelled?: boolean;
  destination?: "/onboarding" | "/dashboard";
  errorMessage?: string;
}

interface AuthContextValue {
  user: AuthProfile | null;
  loading: boolean;
  onboardingStatus: OnboardingStateStatus;
  isConfigured: boolean;
  missingClientKeys: string[];
  signInWithGoogle: () => Promise<SignInOutcome>;
  signOutUser: () => Promise<void>;
  getIdToken: () => Promise<string | null>;
  refreshOnboardingStatus: () => Promise<OnboardingStateStatus>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: false,
  onboardingStatus: "unknown",
  isConfigured: false,
  missingClientKeys: [],
  signInWithGoogle: async () => ({
    ok: false,
    errorMessage: "Authentication is not initialized.",
  }),
  signOutUser: async () => {},
  getIdToken: async () => null,
  refreshOnboardingStatus: async () => "unknown",
});

function mapFirebaseUser(fbUser: User): AuthProfile {
  const fallbackName = fbUser.email?.split("@")[0] ?? "Account Holder";
  return {
    uid: fbUser.uid,
    displayName: fbUser.displayName?.trim() || fallbackName,
    email: fbUser.email,
    photoURL: fbUser.photoURL,
  };
}

function formatFirebaseAuthError(err: unknown): {
  cancelled: boolean;
  message: string;
} {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";

  if (
    code === "auth/popup-closed-by-user" ||
    code === "auth/cancelled-popup-request"
  ) {
    return {
      cancelled: true,
      message:
        "Google sign-in window was closed before completing. Click Continue with Google whenever you are ready.",
    };
  }
  if (code === "auth/popup-blocked") {
    return {
      cancelled: false,
      message:
        "Your browser blocked the sign-in popup. Allow popups for this site and try again.",
    };
  }
  if (code === "auth/network-request-failed") {
    return {
      cancelled: false,
      message:
        "Network connection interrupted during Google sign-in. Check your connection and retry.",
    };
  }
  if (code === "auth/unauthorized-domain") {
    return {
      cancelled: false,
      message:
        "This domain is not yet authorized in Firebase Console (Authentication → Settings → Authorized domains).",
    };
  }

  return {
    cancelled: false,
    message:
      "Unable to complete Google sign-in right now. Please verify configuration and try again.",
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isConfigured = checkIsFirebaseClientConfigured();
  const missingClientKeys = useMemo(() => getMissingFirebaseClientKeys(), []);

  const [user, setUser] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(isConfigured);
  const [onboardingStatus, setOnboardingStatus] =
    useState<OnboardingStateStatus>("unknown");
  const fbUserRef = useRef<User | null>(null);

  const checkUidOnboarding = useCallback(
    async (uid: string): Promise<OnboardingStateStatus> => {
      try {
        const rootDoc = await fetchUserRootStatus(uid);
        const status: OnboardingStateStatus = rootDoc?.onboardingCompleted
          ? "completed"
          : "incomplete";
        setOnboardingStatus(status);
        return status;
      } catch {
        setOnboardingStatus("incomplete");
        return "incomplete";
      }
    },
    []
  );

  useEffect(() => {
    const auth = getFirebaseClientAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    void setPersistence(auth, browserLocalPersistence).catch(() => {});

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      fbUserRef.current = fbUser;
      if (!fbUser) {
        setUser(null);
        setOnboardingStatus("unknown");
        setLoading(false);
        return;
      }

      setUser(mapFirebaseUser(fbUser));
      await checkUidOnboarding(fbUser.uid);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [checkUidOnboarding]);

  const signInWithGoogle = useCallback(async (): Promise<SignInOutcome> => {
    const auth = getFirebaseClientAuth();
    if (!auth) {
      return {
        ok: false,
        errorMessage: `Google Authentication awaits remaining client configuration in .env.local (${missingClientKeys.join(", ")}).`,
      };
    }

    try {
      await setPersistence(auth, browserLocalPersistence);
      const credential = await signInWithPopup(auth, createGoogleProvider());
      fbUserRef.current = credential.user;
      setUser(mapFirebaseUser(credential.user));

      const additional = getAdditionalUserInfo(credential);
      const status = await checkUidOnboarding(credential.user.uid);
      const shouldOnboard =
        Boolean(additional?.isNewUser) || status !== "completed";

      return {
        ok: true,
        destination: shouldOnboard ? "/onboarding" : "/dashboard",
      };
    } catch (err) {
      const formatted = formatFirebaseAuthError(err);
      return {
        ok: false,
        cancelled: formatted.cancelled,
        errorMessage: formatted.message,
      };
    }
  }, [checkUidOnboarding, missingClientKeys]);

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseClientAuth();
    if (auth) {
      await signOut(auth);
    }
    fbUserRef.current = null;
    setUser(null);
    setOnboardingStatus("unknown");
  }, []);

  const getIdToken = useCallback(async (): Promise<string | null> => {
    const current = fbUserRef.current ?? getFirebaseClientAuth()?.currentUser;
    if (!current) return null;
    try {
      return await current.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const refreshOnboardingStatus =
    useCallback(async (): Promise<OnboardingStateStatus> => {
      if (!user) return "unknown";
      return checkUidOnboarding(user.uid);
    }, [checkUidOnboarding, user]);

  const value = useMemo(
    () => ({
      user,
      loading,
      onboardingStatus,
      isConfigured,
      missingClientKeys,
      signInWithGoogle,
      signOutUser,
      getIdToken,
      refreshOnboardingStatus,
    }),
    [
      getIdToken,
      isConfigured,
      loading,
      missingClientKeys,
      onboardingStatus,
      refreshOnboardingStatus,
      signInWithGoogle,
      signOutUser,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
