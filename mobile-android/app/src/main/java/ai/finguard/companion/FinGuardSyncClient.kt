package ai.finguard.companion

import com.google.firebase.auth.FirebaseAuth
import kotlinx.coroutines.tasks.await
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.time.Instant

object FinGuardSyncClient {

    suspend fun postSanitizedEvidence(
        channel: String,
        appPackageOrSender: String,
        sanitizedAlertText: String
    ): Boolean {
        val currentUser = FirebaseAuth.getInstance().currentUser ?: return false
        if (!currentUser.isEmailVerified) return false

        val tokenResult = runCatching { currentUser.getIdToken(false).await() }.getOrNull()
        val idToken = tokenResult?.token ?: return false

        return runCatching {
            val endpoint = URL("${BuildConfig.FINGUARD_API_BASE_URL}/api/connections/companion-ingest")
            val conn = (endpoint.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 12_000
                readTimeout = 15_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Authorization", "Bearer $idToken")
            }

            val body = JSONObject().apply {
                put("channel", channel)
                put("appPackageOrSender", appPackageOrSender)
                put("sanitizedAlertText", sanitizedAlertText)
                put("deviceTimestampIso", Instant.now().toString())
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(body.toString())
            }

            val status = conn.responseCode
            conn.disconnect()
            status in 200..299
        }.getOrDefault(false)
    }
}
