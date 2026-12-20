package ai.finguard.companion

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class UpiNotificationListenerService : NotificationListenerService() {

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val notification = sbn ?: return
        val pkg = notification.packageName ?: return

        if (pkg !in LocalFinancialSmsParser.SUPPORTED_UPI_PACKAGES) return

        val prefs = getSharedPreferences("finguard_companion_prefs", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("opt_in_upi_notifications", false)) return
        if (!prefs.getBoolean("pkg_enabled_$pkg", true)) return

        val extras = notification.notification?.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString().orEmpty()
        val combined = "$title: $text".trim()

        val sanitized = LocalFinancialSmsParser.sanitizeFinancialAlertOrNull(combined) ?: return

        scope.launch {
            FinGuardSyncClient.postSanitizedEvidence(
                channel = "android_upi_notification",
                appPackageOrSender = pkg,
                sanitizedAlertText = sanitized
            )
        }
    }
}
