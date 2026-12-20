import { z } from "zod";

export type PasswordStrengthTier = "empty" | "weak" | "fair" | "good" | "strong";

export interface PasswordStrengthAssessment {
  score: 0 | 1 | 2 | 3 | 4;
  tier: PasswordStrengthTier;
  label: string;
  checks: {
    minLength: boolean;
    hasLowerAndUpper: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
  isAcceptable: boolean;
}

/**
 * Evaluates password strength deterministically on the client without ever
 * storing or logging raw passwords.
 */
export function evaluatePasswordStrength(
  password: string
): PasswordStrengthAssessment {
  const checks = {
    minLength: password.length >= 8,
    hasLowerAndUpper: /[a-z]/.test(password) && /[A-Z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-z0-9\s]/.test(password),
  };

  if (!password) {
    return {
      score: 0,
      tier: "empty",
      label: "Enter a password",
      checks,
      isAcceptable: false,
    };
  }

  let rawScore = 0;
  if (checks.minLength) rawScore += 1;
  if (checks.hasLowerAndUpper) rawScore += 1;
  if (checks.hasNumber) rawScore += 1;
  if (checks.hasSymbol) rawScore += 1;

  // Cap at 1 ("Weak") if shorter than 8 characters
  const score = (!checks.minLength ? 1 : Math.max(1, rawScore)) as
    | 1
    | 2
    | 3
    | 4;

  const tierMap: Record<1 | 2 | 3 | 4, { tier: PasswordStrengthTier; label: string }> =
    {
      1: { tier: "weak", label: "Weak" },
      2: { tier: "fair", label: "Fair" },
      3: { tier: "good", label: "Good" },
      4: { tier: "strong", label: "Strong" },
    };

  return {
    score,
    tier: tierMap[score].tier,
    label: tierMap[score].label,
    checks,
    isAcceptable: checks.minLength && score >= 2,
  };
}

export const emailSignInSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address."),
  password: z.string().min(1, "Please enter your password."),
  rememberMe: z.boolean().default(true),
});

export const emailSignUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Please enter your full name (at least 2 characters).")
      .max(80, "Full name cannot exceed 80 characters."),
    email: z
      .string()
      .trim()
      .min(1, "Please enter your email address.")
      .email("Please enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters long.")
      .max(128, "Password cannot exceed 128 characters."),
    confirmPassword: z.string().min(1, "Please confirm your password."),
    acceptTerms: z.boolean().refine((v) => v === true, {
      message: "Please accept the Terms and Privacy Policy to create an account.",
    }),
  })
  .superRefine((val, ctx) => {
    const strength = evaluatePasswordStrength(val.password);
    if (!strength.isAcceptable) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["password"],
        message:
          "Choose a stronger password (8+ characters including letters and numbers or symbols).",
      });
    }
    if (val.password !== val.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "Passwords do not match.",
      });
    }
  });

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Please enter your email address.")
    .email("Please enter a valid email address."),
});
