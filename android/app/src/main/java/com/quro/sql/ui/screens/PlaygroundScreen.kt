package com.quro.sql.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.RestartAlt
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import com.quro.sql.data.local.QuroPreferences
import com.quro.sql.data.model.PlaygroundQuotas
import com.quro.sql.data.model.PlaygroundRunPayload
import com.quro.sql.data.model.SandboxState
import com.quro.sql.data.model.SchemaColumn
import com.quro.sql.data.model.SchemaTable
import com.quro.sql.data.model.SessionUser
import com.quro.sql.data.network.ApiOutcome
import com.quro.sql.data.network.QuroApiClient
import com.quro.sql.ui.components.SchemaTableCard
import com.quro.sql.ui.components.SqlEditorCard
import com.quro.sql.ui.components.SqlResultTable
import com.quro.sql.ui.components.jsonRowsToStrings
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val PLAYGROUND_STARTER_SQL = """-- Create tables and run experimental queries in your isolated sandbox
CREATE TABLE IF NOT EXISTS notes (
  id INT PRIMARY KEY AUTO_INCREMENT,
  content VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO notes (content) VALUES ('Welcome to Quro Playground!');
SELECT * FROM notes;"""

private fun formatBytes(bytes: Long): String {
    if (bytes < 1024L) return "$bytes B"
    if (bytes < 1024L * 1024L) return String.format("%.1f KB", bytes / 1024.0)
    return String.format("%.2f MB", bytes / (1024.0 * 1024.0))
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PlaygroundScreen(
    api: QuroApiClient,
    prefs: QuroPreferences,
    user: SessionUser?,
) {
    val scope = rememberCoroutineScope()
    var sandbox by remember { mutableStateOf<SandboxState?>(null) }
    var quotas by remember { mutableStateOf(PlaygroundQuotas()) }
    var editorValue by remember { mutableStateOf(TextFieldValue(PLAYGROUND_STARTER_SQL)) }
    var draftJob by remember { mutableStateOf<Job?>(null) }

    var isLoading by remember { mutableStateOf(true) }
    var isRunning by remember { mutableStateOf(false) }
    var isResetting by remember { mutableStateOf(false) }
    var showResetConfirm by remember { mutableStateOf(false) }

    var runPayload by remember { mutableStateOf<PlaygroundRunPayload?>(null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var statusMsg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(user?.id) {
        isLoading = true
        val statusRes = api.getPlaygroundStatus()
        if (statusRes is ApiOutcome.Success) {
            sandbox = statusRes.value.sandbox
            quotas = statusRes.value.quotas
        }
        val remoteDraft = if (user != null) (api.getPlaygroundDraft() as? ApiOutcome.Success)?.value?.draftText else null
        val localDraft = prefs.readDraft(QuroPreferences.PLAYGROUND_DRAFT_KEY)?.text
        editorValue = TextFieldValue(remoteDraft ?: localDraft ?: PLAYGROUND_STARTER_SQL)
        isLoading = false
    }

    fun onSqlChanged(next: TextFieldValue) {
        editorValue = next
        if (user == null) {
            prefs.saveDraft(QuroPreferences.PLAYGROUND_DRAFT_KEY, next.text)
        } else {
            draftJob?.cancel()
            draftJob = scope.launch {
                delay(1200)
                api.savePlaygroundDraft(next.text)
            }
        }
    }

    val tableCount = sandbox?.tableCount ?: 0
    val maxTables = sandbox?.maxTables ?: quotas.maxTables
    val usedBytes = sandbox?.storageBytesUsed ?: 0L
    val maxBytes = sandbox?.maxBytes ?: quotas.maxBytes

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(MaterialTheme.colorScheme.background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    text = "SQL Sandbox Playground",
                    style = MaterialTheme.typography.headlineMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                )
                Text(
                    text = "Isolated MySQL 8.4 database for DDL, DML, and multi-statement experimentation.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        if (isLoading || isRunning || isResetting) {
            item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
        }

        // Sandbox Quota Card
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp)),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = if (sandbox == null) "Sandbox: Ready (Lazy Provision)" else "Sandbox Active (${sandbox?.ownerType})",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        if (sandbox == null) {
                            TextButton(
                                onClick = {
                                    isLoading = true
                                    scope.launch {
                                        when (val res = api.provisionPlayground()) {
                                            is ApiOutcome.Success -> {
                                                sandbox = res.value.sandbox
                                                statusMsg = "Sandbox provisioned."
                                            }
                                            is ApiOutcome.Failure -> errorMsg = res.message
                                        }
                                        isLoading = false
                                    }
                                },
                            ) {
                                Text("Provision Now")
                            }
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text(
                            text = "Tables: $tableCount / $maxTables",
                            fontFamily = FontFamily.Monospace,
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Text(
                            text = "Storage: ${formatBytes(usedBytes)} / ${formatBytes(maxBytes)}",
                            fontFamily = FontFamily.Monospace,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }

                    LinearProgressIndicator(
                        progress = { if (maxBytes > 0) (usedBytes.toFloat() / maxBytes.toFloat()).coerceIn(0f, 1f) else 0f },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }

        item {
            SqlEditorCard(
                value = editorValue,
                onValueChange = ::onSqlChanged,
                minHeightDp = 200,
                onReset = { onSqlChanged(TextFieldValue(PLAYGROUND_STARTER_SQL)) },
            )
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = {
                        if (isRunning || isResetting) return@Button
                        isRunning = true
                        errorMsg = null
                        statusMsg = null
                        scope.launch {
                            when (val res = api.runPlayground(editorValue.text)) {
                                is ApiOutcome.Success -> {
                                    runPayload = res.value
                                    sandbox = res.value.sandbox
                                    statusMsg = "Executed in ${res.value.executionTimeMs} ms"
                                }
                                is ApiOutcome.Failure -> errorMsg = res.message
                            }
                            isRunning = false
                        }
                    },
                    enabled = !isRunning && !isResetting && editorValue.text.isNotBlank(),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    ),
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(Icons.Default.PlayArrow, contentDescription = null)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(if (isRunning) "Executing..." else "Execute SQL")
                }

                OutlinedButton(
                    onClick = { showResetConfirm = true },
                    enabled = !isRunning && !isResetting,
                    modifier = Modifier.weight(1f),
                ) {
                    Icon(Icons.Default.RestartAlt, contentDescription = null)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text("Reset DB")
                }
            }
        }

        errorMsg?.let { msg ->
            item {
                Surface(
                    color = MaterialTheme.colorScheme.error.copy(alpha = 0.14f),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = msg,
                        color = MaterialTheme.colorScheme.error,
                        fontFamily = FontFamily.Monospace,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(12.dp),
                    )
                }
            }
        }

        statusMsg?.let { msg ->
            item {
                Text(
                    text = msg,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
        }

        runPayload?.let { payload ->
            if (payload.statementResults.isNotEmpty()) {
                item {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        payload.statementResults.forEach { st ->
                            Surface(
                                color = MaterialTheme.colorScheme.surfaceVariant,
                                shape = RoundedCornerShape(8.dp),
                            ) {
                                Text(
                                    text = "#${st.statementIndex + 1} ${st.command} (${if (st.hasResultSet) "${st.rowCount} rows" else "${st.affectedRows} affected"})",
                                    fontFamily = FontFamily.Monospace,
                                    style = MaterialTheme.typography.bodySmall,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                }
            }

            if (payload.columns.isNotEmpty()) {
                item {
                    SqlResultTable(
                        columns = payload.columns,
                        rows = jsonRowsToStrings(payload.rows),
                        truncated = payload.truncated,
                        totalRows = payload.rowCount,
                    )
                }
            }
        }

        val currentTables = sandbox?.tables.orEmpty()
        if (currentTables.isNotEmpty()) {
            item {
                Text(
                    text = "Sandbox Tables (${currentTables.size})",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground,
                )
            }
            currentTables.forEach { t ->
                item(key = "pg_${t.name}") {
                    SchemaTableCard(
                        table = SchemaTable(
                            name = t.name,
                            columns = t.columns.map { c ->
                                SchemaColumn(
                                    name = c.name,
                                    type = c.type,
                                    nullable = c.nullable,
                                    isPrimary = c.key == "PRI",
                                    key = c.key,
                                )
                            },
                        ),
                    )
                }
            }
        }
    }

    if (showResetConfirm) {
        AlertDialog(
            onDismissRequest = { showResetConfirm = false },
            title = { Text("Reset Playground Database?") },
            text = { Text("This drops all tables and data inside your isolated sandbox schema.") },
            confirmButton = {
                Button(
                    onClick = {
                        showResetConfirm = false
                        isResetting = true
                        errorMsg = null
                        scope.launch {
                            when (val res = api.resetPlayground()) {
                                is ApiOutcome.Success -> {
                                    sandbox = res.value.sandbox
                                    runPayload = null
                                    statusMsg = "Sandbox reset cleanly."
                                }
                                is ApiOutcome.Failure -> errorMsg = res.message
                            }
                            isResetting = false
                        }
                    },
                ) {
                    Text("Reset Sandbox")
                }
            },
            dismissButton = {
                TextButton(onClick = { showResetConfirm = false }) {
                    Text("Cancel")
                }
            },
        )
    }
}
