export type NotificationCategory =
  | "suspicious_transaction"
  | "midnight_activity"
  | "large_unusual_payment"
  | "fraud_phishing_alert"
  | "low_safe_to_spend"
  | "salary_credited"
  | "emi_card_due"
  | "savings_goal_progress"
  | "upcoming_recurring_bill"
  | "system_test";

export type NotificationSeverity = "critical" | "warning" | "info" | "positive";

export type NotificationDeliveryChannel =
  | "fcm_http_v1"
  | "browser_local_sw"
  | "in_app_only";

export interface FcmRegisteredDevice {
  deviceId: string;
  /** Masked preview only for UI display (e.g. "fcm••••9a2b") */
  tokenPreview: string;
  /** Stored only inside owner-isolated Firestore doc or encrypted server memory */
  fcmToken?: string;
  deviceLabel: string;
  platform: "web" | "android";
  permissionState: "granted" | "denied" | "default";
  enabled: boolean;
  userAgentSummary?: string;
  createdAtIso: string;
  updatedAtIso: string;
  lastSeenAtIso: string;
}

export interface FinGuardNotificationItem {
  id: string;
  /** Deterministic key preventing duplicate alerts across reloads and re-imports */
  dedupeKey: string;
  category: NotificationCategory;
  severity: NotificationSeverity;
  /** Privacy-safe title safe for OS lock screens (zero amounts, balances, or account digits) */
  lockScreenTitle: string;
  /** Privacy-safe body safe for OS lock screens (zero amounts, balances, or account digits) */
  lockScreenBody: string;
  /** Contextual title visible only inside the authenticated FinGuard workspace */
  privateTitle: string;
  /** Contextual body visible only inside the authenticated FinGuard workspace */
  privateBody: string;
  actionHref: string;
  deliveryChannel: NotificationDeliveryChannel;
  fcmMessageId?: string;
  createdAtIso: string;
  readAtIso: string | null;
}

export type FcmDispatchOutcomeStatus =
  | "delivered_fcm_http_v1"
  | "deduplicated_skipped"
  | "no_active_devices"
  | "cross_project_iam_required"
  | "admin_credentials_unconfigured"
  | "stale_tokens_pruned"
  | "dispatch_error";

export interface FcmDispatchResult {
  deliveredViaFcmHttpV1: boolean;
  status: FcmDispatchOutcomeStatus;
  firebaseProjectId: string | null;
  credentialSource: "admin_service_account" | "cross_project_adc" | "unconfigured";
  deliveredCount: number;
  failedCount: number;
  messageIds: string[];
  staleDeviceIds: string[];
  diagnosticMessage: string;
}
