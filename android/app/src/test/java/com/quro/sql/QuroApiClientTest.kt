package com.quro.sql

import com.quro.sql.data.network.ApiOutcome
import com.quro.sql.data.network.QuroApiClient
import com.quro.sql.data.network.QuroCookieStore
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class QuroApiClientTest {
    private lateinit var server: MockWebServer
    private lateinit var cookieStore: QuroCookieStore
    private lateinit var api: QuroApiClient

    @Before
    fun setup() {
        server = MockWebServer()
        server.start()
        cookieStore = QuroCookieStore()
        val baseUrl = server.url("").toString().trimEnd('/')
        api = QuroApiClient(cookieStore) { baseUrl }
    }

    @After
    fun teardown() {
        server.shutdown()
    }

    @Test
    fun topicsAndDatasetsFallbackOn404() = runTest {
        server.enqueue(MockResponse().setResponseCode(404).setBody("""{"ok":false}"""))
        server.enqueue(MockResponse().setResponseCode(404).setBody("""{"ok":false}"""))

        val topics = api.getTopics()
        val datasets = api.getDatasets()

        assertTrue(topics is ApiOutcome.Success)
        assertEquals(12, (topics as ApiOutcome.Success).value.size)
        assertTrue(datasets is ApiOutcome.Success)
        assertEquals(15, (datasets as ApiOutcome.Success).value.size)
    }

    @Test
    fun exchangeSetsSessionCookieAndSendsOriginOnSubmit() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Set-Cookie", "quro_session=tok_123; Path=/; HttpOnly; SameSite=lax")
                .setBody(
                    """{"ok":true,"data":{"user":{"id":"u1","email":"dev@example.com","displayName":"Dev","role":"user","timezone":"UTC"}}}""",
                ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """{"verdict":"correct","passed":3,"total":3,"runtimeMs":14,"xpAwarded":20,"solutionSaved":true}""",
                ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""{"ok":true,"data":{}}"""),
        )

        val loginRes = api.exchangeGoogleMobileCode("sealed.code.here", "verifier_43_chars__________________________")
        assertTrue(loginRes is ApiOutcome.Success)
        assertEquals("dev@example.com", (loginRes as ApiOutcome.Success).value.email)

        val submitRes = api.submitQuestion("select-all-departments", "SELECT * FROM departments;", "11111111-1111-1111-1111-111111111111")
        assertTrue(submitRes is ApiOutcome.Success)
        assertEquals("correct", (submitRes as ApiOutcome.Success).value.verdict)
        assertEquals(20, submitRes.value.xpAwarded)

        server.takeRequest() // exchange
        val submitReq = server.takeRequest()
        assertEquals(api.currentBaseUrl(), submitReq.getHeader("Origin"))
        assertTrue(submitReq.getHeader("Cookie")?.contains("quro_session=tok_123") == true)

        val host = server.hostName
        assertTrue(cookieStore.hasCookie(host, "quro_session"))
        api.logout()
        assertFalse(cookieStore.hasCookie(host, "quro_session"))
    }

    @Test
    fun runQuestionParsesTabularRowsAndErrors() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """{"success":true,"columns":["id","name"],"rows":[[1,"Engineering"],[2,null]],"rowCount":2,"truncated":false,"executionTimeMs":9}""",
                ),
        )

        val res = api.runQuestion("select-all-departments", "SELECT id, name FROM departments;")
        assertTrue(res is ApiOutcome.Success)
        val body = (res as ApiOutcome.Success).value
        assertTrue(body.success)
        assertEquals(listOf("id", "name"), body.columns)
        assertEquals(2, body.rows.size)
        assertEquals(9, body.executionTimeMs)
    }
}
