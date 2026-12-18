package com.quro.sql

import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.TextFieldValue
import com.quro.sql.data.network.PkceHelper
import com.quro.sql.ui.components.insertSqlToken
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.MessageDigest
import java.util.Base64

class PkceAndTokenTest {
    @Test
    fun pkceProducesValid43CharS256Challenge() {
        val pair = PkceHelper.generate()
        val regex = Regex("^[A-Za-z0-9_-]{43}$")
        assertTrue(regex.matches(pair.codeVerifier))
        assertTrue(regex.matches(pair.codeChallenge))
        assertNotEquals(pair.codeVerifier, pair.codeChallenge)

        val digest = MessageDigest.getInstance("SHA-256")
            .digest(pair.codeVerifier.toByteArray(Charsets.US_ASCII))
        val expected = Base64.getUrlEncoder().withoutPadding().encodeToString(digest)
        assertEquals(expected, pair.codeChallenge)
    }

    @Test
    fun insertSqlTokenRespectsWhitespaceAndCursor() {
        val start = TextFieldValue("SELECT", TextRange(6))
        val next = insertSqlToken(start, "FROM ")
        assertEquals("SELECT FROM ", next.text)
        assertEquals(12, next.selection.start)

        val semi = insertSqlToken(TextFieldValue("SELECT * FROM users", TextRange(19)), ";")
        assertEquals("SELECT * FROM users;", semi.text)
    }
}
