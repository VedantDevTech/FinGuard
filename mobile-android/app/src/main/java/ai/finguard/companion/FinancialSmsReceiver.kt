package ai.finguard.companion

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class FinancialSmsReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val prefs = context.getSharedPreferences("finguard_companion_prefs", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("opt_in_sms_sync", false)) {
            // Strictly opt-in: ignore unless user explicitly enabled SMS sync
            return
        }

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
        val sender = messages.firstOrNull()?.displayOriginatingAddress.orEmpty()
        if (!LocalFinancialSmsParser.isSupportedBankSender(sender)) return

        val combinedBody = messages.joinToString(separator = "") { it.displayMessageBody.orEmpty() }
        val sanitized = LocalFinancialSmsParser.sanitizeFinancialAlertOrNull(combinedBody) ?: return

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                FinGuardSyncClient.postSanitizedEvidence(
                    channel = "android_sms",
                    appPackageOrSender = sender,
                    sanitizedAlertText = sanitized
                )
            } finally {
                pendingResult.finish()
            }
        }
    }
}
