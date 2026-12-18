package com.quro.sql

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.browser.customtabs.CustomTabsIntent
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Terminal
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.navigation.NavGraph.Companion.findStartDestination
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.quro.sql.ui.screens.CurriculumScreen
import com.quro.sql.ui.screens.DashboardAccountScreen
import com.quro.sql.ui.screens.HomeScreen
import com.quro.sql.ui.screens.PlaygroundScreen
import com.quro.sql.ui.screens.PracticeScreen
import com.quro.sql.ui.screens.TopicQuestionsScreen
import com.quro.sql.ui.state.QuroAppViewModel
import com.quro.sql.ui.theme.QuroTheme

private data class TopDestination(
    val route: String,
    val label: String,
    val icon: ImageVector,
)

private val TOP_DESTINATIONS = listOf(
    TopDestination("home", "Home", Icons.Default.Home),
    TopDestination("curriculum", "Curriculum", Icons.Default.School),
    TopDestination("playground", "Playground", Icons.Default.Terminal),
    TopDestination("dashboard", "Dashboard", Icons.Default.AccountCircle),
)

class MainActivity : ComponentActivity() {
    private val viewModel: QuroAppViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        intent?.data?.let { viewModel.handleAuthDeepLink(it) }

        setContent {
            val state by viewModel.uiState.collectAsState()
            QuroTheme(themePreference = state.themePreference) {
                QuroNavShell(
                    viewModel = viewModel,
                    onOpenCustomTab = ::launchCustomTab,
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        intent.data?.let { viewModel.handleAuthDeepLink(it) }
    }

    private fun launchCustomTab(url: String) {
        val customTabs = CustomTabsIntent.Builder().setShowTitle(true).build()
        customTabs.launchUrl(this, Uri.parse(url))
    }
}

@Composable
private fun QuroNavShell(
    viewModel: QuroAppViewModel,
    onOpenCustomTab: (String) -> Unit,
) {
    val navController = rememberNavController()
    val state by viewModel.uiState.collectAsState()
    val backStack by navController.currentBackStackEntryAsState()
    val currentRoute = backStack?.destination?.route

    val showBottomBar = TOP_DESTINATIONS.any { it.route == currentRoute }

    fun navigateTop(route: String) {
        navController.navigate(route) {
            popUpTo(navController.graph.findStartDestination().id) {
                saveState = true
            }
            launchSingleTop = true
            restoreState = true
        }
    }

    Scaffold(
        bottomBar = {
            if (showBottomBar) {
                NavigationBar {
                    TOP_DESTINATIONS.forEach { dest ->
                        NavigationBarItem(
                            selected = currentRoute == dest.route,
                            onClick = { navigateTop(dest.route) },
                            icon = { Icon(dest.icon, contentDescription = dest.label) },
                            label = { Text(dest.label) },
                        )
                    }
                }
            }
        },
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = "home",
            modifier = Modifier.padding(padding),
        ) {
            composable("home") {
                HomeScreen(
                    state = state,
                    onOpenCurriculum = { navigateTop("curriculum") },
                    onOpenPlayground = { navigateTop("playground") },
                    onOpenTopic = { slug -> navController.navigate("topic/$slug") },
                )
            }
            composable("curriculum") {
                CurriculumScreen(
                    state = state,
                    onOpenTopic = { slug -> navController.navigate("topic/$slug") },
                )
            }
            composable("playground") {
                PlaygroundScreen(
                    api = viewModel.api,
                    prefs = viewModel.prefs,
                    user = state.user,
                )
            }
            composable("dashboard") {
                DashboardAccountScreen(
                    state = state,
                    onRefresh = viewModel::refreshAll,
                    onLaunchGoogleSignIn = { onOpenCustomTab(viewModel.buildGoogleSignInUrl()) },
                    onOpenWebBrowser = { onOpenCustomTab(state.baseUrl) },
                    onPasswordLogin = viewModel::loginWithPassword,
                    onPasswordRegister = viewModel::registerWithPassword,
                    onLogout = viewModel::logout,
                    onThemeChange = viewModel::setLocalTheme,
                    onSaveProfile = viewModel::updateProfileSettings,
                    onSaveBaseUrl = viewModel::updateServerBaseUrl,
                    onOpenQuestion = { slug -> navController.navigate("practice/$slug") },
                    onClearBanner = viewModel::clearAuthBanner,
                )
            }
            composable(
                route = "topic/{slug}",
                arguments = listOf(navArgument("slug") { type = NavType.StringType }),
            ) { entry ->
                val slug = entry.arguments?.getString("slug").orEmpty()
                TopicQuestionsScreen(
                    topicSlug = slug,
                    api = viewModel.api,
                    onBack = { navController.popBackStack() },
                    onOpenQuestion = { qSlug -> navController.navigate("practice/$qSlug") },
                )
            }
            composable(
                route = "practice/{slug}",
                arguments = listOf(navArgument("slug") { type = NavType.StringType }),
            ) { entry ->
                val slug = entry.arguments?.getString("slug").orEmpty()
                PracticeScreen(
                    slug = slug,
                    api = viewModel.api,
                    prefs = viewModel.prefs,
                    user = state.user,
                    onBack = { navController.popBackStack() },
                    onRequireSignIn = { navigateTop("dashboard") },
                    onQuestionSolved = { viewModel.loadDashboardAndSettings() },
                )
            }
        }
    }
}
