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
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type AuthCredential,
  type User,
} from "firebase/auth";
import { fetchUserRootStatus } from "@/features/persistence/firestore-ledger-service";
import {
  checkIsFirebaseClientConfigured,
  createGoogleProvider,
  getFirebaseClientAuth,
  getMissingFirebaseClientKeys,
  hydrateRuntimeFirebasePublicConfig,
} from "./firebase-client";
import {
  GENERIC_PASSWORD_RESET_MESSAGE,
  isFirebaseUserVerified,
  mapFirebaseAuthErrorCode,
} from "./auth-helpers";

export {
  GENERIC_PASSWORD_RESET_MESSAGE,
  isFirebaseUserVerified,
  mapFirebaseAuthErrorCode,
  type FormattedFirebaseAuthError,
} from "./auth-helpers";

export interface AuthProfile {
  uid: string;
  displayName: string;
  email: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  providerIds: string[];
}

export type OnboardingStateStatus = "unknown" | "incomplete" | "completed";

export type AuthDestination = "/verify-email" | "/onboarding" | "/dashboard";

export interface SignInOutcome {
  ok: boolean;
  cancelled?: boolean;
  emailAlreadyInUse?: boolean;
  requiresExistingPasswordLink?: boolean;
  destination?: AuthDestination;
  errorMessage?: string;
}

function extractAuthErrorCode(err: unknown): string {
  return typeof err === "object" && err !== null && "code" in err
    ? String((err as { code?: unknown }).code)
    : "";
}

function mapFirebaseUser(
  fbUser: User,
  overrideDisplayName?: string
): AuthProfile {
  const fallbackName = fbUser.email?.split("@")[0] ?? "Account Holder";
  const providerIds = fbUser.providerData
    .map((p) => p?.providerId)
    .filter((id): id is string => Boolean(id));

  return {
    uid: fbUser.uid,
    displayName:
      overrideDisplayName?.trim() || fbUser.displayName?.trim() || fallbackName,
    email: fbUser.email,
    photoURL: fbUser.photoURL,
    emailVerified: isFirebaseUserVerified(fbUser),
    providerIds,
  };
}

interface AuthContextValue {
  user: AuthProfile | null;
  loading: boolean;
  onboardingStatus: OnboardingStateStatus;
  isConfigured: boolean;
  missingClientKeys: string[];
  hasPendingGoogleLink: boolean;
  hasPendingPasswordLink: boolean;
  pendingLinkEmail: string | null;
  signInWithGoogle: (rememberMe?: boolean) => Promise<SignInOutcome>;
  signInWithEmail: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<SignInOutcome>;
  registerWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<SignInOutcome>;
  linkPendingPasswordAfterGoogleAuth: () => Promise<SignInOutcome>;
  resendVerificationEmail: () => Promise<{ ok: boolean; message: string }>;
  refreshEmailVerification: () => Promise<{
    verified: boolean;
    destination?: "/onboarding" | "/dashboard";
    message: string;
  }>;
  requestPasswordReset: (
    email: string
  ) => Promise<{ ok: boolean; message: string }>;
  clearPendingLink: () => void;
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
  hasPendingGoogleLink: false,
  hasPendingPasswordLink: false,
  pendingLinkEmail: null,
  signInWithGoogle: async () => ({
    ok: false,
    errorMessage: "Authentication is not initialized.",
  }),
  signInWithEmail: async () => ({
    ok: false,
    errorMessage: "Authentication is not initialized.",
  }),
  registerWithEmail: async () => ({
    ok: false,
    errorMessage: "Authentication is not initialized.",
  }),
  linkPendingPasswordAfterGoogleAuth: async () => ({
    ok: false,
    errorMessage: "Authentication is not initialized.",
  }),
  resendVerificationEmail: async () => ({
    ok: false,
    message: "Authentication is not initialized.",
  }),
  refreshEmailVerification: async () => ({
    verified: false,
    message: "Authentication is not initialized.",
  }),
  requestPasswordReset: async () => ({
    ok: false,
    message: "Authentication is not initialized.",
  }),
  clearPendingLink: () => {},
  signOutUser: async () => {},
  getIdToken: async () => null,
  refreshOnboardingStatus: async () => "unknown",
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [isConfigured, setIsConfigured] = useState<boolean>(() =>
    checkIsFirebaseClientConfigured()
  );
  const [missingClientKeys, setMissingClientKeys] = useState<string[]>(() =>
    getMissingFirebaseClientKeys()
  );

  const [user, setUser] = useState<AuthProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [onboardingStatus, setOnboardingStatus] =
    useState<OnboardingStateStatus>("unknown");

  // Ephemeral in-memory cross-provider linking state (NEVER persisted to localStorage or Firestore)
  const [hasPendingGoogleLink, setHasPendingGoogleLink] = useState(false);
  const [hasPendingPasswordLink, setHasPendingPasswordLink] = useState(false);
  const [pendingLinkEmail, setPendingLinkEmail] = useState<string | null>(null);

  const fbUserRef = useRef<User | null>(null);
  const pendingGoogleCredRef = useRef<AuthCredential | null>(null);
  const pendingPasswordCredRef = useRef<AuthCredential | null>(null);

  const clearPendingLink = useCallback(() => {
    pendingGoogleCredRef.current = null;
    pendingPasswordCredRef.current = null;
    setHasPendingGoogleLink(false);
    setHasPendingPasswordLink(false);
    setPendingLinkEmail(null);
  }, []);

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
    let active = true;
    let unsubscribe: (() => void) | null = null;

    const bootstrapAuth = async () => {
      let configured = checkIsFirebaseClientConfigured();
      if (!configured) {
        configured = await hydrateRuntimeFirebasePublicConfig();
      }
      if (!active) return;

      setIsConfigured(configured);
      setMissingClientKeys(getMissingFirebaseClientKeys());

      const auth = getFirebaseClientAuth();
      if (!auth) {
        setLoading(false);
        return;
      }

      unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        if (!active) return;
        fbUserRef.current = fbUser;
        if (!fbUser) {
          setUser(null);
          setOnboardingStatus("unknown");
          setLoading(false);
          return;
        }

        const mapped = mapFirebaseUser(fbUser);
        setUser(mapped);

        // Only query personal Firestore documents AFTER email verification is satisfied
        if (mapped.emailVerified) {
          await checkUidOnboarding(fbUser.uid);
        } else {
          setOnboardingStatus("incomplete");
        }
        setLoading(false);
      });
    };

    void bootstrapAuth();

    return () => {
      active = false;
      if (unsubscribe) unsubscribe();
    };
  }, [checkUidOnboarding]);

  const signInWithGoogle = useCallback(
    async (rememberMe = true): Promise<SignInOutcome> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        return {
          ok: false,
          errorMessage: `Authentication awaits client configuration (${missingClientKeys.join(", ")}).`,
        };
      }

      try {
        await setPersistence(
          auth,
          rememberMe ? browserLocalPersistence : browserSessionPersistence
        );
        const credential = await signInWithPopup(auth, createGoogleProvider());
        fbUserRef.current = credential.user;
        const mapped = mapFirebaseUser(credential.user);
        setUser(mapped);
        clearPendingLink();

        if (!mapped.emailVerified) {
          setOnboardingStatus("incomplete");
          return {
            ok: true,
            destination: "/verify-email",
          };
        }

        const additional = getAdditionalUserInfo(credential);
        const status = await checkUidOnboarding(credential.user.uid);
        const shouldOnboard =
          Boolean(additional?.isNewUser) || status !== "completed";

        return {
          ok: true,
          destination: shouldOnboard ? "/onboarding" : "/dashboard",
        };
      } catch (err) {
        const code = extractAuthErrorCode(err);
        if (code === "auth/account-exists-with-different-credential") {
          const googleCred = GoogleAuthProvider.credentialFromError(
            err as Parameters<typeof GoogleAuthProvider.credentialFromError>[0]
          );
          const customEmail =
            typeof err === "object" &&
            err !== null &&
            "customData" in err &&
            typeof (err as { customData?: { email?: unknown } }).customData
              ?.email === "string"
              ? ((err as { customData: { email: string } }).customData.email ??
                null)
              : null;

          if (googleCred) {
            pendingGoogleCredRef.current = googleCred;
            setHasPendingGoogleLink(true);
            setPendingLinkEmail(customEmail);
          }
        }

        const formatted = mapFirebaseAuthErrorCode(code);
        return {
          ok: false,
          cancelled: formatted.cancelled,
          requiresExistingPasswordLink: formatted.requiresExistingPasswordLink,
          errorMessage: formatted.message,
        };
      }
    },
    [checkUidOnboarding, clearPendingLink, missingClientKeys]
  );

  const signInWithEmail = useCallback(
    async (
      email: string,
      password: string,
      rememberMe = true
    ): Promise<SignInOutcome> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        return {
          ok: false,
          errorMessage: `Authentication awaits client configuration in .env.local (${missingClientKeys.join(", ")}).`,
        };
      }

      const normalizedEmail = email.trim().toLowerCase();

      try {
        await setPersistence(
          auth,
          rememberMe ? browserLocalPersistence : browserSessionPersistence
        );

        const credential = await signInWithEmailAndPassword(
          auth,
          normalizedEmail,
          password
        );

        // If the user previously initiated Google Sign-In on this email, link Google AFTER password verification!
        if (
          pendingGoogleCredRef.current &&
          (!pendingLinkEmail ||
            pendingLinkEmail.toLowerCase() === normalizedEmail)
        ) {
          try {
            await linkWithCredential(
              credential.user,
              pendingGoogleCredRef.current
            );
          } catch {
            // Non-fatal if already linked; preserve existing UID session
          } finally {
            clearPendingLink();
          }
        } else {
          clearPendingLink();
        }

        await reload(credential.user);
        fbUserRef.current = credential.user;
        const mapped = mapFirebaseUser(credential.user);
        setUser(mapped);

        if (!mapped.emailVerified) {
          return {
            ok: true,
            destination: "/verify-email",
          };
        }

        await credential.user.getIdToken(true);
        const status = await checkUidOnboarding(credential.user.uid);
        return {
          ok: true,
          destination: status === "completed" ? "/dashboard" : "/onboarding",
        };
      } catch (err) {
        const formatted = mapFirebaseAuthErrorCode(extractAuthErrorCode(err));
        return {
          ok: false,
          errorMessage: formatted.message,
        };
      }
    },
    [checkUidOnboarding, clearPendingLink, missingClientKeys, pendingLinkEmail]
  );

  const registerWithEmail = useCallback(
    async (params: {
      fullName: string;
      email: string;
      password: string;
    }): Promise<SignInOutcome> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        return {
          ok: false,
          errorMessage: `Authentication awaits client configuration in .env.local (${missingClientKeys.join(", ")}).`,
        };
      }

      const trimmedName = params.fullName.trim();
      const normalizedEmail = params.email.trim().toLowerCase();

      try {
        await setPersistence(auth, browserLocalPersistence);
        const credential = await createUserWithEmailAndPassword(
          auth,
          normalizedEmail,
          params.password
        );

        await updateProfile(credential.user, {
          displayName: trimmedName,
        });

        await sendEmailVerification(credential.user);

        fbUserRef.current = credential.user;
        setUser(mapFirebaseUser(credential.user, trimmedName));
        setOnboardingStatus("incomplete");
        clearPendingLink();

        return {
          ok: true,
          destination: "/verify-email",
        };
      } catch (err) {
        const code = extractAuthErrorCode(err);
        if (code === "auth/email-already-in-use") {
          // Hold credential only in ephemeral memory so the user may verify ownership via Google Sign-In to link
          pendingPasswordCredRef.current = EmailAuthProvider.credential(
            normalizedEmail,
            params.password
          );
          setHasPendingPasswordLink(true);
          setPendingLinkEmail(normalizedEmail);
        }

        const formatted = mapFirebaseAuthErrorCode(code);
        return {
          ok: false,
          emailAlreadyInUse: formatted.emailAlreadyInUse,
          errorMessage: formatted.message,
        };
      }
    },
    [clearPendingLink, missingClientKeys]
  );

  const linkPendingPasswordAfterGoogleAuth =
    useCallback(async (): Promise<SignInOutcome> => {
      const auth = getFirebaseClientAuth();
      const pendingCred = pendingPasswordCredRef.current;
      if (!auth || !pendingCred) {
        return {
          ok: false,
          errorMessage: "No pending password credential available to link.",
        };
      }

      try {
        await setPersistence(auth, browserLocalPersistence);
        const googleResult = await signInWithPopup(
          auth,
          createGoogleProvider()
        );

        if (
          pendingLinkEmail &&
          googleResult.user.email?.toLowerCase() !==
            pendingLinkEmail.toLowerCase()
        ) {
          clearPendingLink();
          return {
            ok: false,
            errorMessage: `Please sign in with the Google account matching ${pendingLinkEmail} to link your password.`,
          };
        }

        await linkWithCredential(googleResult.user, pendingCred);
        clearPendingLink();

        await reload(googleResult.user);
        await googleResult.user.getIdToken(true);
        fbUserRef.current = googleResult.user;
        setUser(mapFirebaseUser(googleResult.user));

        const status = await checkUidOnboarding(googleResult.user.uid);
        return {
          ok: true,
          destination: status === "completed" ? "/dashboard" : "/onboarding",
        };
      } catch (err) {
        const formatted = mapFirebaseAuthErrorCode(extractAuthErrorCode(err));
        return {
          ok: false,
          cancelled: formatted.cancelled,
          errorMessage: formatted.message,
        };
      }
    }, [checkUidOnboarding, clearPendingLink, pendingLinkEmail]);

  const resendVerificationEmail = useCallback(async (): Promise<{
    ok: boolean;
    message: string;
  }> => {
    const current = fbUserRef.current ?? getFirebaseClientAuth()?.currentUser;
    if (!current) {
      return {
        ok: false,
        message: "Please sign in first to request a verification email.",
      };
    }

    try {
      await sendEmailVerification(current);
      return {
        ok: true,
        message: `Verification link sent to ${current.email ?? "your email"}. Check your inbox and spam folder.`,
      };
    } catch (err) {
      const formatted = mapFirebaseAuthErrorCode(extractAuthErrorCode(err));
      return {
        ok: false,
        message: formatted.message,
      };
    }
  }, []);

  const refreshEmailVerification = useCallback(async (): Promise<{
    verified: boolean;
    destination?: "/onboarding" | "/dashboard";
    message: string;
  }> => {
    const current = fbUserRef.current ?? getFirebaseClientAuth()?.currentUser;
    if (!current) {
      return {
        verified: false,
        message: "Your session expired. Please sign in again.",
      };
    }

    try {
      await reload(current);
      fbUserRef.current = current;
      const verified = isFirebaseUserVerified(current);

      if (!verified) {
        setUser(mapFirebaseUser(current));
        return {
          verified: false,
          message:
            "Email verification has not been detected yet. Click the verification link in your email, wait a moment, and try again.",
        };
      }

      // Force-refresh Firebase ID token so email_verified=true propagates immediately to Firestore & API routes
      await current.getIdToken(true);
      setUser(mapFirebaseUser(current));
      const status = await checkUidOnboarding(current.uid);
      const destination = status === "completed" ? "/dashboard" : "/onboarding";

      return {
        verified: true,
        destination,
        message: "Email verified! Opening your FinGuard workspace...",
      };
    } catch (err) {
      const formatted = mapFirebaseAuthErrorCode(extractAuthErrorCode(err));
      return {
        verified: false,
        message: formatted.message,
      };
    }
  }, [checkUidOnboarding]);

  const requestPasswordReset = useCallback(
    async (email: string): Promise<{ ok: boolean; message: string }> => {
      const auth = getFirebaseClientAuth();
      if (!auth) {
        return {
          ok: false,
          message: `Password reset awaits client configuration in .env.local (${missingClientKeys.join(", ")}).`,
        };
      }

      const normalizedEmail = email.trim().toLowerCase();
      try {
        await sendPasswordResetEmail(auth, normalizedEmail);
        return {
          ok: true,
          message: GENERIC_PASSWORD_RESET_MESSAGE,
        };
      } catch (err) {
        const code = extractAuthErrorCode(err);
        // Never reveal whether an email exists in the system
        if (code === "auth/user-not-found" || code === "auth/invalid-credential") {
          return {
            ok: true,
            message: GENERIC_PASSWORD_RESET_MESSAGE,
          };
        }

        const formatted = mapFirebaseAuthErrorCode(code);
        return {
          ok: false,
          message: formatted.message,
        };
      }
    },
    [missingClientKeys]
  );

  const signOutUser = useCallback(async () => {
    const auth = getFirebaseClientAuth();
    if (auth) {
      await signOut(auth);
    }
    clearPendingLink();
    fbUserRef.current = null;
    setUser(null);
    setOnboardingStatus("unknown");
  }, [clearPendingLink]);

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
      if (!user || !user.emailVerified) return "unknown";
      return checkUidOnboarding(user.uid);
    }, [checkUidOnboarding, user]);

  const value = useMemo(
    () => ({
      user,
      loading,
      onboardingStatus,
      isConfigured,
      missingClientKeys,
      hasPendingGoogleLink,
      hasPendingPasswordLink,
      pendingLinkEmail,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      linkPendingPasswordAfterGoogleAuth,
      resendVerificationEmail,
      refreshEmailVerification,
      requestPasswordReset,
      clearPendingLink,
      signOutUser,
      getIdToken,
      refreshOnboardingStatus,
    }),
    [
      clearPendingLink,
      getIdToken,
      hasPendingGoogleLink,
      hasPendingPasswordLink,
      isConfigured,
      linkPendingPasswordAfterGoogleAuth,
      loading,
      missingClientKeys,
      onboardingStatus,
      pendingLinkEmail,
      refreshEmailVerification,
      refreshOnboardingStatus,
      registerWithEmail,
      requestPasswordReset,
      resendVerificationEmail,
      signInWithEmail,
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
