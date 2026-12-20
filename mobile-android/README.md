# FinGuard AI — Android Companion Application (`mobile-android/`)

Native **Kotlin + Jetpack Compose** companion project for opt-in Indian bank SMS and UPI notification corroboration with FinGuard AI (`POST /api/connections/companion-ingest`).

## Privacy & Google Play Policy Compliance

1. **100% Opt-In Controls**: Both `FinancialSmsReceiver` and `UpiNotificationListenerService` default to `false` until explicitly toggled on by the user.
2. **On-Device OTP & Personal Chat Exclusion (`LocalFinancialSmsParser.kt`)**: Messages containing OTPs, verification codes, UPI PINs, MPINs, CVVs, or non-financial personal conversations are dropped immediately in on-device RAM and **never** transmitted over the network.
3. **Supported UPI Packages**: `com.google.android.apps.nbu.paisa.user` (Google Pay), `com.phonepe.app` (PhonePe), `net.one97.paytm` (Paytm), and `in.org.npci.upiapp` (BHIM).
4. **Zero-Permission Manual Fallback (`ShareFallbackActivity`)**: Users who prefer not to grant `RECEIVE_SMS` or Notification Listener access can share individual bank SMS or UPI payment alerts directly to FinGuard via Android's native `ACTION_SEND` share sheet.
5. **Verified Firebase Authentication**: Authenticates against `finguard-c7d39` using a verified Firebase ID token (`emailVerified == true`) before calling `POST /api/connections/companion-ingest`.

## Building in Android Studio

1. Open `mobile-android/` in Android Studio Ladybug (JDK 17, Android SDK 35).
2. Download `google-services.json` for `ai.finguard.companion` from Firebase Console (`finguard-c7d39`) into `mobile-android/app/google-services.json` (excluded from Git).
3. Build & run on an Android 8.0+ (`minSdk 26`) device.
