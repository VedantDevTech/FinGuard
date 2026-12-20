package ai.finguard.companion

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val prefs = getSharedPreferences("finguard_companion_prefs", Context.MODE_PRIVATE)

        setContent {
            MaterialTheme {
                var smsEnabled by remember {
                    mutableStateOf(prefs.getBoolean("opt_in_sms_sync", false))
                }
                var upiEnabled by remember {
                    mutableStateOf(prefs.getBoolean("opt_in_upi_notifications", false))
                }

                Surface(modifier = Modifier.fillMaxSize()) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Text(
                            text = "FinGuard AI Companion",
                            style = MaterialTheme.typography.headlineSmall
                        )
                        Text(
                            text = "Opt-in local financial alert sync. OTPs, PINs, and personal messages never leave your device.",
                            style = MaterialTheme.typography.bodyMedium
                        )

                        Card(modifier = Modifier.fillMaxWidth()) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text("Bank Transaction SMS Sync")
                                    Text(
                                        "HDFC, SBI, ICICI, Axis, Kotak, BoB, PNB",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                Switch(
                                    checked = smsEnabled,
                                    onCheckedChange = {
                                        smsEnabled = it
                                        prefs.edit().putBoolean("opt_in_sms_sync", it).apply()
                                    }
                                )
                            }
                        }

                        Card(modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Row(horizontalArrangement = Arrangement.SpaceBetween) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text("UPI App Notification Corroboration")
                                        Text(
                                            "GPay, PhonePe, Paytm & BHIM",
                                            style = MaterialTheme.typography.bodySmall
                                        )
                                    }
                                    Switch(
                                        checked = upiEnabled,
                                        onCheckedChange = {
                                            upiEnabled = it
                                            prefs.edit().putBoolean("opt_in_upi_notifications", it).apply()
                                        }
                                    )
                                }
                                Spacer(modifier = Modifier.height(8.dp))
                                OutlinedButton(
                                    onClick = {
                                        startActivity(Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))
                                    }
                                ) {
                                    Text("Manage Android Notification Access")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/**
 * Play-Policy-Friendly Manual Share Fallback (requires ZERO SMS or Notification permissions).
 */
class ShareFallbackActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val sharedText = intent?.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
        val sanitized = LocalFinancialSmsParser.sanitizeFinancialAlertOrNull(sharedText)

        if (sanitized == null) {
            Toast.makeText(
                this,
                "Excluded: message contains an OTP or is not a financial alert.",
                Toast.LENGTH_LONG
            ).show()
            finish()
            return
        }

        CoroutineScope(Dispatchers.IO).launch {
            val ok = FinGuardSyncClient.postSanitizedEvidence(
                channel = "manual_share",
                appPackageOrSender = "android_share_sheet",
                sanitizedAlertText = sanitized
            )
            runOnUiThread {
                Toast.makeText(
                    this@ShareFallbackActivity,
                    if (ok) "Synced to FinGuard Inbox" else "Sign in to FinGuard Companion first",
                    Toast.LENGTH_SHORT
                ).show()
                finish()
            }
        }
    }
}
