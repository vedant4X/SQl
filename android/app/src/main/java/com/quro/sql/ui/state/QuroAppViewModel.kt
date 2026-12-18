package com.quro.sql.ui.state

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.quro.sql.BuildConfig
import com.quro.sql.QuroApplication
import com.quro.sql.data.local.QuroPreferences
import com.quro.sql.data.model.AuthMethodsPayload
import com.quro.sql.data.model.CurriculumLevel
import com.quro.sql.data.model.DashboardData
import com.quro.sql.data.model.DatasetMeta
import com.quro.sql.data.model.SolvedSolutionItem
import com.quro.sql.data.model.SessionUser
import com.quro.sql.data.model.StaticCatalogFallback
import com.quro.sql.data.model.TopicMeta
import com.quro.sql.data.model.UserSettings
import com.quro.sql.data.network.ApiOutcome
import com.quro.sql.data.network.PkceHelper
import com.quro.sql.data.network.PkcePair
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.net.URLEncoder

data class QuroAppUiState(
    val baseUrl: String = BuildConfig.DEFAULT_BASE_URL,
    val themePreference: String = "dark",
    val user: SessionUser? = null,
    val authMethods: AuthMethodsPayload = AuthMethodsPayload(),
    val levels: List<CurriculumLevel> = emptyList(),
    val topics: List<TopicMeta> = StaticCatalogFallback.topics,
    val datasets: List<DatasetMeta> = StaticCatalogFallback.datasets,
    val dashboard: DashboardData? = null,
    val solutions: List<SolvedSolutionItem> = emptyList(),
    val settings: UserSettings? = null,
    val isLoadingCatalog: Boolean = false,
    val isLoadingDashboard: Boolean = false,
    val isAuthBusy: Boolean = false,
    val authMessage: String? = null,
    val authError: String? = null,
    val catalogError: String? = null,
    val dashboardUnavailableOnServer: Boolean = false,
)

class QuroAppViewModel(application: Application) : AndroidViewModel(application) {
    private val container = (application as QuroApplication).container
    val api = container.apiClient
    val prefs = container.preferences

    private val _uiState = MutableStateFlow(
        QuroAppUiState(
            baseUrl = prefs.getBaseUrl(),
            themePreference = prefs.getTheme(),
        ),
    )
    val uiState: StateFlow<QuroAppUiState> = _uiState.asStateFlow()

    private var pendingPkce: PkcePair? = null

    init {
        refreshAll()
    }

    fun refreshAll() {
        refreshCatalog()
        refreshSessionAndDashboard()
    }

    fun refreshCatalog() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingCatalog = true, catalogError = null) }
            val levelsOutcome = api.getLevels()
            val topicsOutcome = api.getTopics()
            val datasetsOutcome = api.getDatasets()

            _uiState.update { state ->
                state.copy(
                    isLoadingCatalog = false,
                    levels = (levelsOutcome as? ApiOutcome.Success)?.value ?: state.levels,
                    topics = (topicsOutcome as? ApiOutcome.Success)?.value ?: state.topics,
                    datasets = (datasetsOutcome as? ApiOutcome.Success)?.value ?: state.datasets,
                    catalogError = (levelsOutcome as? ApiOutcome.Failure)?.message,
                )
            }
        }
    }

    fun refreshSessionAndDashboard() {
        viewModelScope.launch {
            val methods = (api.getAuthMethods() as? ApiOutcome.Success)?.value ?: AuthMethodsPayload()
            when (val me = api.getAuthMe()) {
                is ApiOutcome.Success -> {
                    val user = me.value
                    _uiState.update { it.copy(user = user, authMethods = methods) }
                    if (user != null) {
                        loadDashboardAndSettings()
                    } else {
                        _uiState.update {
                            it.copy(dashboard = null, solutions = emptyList(), settings = null)
                        }
                    }
                }
                is ApiOutcome.Failure -> {
                    _uiState.update { it.copy(authMethods = methods) }
                }
            }
        }
    }

    fun loadDashboardAndSettings() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingDashboard = true, dashboardUnavailableOnServer = false) }
            val dashRes = api.getDashboard()
            val solRes = api.getSolutions(1, 25)
            val setRes = api.getSettings()

            val nextTheme = (setRes as? ApiOutcome.Success)?.value?.theme
            if (nextTheme != null) {
                prefs.setTheme(nextTheme)
            }

            _uiState.update { state ->
                state.copy(
                    isLoadingDashboard = false,
                    dashboard = (dashRes as? ApiOutcome.Success)?.value ?: state.dashboard,
                    dashboardUnavailableOnServer = dashRes is ApiOutcome.Failure && dashRes.httpStatus == 404,
                    solutions = (solRes as? ApiOutcome.Success)?.value?.solutions ?: state.solutions,
                    settings = (setRes as? ApiOutcome.Success)?.value ?: state.settings,
                    themePreference = nextTheme ?: state.themePreference,
                )
            }
        }
    }

    fun buildGoogleSignInUrl(): String {
        val pair = PkceHelper.generate()
        pendingPkce = pair
        val encoded = URLEncoder.encode(pair.codeChallenge, "UTF-8")
        return "${api.currentBaseUrl()}/api/auth/google/mobile?challenge=$encoded"
    }

    fun handleAuthDeepLink(uri: Uri) {
        if (uri.scheme != "quro" || uri.host != "auth") return
        val error = uri.getQueryParameter("error")
        if (!error.isNullOrBlank()) {
            val friendly = when (error) {
                "link-required" -> "An account already uses this email. Link Google in Settings from a signed-in browser session."
                "rate_limited" -> "Too many sign-in attempts. Please wait a moment and try again."
                else -> "Google sign-in did not complete ($error)."
            }
            _uiState.update { it.copy(authError = friendly, isAuthBusy = false) }
            return
        }

        val code = uri.getQueryParameter("code")
        val verifier = pendingPkce?.codeVerifier
        pendingPkce = null
        if (code.isNullOrBlank() || verifier.isNullOrBlank()) {
            _uiState.update { it.copy(authError = "Google sign-in state expired. Please try again.") }
            return
        }

        viewModelScope.launch {
            _uiState.update { it.copy(isAuthBusy = true, authError = null, authMessage = null) }
            when (val res = api.exchangeGoogleMobileCode(code, verifier)) {
                is ApiOutcome.Success -> {
                    mergeLocalDraftsQuietly()
                    _uiState.update {
                        it.copy(
                            isAuthBusy = false,
                            user = res.value,
                            authMessage = "Signed in as ${res.value.displayName}",
                        )
                    }
                    loadDashboardAndSettings()
                }
                is ApiOutcome.Failure -> {
                    _uiState.update { it.copy(isAuthBusy = false, authError = res.message) }
                }
            }
        }
    }

    fun loginWithPassword(identifier: String, password: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isAuthBusy = true, authError = null, authMessage = null) }
            when (val res = api.login(identifier.trim(), password)) {
                is ApiOutcome.Success -> {
                    mergeLocalDraftsQuietly()
                    _uiState.update {
                        it.copy(
                            isAuthBusy = false,
                            user = res.value,
                            authMessage = "Signed in as ${res.value.displayName}",
                        )
                    }
                    loadDashboardAndSettings()
                }
                is ApiOutcome.Failure -> {
                    _uiState.update { it.copy(isAuthBusy = false, authError = res.message) }
                }
            }
        }
    }

    fun registerWithPassword(email: String, password: String, displayName: String, username: String?) {
        viewModelScope.launch {
            _uiState.update { it.copy(isAuthBusy = true, authError = null, authMessage = null) }
            when (val res = api.register(email.trim(), password, displayName.trim(), username?.trim())) {
                is ApiOutcome.Success -> {
                    mergeLocalDraftsQuietly()
                    _uiState.update {
                        it.copy(
                            isAuthBusy = false,
                            user = res.value,
                            authMessage = "Account created for ${res.value.displayName}",
                        )
                    }
                    loadDashboardAndSettings()
                }
                is ApiOutcome.Failure -> {
                    _uiState.update { it.copy(isAuthBusy = false, authError = res.message) }
                }
            }
        }
    }

    private suspend fun mergeLocalDraftsQuietly() {
        val drafts = prefs.exportAllDraftsForMerge()
        val outcome = api.mergeGuestData(drafts)
        if (outcome is ApiOutcome.Success) {
            prefs.clearDrafts()
        }
    }

    fun logout() {
        viewModelScope.launch {
            _uiState.update { it.copy(isAuthBusy = true, authError = null) }
            api.logout()
            _uiState.update {
                it.copy(
                    isAuthBusy = false,
                    user = null,
                    dashboard = null,
                    solutions = emptyList(),
                    settings = null,
                    authMessage = "Signed out.",
                )
            }
        }
    }

    fun setLocalTheme(theme: String) {
        prefs.setTheme(theme)
        _uiState.update { it.copy(themePreference = theme) }
        if (_uiState.value.user != null) {
            viewModelScope.launch {
                val res = api.updateSettings(theme = theme)
                if (res is ApiOutcome.Success) {
                    _uiState.update { it.copy(settings = res.value) }
                }
            }
        }
    }

    fun updateProfileSettings(displayName: String, timezone: String, practiceMode: Boolean) {
        viewModelScope.launch {
            _uiState.update { it.copy(isAuthBusy = true, authError = null, authMessage = null) }
            when (
                val res = api.updateSettings(
                    displayName = displayName.trim(),
                    timezone = timezone.trim(),
                    practiceMode = practiceMode,
                )
            ) {
                is ApiOutcome.Success -> {
                    _uiState.update {
                        it.copy(
                            isAuthBusy = false,
                            settings = res.value,
                            authMessage = "Settings saved.",
                        )
                    }
                    refreshSessionAndDashboard()
                }
                is ApiOutcome.Failure -> {
                    _uiState.update { it.copy(isAuthBusy = false, authError = res.message) }
                }
            }
        }
    }

    fun updateServerBaseUrl(url: String) {
        prefs.setBaseUrl(url)
        val normalized = prefs.getBaseUrl()
        _uiState.update {
            it.copy(
                baseUrl = normalized,
                user = null,
                dashboard = null,
                solutions = emptyList(),
                settings = null,
                authMessage = "Connected to $normalized",
                authError = null,
            )
        }
        refreshAll()
    }

    fun clearAuthBanner() {
        _uiState.update { it.copy(authError = null, authMessage = null) }
    }
}
