package com.quro.sql.data.network

import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64

data class PkcePair(
    val codeVerifier: String,
    val codeChallenge: String,
)

object PkceHelper {
    private val encoder = Base64.getUrlEncoder().withoutPadding()
    private val random = SecureRandom()

    fun generate(): PkcePair {
        val bytes = ByteArray(32)
        random.nextBytes(bytes)
        val verifier = encoder.encodeToString(bytes)
        val challengeBytes = MessageDigest.getInstance("SHA-256")
            .digest(verifier.toByteArray(Charsets.US_ASCII))
        val challenge = encoder.encodeToString(challengeBytes)
        return PkcePair(codeVerifier = verifier, codeChallenge = challenge)
    }
}
