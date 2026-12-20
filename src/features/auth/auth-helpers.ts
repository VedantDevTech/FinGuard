import type { User } from "firebase/auth";

export interface FormattedFirebaseAuthError {
  cancelled: boolean;
  emailAlreadyInUse: boolean;
  requiresExistingPasswordLink: boolean;
  message: string;
}

export const GENERIC_PASSWORD_RESET_MESSAGE =
  "If an account is associated with that email address, we've sent password reset instructions. Please check your inbox and spam folder.";

/**
 * Maps Firebase Authentication error codes to clear, user-safe messages
 * without leaking internal stack traces or enumerating accounts inappropriately.
 */
export function mapFirebaseAuthErrorCode(
  code: string
): FormattedFirebaseAuthError {
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return {
        cancelled: true,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Google sign-in window was closed before completing. Try again whenever you are ready.",
      };
    case "auth/popup-blocked":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Your browser blocked the sign-in popup. Allow popups for this site and try again.",
      };
    case "auth/invalid-credential":
    case "auth/invalid-login-credentials":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Incorrect email or password. If you created your account with Google, click Continue with Google below.",
      };
    case "auth/invalid-email":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message: "Please enter a valid email address.",
      };
    case "auth/email-already-in-use":
      return {
        cancelled: false,
        emailAlreadyInUse: true,
        requiresExistingPasswordLink: false,
        message:
          "An account with this email already exists. Sign in with your existing method, or verify with Google below to link this password to your profile.",
      };
    case "auth/account-exists-with-different-credential":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: true,
        message:
          "An account already exists for this email with password sign-in. Sign in with your password once to securely link Google Sign-In to your existing profile.",
      };
    case "auth/weak-password":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Password is too weak. Choose at least 8 characters with letters and numbers or symbols.",
      };
    case "auth/too-many-requests":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Too many attempts detected. For your account security, please wait a few minutes or reset your password.",
      };
    case "auth/user-disabled":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "This account has been disabled. Contact support if you need assistance.",
      };
    case "auth/network-request-failed":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Network connection interrupted. Check your internet connection and retry.",
      };
    case "auth/operation-not-allowed":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Email/Password sign-in is not yet enabled in Firebase Console (finguard-c7d39 → Authentication → Sign-in method → Enable Email/Password).",
      };
    case "auth/unauthorized-domain":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "This domain is not yet authorized in Firebase Console (Authentication → Settings → Authorized domains).",
      };
    case "auth/credential-already-in-use":
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "This sign-in credential is already linked to an existing FinGuard account.",
      };
    default:
      return {
        cancelled: false,
        emailAlreadyInUse: false,
        requiresExistingPasswordLink: false,
        message:
          "Unable to complete authentication right now. Please check your details and try again.",
      };
  }
}

export function isFirebaseUserVerified(fbUser: User): boolean {
  if (fbUser.emailVerified) {
    return true;
  }
  const hasGoogleProvider = fbUser.providerData.some(
    (p) => p?.providerId === "google.com"
  );
  return hasGoogleProvider && fbUser.emailVerified !== false;
}
