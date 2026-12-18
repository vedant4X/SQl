package com.quro.sql

import android.app.Application
import com.quro.sql.data.local.QuroPreferences
import com.quro.sql.data.network.PrefsCookiePersistence
import com.quro.sql.data.network.QuroApiClient
import com.quro.sql.data.network.QuroCookieStore

class AppContainer(application: Application) {
    val preferences = QuroPreferences(application)
    val cookieStore = QuroCookieStore(PrefsCookiePersistence(preferences))
    val apiClient = QuroApiClient(
        cookieStore = cookieStore,
        baseUrlProvider = { preferences.getBaseUrl() },
    )
}

class QuroApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
