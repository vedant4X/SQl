package com.quro.sql.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.OpenInBrowser
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.quro.sql.BuildConfig
import com.quro.sql.ui.components.DifficultyBadge
import com.quro.sql.ui.state.QuroAppUiState

@Composable
fun DashboardAccountScreen(
    state: QuroAppUiState,
    onRefresh: () -> Unit,
    onLaunchGoogleSignIn: () -> Unit,
    onOpenWebBrowser: () -> Unit,
    onPasswordLogin: (identifier: String, password: String) -> Unit,
    onPasswordRegister: (email: String, password: String, displayName: String, username: String?) -> Unit,
    onLogout: () -> Unit,
    onThemeChange: (String) -> Unit,
    onSaveProfile: (displayName: String, timezone: String, practiceMode: Boolean) -> Unit,
    onSaveBaseUrl: (String) -> Unit,
    onOpenQuestion: (String) -> Unit,
    onClearBanner: () -> Unit,
) {
    var showRegister by remember { mutableStateOf(false) }
    var identifier by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var username by remember { mutableStateOf("") }

    var showSettings by remember { mutableStateOf(false) }
    var editDisplayName by remember(state.settings?.display_name, state.user?.displayName) {
        mutableStateOf(state.settings?.display_name ?: state.user?.displayName ?: "")
    }
    var editTimezone by remember(state.settings?.timezone, state.user?.timezone) {
        mutableStateOf(state.settings?.timezone ?: state.user?.timezone ?: "UTC")
    }
    var editPracticeMode by remember(state.settings?.practice_mode) {
        mutableStateOf(state.settings?.practice_mode ?: false)
    }
    var editBaseUrl by remember(state.baseUrl) { mutableStateOf(state.baseUrl) }

    LaunchedEffect(state.user?.id) {
        if (state.user != null && state.dashboard == null && !state.isLoadingDashboard) {
            onRefresh()
        }
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column {
                    Text(
                        text = if (state.user != null) state.user.displayName else "Account & Dashboard",
                        style = MaterialTheme.typography.headlineMedium,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                    Text(
                        text = state.user?.email ?: "Guest session on ${state.baseUrl}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Row {
                    IconButton(onClick = { showSettings = !showSettings }) {
                        Icon(Icons.Default.Settings, contentDescription = "Settings")
                    }
                    IconButton(onClick = onRefresh) {
                        Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                    }
                    if (state.user != null) {
                        IconButton(onClick = onLogout) {
                            Icon(Icons.AutoMirrored.Filled.Logout, contentDescription = "Sign out")
                        }
                    }
                }
            }
        }

        if (state.isAuthBusy || state.isLoadingDashboard) {
            item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
        }

        state.authError?.let { err ->
            item {
                Surface(
                    color = MaterialTheme.colorScheme.error.copy(alpha = 0.14f),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(err, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                        TextButton(onClick = onClearBanner) { Text("Dismiss") }
                    }
                }
            }
        }

        state.authMessage?.let { msg ->
            item {
                Surface(
                    color = MaterialTheme.colorScheme.primaryContainer,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier.padding(12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(msg, color = MaterialTheme.colorScheme.onPrimaryContainer, style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                        TextButton(onClick = onClearBanner) { Text("OK") }
                    }
                }
            }
        }

        // Settings Panel (Theme, Profile, Server URL)
        if (showSettings) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp)),
                ) {
                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text("Appearance & Server", style = MaterialTheme.typography.titleMedium)

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("dark" to "Dark", "light" to "Light", "system" to "System").forEach { (key, label) ->
                                FilterChip(
                                    selected = state.themePreference == key,
                                    onClick = { onThemeChange(key) },
                                    label = { Text(label) },
                                )
                            }
                        }

                        if (state.user != null) {
                            OutlinedTextField(
                                value = editDisplayName,
                                onValueChange = { editDisplayName = it },
                                label = { Text("Display Name") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            OutlinedTextField(
                                value = editTimezone,
                                onValueChange = { editTimezone = it },
                                label = { Text("Timezone (IANA, e.g. UTC or Asia/Kolkata)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("Practice Mode", style = MaterialTheme.typography.bodyMedium)
                                Switch(
                                    checked = editPracticeMode,
                                    onCheckedChange = { editPracticeMode = it },
                                )
                            }
                            Button(
                                onClick = { onSaveProfile(editDisplayName, editTimezone, editPracticeMode) },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("Save Profile Settings")
                            }
                        }

                        OutlinedTextField(
                            value = editBaseUrl,
                            onValueChange = { editBaseUrl = it },
                            label = { Text("Quro Server URL") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    editBaseUrl = BuildConfig.DEFAULT_BASE_URL
                                    onSaveBaseUrl(BuildConfig.DEFAULT_BASE_URL)
                                },
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Vercel Live")
                            }
                            OutlinedButton(
                                onClick = {
                                    editBaseUrl = "http://10.0.2.2:3000"
                                    onSaveBaseUrl("http://10.0.2.2:3000")
                                },
                                modifier = Modifier.weight(1f),
                            ) {
                                Text("Localhost")
                            }
                        }
                        Button(
                            onClick = { onSaveBaseUrl(editBaseUrl) },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Apply Server URL")
                        }
                    }
                }
            }
        }

        // Unauthenticated Auth Card
        if (state.user == null) {
            item {
                Card(
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp)),
                ) {
                    Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(Icons.Default.AccountCircle, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Text("Sign In to Track Progress", style = MaterialTheme.typography.titleMedium)
                        }
                        Text(
                            text = "Guest mode lets you browse all 384 problems, run queries on sample datasets, and use the SQL Playground. Sign in to submit for hidden grading, earn XP, save bookmarks, and track streaks.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )

                        if (state.authMethods.googleSignIn) {
                            Button(
                                onClick = onLaunchGoogleSignIn,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = MaterialTheme.colorScheme.primary,
                                    contentColor = MaterialTheme.colorScheme.onPrimary,
                                ),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("Continue with Google", fontWeight = FontWeight.SemiBold)
                            }
                        }

                        if (state.authMethods.passwordSignIn) {
                            if (!showRegister) {
                                OutlinedTextField(
                                    value = identifier,
                                    onValueChange = { identifier = it },
                                    label = { Text("Email or username") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                OutlinedTextField(
                                    value = password,
                                    onValueChange = { password = it },
                                    label = { Text("Password") },
                                    visualTransformation = PasswordVisualTransformation(),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Button(
                                    onClick = { onPasswordLogin(identifier, password) },
                                    enabled = identifier.isNotBlank() && password.isNotBlank() && !state.isAuthBusy,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text("Sign In")
                                }
                                TextButton(onClick = { showRegister = true }) {
                                    Text("Need an account? Register")
                                }
                            } else {
                                OutlinedTextField(
                                    value = displayName,
                                    onValueChange = { displayName = it },
                                    label = { Text("Display name") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                OutlinedTextField(
                                    value = email,
                                    onValueChange = { email = it },
                                    label = { Text("Email") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                OutlinedTextField(
                                    value = username,
                                    onValueChange = { username = it },
                                    label = { Text("Username (optional)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                OutlinedTextField(
                                    value = password,
                                    onValueChange = { password = it },
                                    label = { Text("Password (12+ chars)") },
                                    visualTransformation = PasswordVisualTransformation(),
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Button(
                                    onClick = { onPasswordRegister(email, password, displayName, username) },
                                    enabled = email.isNotBlank() && password.isNotBlank() && displayName.isNotBlank() && !state.isAuthBusy,
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text("Create Account")
                                }
                                TextButton(onClick = { showRegister = false }) {
                                    Text("Already have an account? Sign In")
                                }
                            }
                        }

                        OutlinedButton(
                            onClick = onOpenWebBrowser,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(Icons.Default.OpenInBrowser, contentDescription = null)
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Open Quro in Browser")
                        }
                    }
                }
            }
        } else {
            // Signed-in Dashboard
            if (state.dashboardUnavailableOnServer) {
                item {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp)),
                    ) {
                        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text("Dashboard API Pending Deployment", style = MaterialTheme.typography.titleMedium)
                            Text(
                                text = "The connected server does not yet expose /api/dashboard. You can open your dashboard in the browser or deploy the updated Next.js API routes.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            OutlinedButton(onClick = onOpenWebBrowser) {
                                Text("Open Dashboard in Browser")
                            }
                        }
                    }
                }
            }

            state.dashboard?.let { dash ->
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        MetricCard("Total XP", "${dash.totalXp}", "${(dash.nextLevelXp - dash.totalXp).coerceAtLeast(0)} to Lvl ${dash.level + 1}", Modifier.weight(1f))
                        MetricCard("Level", "${dash.level}", "Floor ${dash.currentLevelFloorXp} XP", Modifier.weight(1f))
                    }
                }
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        MetricCard("Streak", "${dash.streak}d", dash.timezone, Modifier.weight(1f))
                        MetricCard(
                            "Accuracy",
                            dash.accuracy?.let { "$it%" } ?: "—",
                            "${dash.solvedCount}/${dash.totalQuestions} solved",
                            Modifier.weight(1f),
                        )
                    }
                }

                if (dash.recommendedQuestions.isNotEmpty()) {
                    item {
                        Text("Recommended Next", style = MaterialTheme.typography.titleLarge)
                    }
                    items(dash.recommendedQuestions, key = { "rec_${it.slug}" }) { rec ->
                        Card(
                            onClick = { onOpenQuestion(rec.slug) },
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp)),
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text(
                                        text = "${if (rec.status == "attempted") "CONTINUE" else "NEXT UP"} • ${rec.topicTitle}",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = MaterialTheme.colorScheme.primary,
                                    )
                                    Text(rec.title, style = MaterialTheme.typography.titleMedium)
                                    DifficultyBadge(rec.difficulty)
                                }
                                Icon(Icons.AutoMirrored.Filled.ArrowForward, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            }
                        }
                    }
                }

                if (dash.savedQuestions.isNotEmpty()) {
                    item {
                        Text("Saved Questions (${dash.savedQuestions.size})", style = MaterialTheme.typography.titleLarge)
                    }
                    items(dash.savedQuestions, key = { "sav_${it.slug}" }) { saved ->
                        Card(
                            onClick = { onOpenQuestion(saved.slug) },
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp)),
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(saved.title, style = MaterialTheme.typography.titleMedium)
                                    Text(
                                        text = "${saved.topicTitle} • ${saved.dataset}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                DifficultyBadge(saved.difficulty)
                            }
                        }
                    }
                }
            }

            if (state.solutions.isNotEmpty()) {
                item {
                    Text("Solved Solutions (${state.solutions.size})", style = MaterialTheme.typography.titleLarge)
                }
                items(state.solutions, key = { "sol_${it.questionId}" }) { sol ->
                    Card(
                        onClick = { onOpenQuestion(sol.questionId) },
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp)),
                    ) {
                        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(sol.title, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f))
                                sol.bestRuntimeMs?.let {
                                    Text("${it} ms", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
                                }
                            }
                            Text(
                                text = sol.lastSolvedQuery,
                                fontFamily = FontFamily.Monospace,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                maxLines = 3,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MetricCard(
    label: String,
    value: String,
    caption: String,
    modifier: Modifier = Modifier,
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(12.dp),
        modifier = modifier.border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp)),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label.uppercase(), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
            Text(value, style = MaterialTheme.typography.headlineMedium, fontFamily = FontFamily.Monospace)
            Text(caption, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
        }
    }
}
