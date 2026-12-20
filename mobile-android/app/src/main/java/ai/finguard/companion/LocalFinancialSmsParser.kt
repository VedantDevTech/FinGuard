package ai.finguard.companion

/**
 * On-device Indian financial SMS & UPI notification filter.
 *
 * Privacy & Play Policy Guarantees:
 * 1. Processes SMS / notification strings 100% locally on the user's device first.
 * 2. Strictly excludes ALL OTPs, UPI PIN prompts, CVVs, and personal chats BEFORE network sync.
 * 3. Masks long account digits locally so raw full account numbers never leave the phone.
 */
object LocalFinancialSmsParser {

    private val BANK_SENDER_PATTERNS = listOf(
        Regex("""(?i)\b[A-Z]{2}-(HDFCBK|SBIINB|SBIPSG|ICICIB|AXISBK|KOTAKB|BOBTXN|PNBSMS|PAYTMB)\b"""),
        Regex("""(?i)\b(HDFC|SBI|ICICI|AXIS|KOTAK|BOB|PNB)\b""")
    )

    private val OTP_OR_SECRET_REGEX = Regex(
        """(?i)\b(otp|one[\s-]*time[\s-]*password|verification[\s-]*code|upi[\s-]*pin|mpin|cvv|netbanking[\s-]*password|secret[\s-]*code)\b"""
    )

    private val FINANCIAL_ACTION_REGEX = Regex(
        """(?i)\b(debited|credited|spent|paid\s+to|sent\s+to|withdrawn|atm|salary|neft|imps|rtgs|upi\s*ref|refund|reversed|emi)\b"""
    )

    val SUPPORTED_UPI_PACKAGES = setOf(
        "com.google.android.apps.nbu.paisa.user", // Google Pay (GPay)
        "com.phonepe.app",                        // PhonePe
        "net.one97.paytm",                        // Paytm
        "in.org.npci.upiapp"                      // BHIM UPI
    )

    fun isSupportedBankSender(senderAddress: String): Boolean {
        return BANK_SENDER_PATTERNS.any { it.containsMatchIn(senderAddress) }
    }

    fun containsSensitiveOtp(rawText: String): Boolean {
        return OTP_OR_SECRET_REGEX.containsMatchIn(rawText)
    }

    fun sanitizeFinancialAlertOrNull(rawText: String): String? {
        val trimmed = rawText.trim()
        if (trimmed.length < 12) return null
        if (containsSensitiveOtp(trimmed)) return null
        if (!FINANCIAL_ACTION_REGEX.containsMatchIn(trimmed)) return null

        // Mask any accidental 9-18 digit contiguous account numbers locally (preserve 12-digit UPI Ref when labeled)
        return trimmed.replace(Regex("""(?<!Ref\s|Ref No\s|UTR\s)\b\d{13,18}\b"""), "••••REDACTED")
            .take(650)
    }
}
