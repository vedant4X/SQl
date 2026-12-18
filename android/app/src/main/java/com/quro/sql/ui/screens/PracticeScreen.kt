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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Publish
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import com.quro.sql.data.local.QuroPreferences
import com.quro.sql.data.model.QuestionDetail
import com.quro.sql.data.model.RunQueryResponse
import com.quro.sql.data.model.SchemaTable
import com.quro.sql.data.model.SessionUser
import com.quro.sql.data.model.SolutionResponse
import com.quro.sql.data.model.SubmitResponse
import com.quro.sql.data.model.TablePreviewPayload
import com.quro.sql.data.model.formatCell
import com.quro.sql.data.network.ApiOutcome
import com.quro.sql.data.network.QuroApiClient
import com.quro.sql.ui.components.DifficultyBadge
import com.quro.sql.ui.components.MarkdownPromptText
import com.quro.sql.ui.components.SchemaTableCard
import com.quro.sql.ui.components.SqlEditorCard
import com.quro.sql.ui.components.SqlResultTable
import com.quro.sql.ui.components.StatusPill
import com.quro.sql.ui.components.jsonRowsToStrings
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun PracticeScreen(
    slug: String,
    api: QuroApiClient,
    prefs: QuroPreferences,
    user: SessionUser?,
    onBack: () -> Unit,
    onRequireSignIn: () -> Unit,
    onQuestionSolved: () -> Unit,
) {
    val scope = rememberCoroutineScope()

    var question by remember { mutableStateOf<QuestionDetail?>(null) }
    var tables by remember { mutableStateOf<List<SchemaTable>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }

    var selectedTab by remember { mutableIntStateOf(1) } // 0=Problem, 1=Editor, 2=Schema
    var editorValue by remember { mutableStateOf(TextFieldValue("")) }
    var draftJob by remember { mutableStateOf<Job?>(null) }

    var isRunning by remember { mutableStateOf(false) }
    var isSubmitting by remember { mutableStateOf(false) }
    var runResult by remember { mutableStateOf<RunQueryResponse?>(null) }
    var submitResult by remember { mutableStateOf<SubmitResponse?>(null) }
    var lastAction by remember { mutableStateOf<String?>(null) }
    var actionError by remember { mutableStateOf<String?>(null) }

    var isSaved by remember { mutableStateOf(false) }
    var isSolved by remember { mutableStateOf(false) }

    var showHintsSheet by remember { mutableStateOf(false) }
    val unlockedHints = remember { mutableStateMapOf<Int, String>() }
    var solutionState by remember { mutableStateOf<SolutionResponse?>(null) }
    var showConfirmSolutionDialog by remember { mutableStateOf(false) }
    var isHintBusy by remember { mutableStateOf(false) }
    var hintError by remember { mutableStateOf<String?>(null) }

    var previewLoading by remember { mutableStateOf(false) }
    var previewData by remember { mutableStateOf<TablePreviewPayload?>(null) }
    var previewError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(slug, user?.id) {
        isLoading = true
        loadError = null
        val qOutcome = api.getQuestion(slug)
        val sOutcome = api.getQuestionSchema(slug)
        val dOutcome = if (user != null) api.getQuestionDraft(slug) else null

        if (qOutcome is ApiOutcome.Success) {
            val q = qOutcome.value
            question = q
            isSolved = q.userProgress?.status == "solved"
            val localDraft = prefs.readDraft(slug)?.text
            val remoteDraft = (dOutcome as? ApiOutcome.Success)?.value?.draftText
            val initialSql = remoteDraft ?: localDraft ?: q.starterQuery
            editorValue = TextFieldValue(initialSql)
        } else if (qOutcome is ApiOutcome.Failure) {
            loadError = qOutcome.message
        }

        if (sOutcome is ApiOutcome.Success) {
            tables = sOutcome.value.tables
        }
        isLoading = false
    }

    fun onSqlChanged(next: TextFieldValue) {
        editorValue = next
        if (user == null) {
            prefs.saveDraft(slug, next.text)
        } else {
            draftJob?.cancel()
            draftJob = scope.launch {
                delay(1200)
                api.saveQuestionDraft(slug, next.text)
            }
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = question?.title ?: slug,
                            style = MaterialTheme.typography.titleMedium,
                            maxLines = 1,
                        )
                        question?.let {
                            Text(
                                text = "Level ${it.level} • ${it.dataset}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                },
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(onClick = { showHintsSheet = true }) {
                        Icon(Icons.Default.Lightbulb, contentDescription = "Hints & Solution")
                    }
                    IconButton(
                        onClick = {
                            if (user == null) {
                                onRequireSignIn()
                                return@IconButton
                            }
                            scope.launch {
                                val res = if (isSaved) api.unsaveQuestion(slug) else api.saveQuestion(slug)
                                if (res is ApiOutcome.Success) {
                                    isSaved = res.value.saved
                                }
                            }
                        },
                    ) {
                        Icon(
                            imageVector = if (isSaved) Icons.Default.Bookmark else Icons.Default.BookmarkBorder,
                            contentDescription = "Save question",
                            tint = if (isSaved) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.background,
                ),
            )
        },
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .background(MaterialTheme.colorScheme.background),
        ) {
            if (isLoading) {
                LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
            }

            loadError?.let { msg ->
                Text(
                    text = msg,
                    color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.padding(16.dp),
                )
            }

            TabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }, text = { Text("Problem") })
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }, text = { Text("SQL Editor") })
                Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }, text = { Text("Schema (${tables.size})") })
            }

            LazyColumn(
                modifier = Modifier.fillMaxSize(),
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                val q = question
                if (q != null) {
                    when (selectedTab) {
                        // PROBLEM TAB
                        0 -> {
                            item {
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    DifficultyBadge(q.difficulty)
                                    if (isSolved) StatusPill("solved")
                                    Surface(
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        shape = RoundedCornerShape(6.dp),
                                    ) {
                                        Text(
                                            text = "Row order: ${q.compare.rows}",
                                            style = MaterialTheme.typography.labelMedium,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                        )
                                    }
                                    Surface(
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        shape = RoundedCornerShape(6.dp),
                                    ) {
                                        Text(
                                            text = "Columns: ${q.compare.columns}",
                                            style = MaterialTheme.typography.labelMedium,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                        )
                                    }
                                }
                            }

                            item {
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(14.dp)),
                                ) {
                                    MarkdownPromptText(
                                        markdown = q.descriptionMarkdown,
                                        modifier = Modifier.padding(16.dp),
                                    )
                                }
                            }

                            item {
                                Button(
                                    onClick = { selectedTab = 1 },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = MaterialTheme.colorScheme.primary,
                                        contentColor = MaterialTheme.colorScheme.onPrimary,
                                    ),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Text("Open SQL Editor")
                                }
                            }
                        }

                        // SQL EDITOR + RESULTS TAB
                        1 -> {
                            item {
                                Card(
                                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .border(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(12.dp)),
                                ) {
                                    Column(modifier = Modifier.padding(12.dp)) {
                                        Text(
                                            text = q.title,
                                            style = MaterialTheme.typography.titleMedium,
                                            color = MaterialTheme.colorScheme.onSurface,
                                        )
                                        Text(
                                            text = q.descriptionMarkdown.lineSequence().firstOrNull { it.isNotBlank() } ?: "",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 2,
                                        )
                                    }
                                }
                            }

                            item {
                                SqlEditorCard(
                                    value = editorValue,
                                    onValueChange = ::onSqlChanged,
                                    onReset = { onSqlChanged(TextFieldValue(q.starterQuery)) },
                                )
                            }

                            item {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            if (isRunning || isSubmitting) return@OutlinedButton
                                            isRunning = true
                                            lastAction = "run"
                                            actionError = null
                                            runResult = null
                                            scope.launch {
                                                when (val res = api.runQuestion(slug, editorValue.text)) {
                                                    is ApiOutcome.Success -> runResult = res.value
                                                    is ApiOutcome.Failure -> actionError = res.message
                                                }
                                                isRunning = false
                                            }
                                        },
                                        enabled = !isRunning && !isSubmitting && editorValue.text.isNotBlank(),
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(if (isRunning) "Running..." else "Run Sample")
                                    }

                                    Button(
                                        onClick = {
                                            if (user == null) {
                                                onRequireSignIn()
                                                return@Button
                                            }
                                            if (isRunning || isSubmitting) return@Button
                                            isSubmitting = true
                                            lastAction = "submit"
                                            actionError = null
                                            submitResult = null
                                            scope.launch {
                                                when (val res = api.submitQuestion(slug, editorValue.text)) {
                                                    is ApiOutcome.Success -> {
                                                        submitResult = res.value
                                                        if (res.value.verdict == "correct") {
                                                            isSolved = true
                                                            onQuestionSolved()
                                                        }
                                                    }
                                                    is ApiOutcome.Failure -> {
                                                        if (res.httpStatus == 401) {
                                                            onRequireSignIn()
                                                        } else {
                                                            actionError = res.message
                                                        }
                                                    }
                                                }
                                                isSubmitting = false
                                            }
                                        },
                                        enabled = !isRunning && !isSubmitting && editorValue.text.isNotBlank(),
                                        colors = ButtonDefaults.buttonColors(
                                            containerColor = MaterialTheme.colorScheme.primary,
                                            contentColor = MaterialTheme.colorScheme.onPrimary,
                                        ),
                                        modifier = Modifier.weight(1f),
                                    ) {
                                        Icon(Icons.Default.Publish, contentDescription = null)
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(if (isSubmitting) "Grading..." else "Submit")
                                    }
                                }
                            }

                            if (isRunning || isSubmitting) {
                                item { LinearProgressIndicator(modifier = Modifier.fillMaxWidth()) }
                            }

                            actionError?.let { err ->
                                item {
                                    Surface(
                                        color = MaterialTheme.colorScheme.error.copy(alpha = 0.14f),
                                        shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier.fillMaxWidth(),
                                    ) {
                                        Text(
                                            text = err,
                                            color = MaterialTheme.colorScheme.error,
                                            style = MaterialTheme.typography.bodyMedium,
                                            modifier = Modifier.padding(12.dp),
                                        )
                                    }
                                }
                            }

                            if (lastAction == "run" && runResult != null) {
                                val r = runResult!!
                                item {
                                    RunResultCard(r)
                                }
                            }

                            if (lastAction == "submit" && submitResult != null) {
                                val s = submitResult!!
                                item {
                                    SubmitResultCard(s)
                                }
                            }
                        }

                        // SCHEMA TAB
                        2 -> {
                            item {
                                Text(
                                    text = "Sample Schema: ${q.dataset}",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                            }

                            previewError?.let { msg ->
                                item {
                                    Text(msg, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                                }
                            }

                            previewData?.let { pv ->
                                item {
                                    Card(
                                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .border(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f), RoundedCornerShape(12.dp)),
                                    ) {
                                        Column(modifier = Modifier.padding(12.dp)) {
                                            Text(
                                                text = "Preview: ${pv.table} (up to 10 rows)",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.padding(bottom = 8.dp),
                                            )
                                            val rowLists = pv.rows.map { rowObj ->
                                                pv.columns.map { col -> rowObj[col].formatCell() }
                                            }
                                            SqlResultTable(columns = pv.columns, rows = rowLists)
                                        }
                                    }
                                }
                            }

                            tables.forEach { table ->
                                item(key = table.name) {
                                    SchemaTableCard(
                                        table = table,
                                        isPreviewLoading = previewLoading,
                                        onPreviewTable = { tableName ->
                                            previewLoading = true
                                            previewError = null
                                            scope.launch {
                                                when (val res = api.previewTable(slug, tableName)) {
                                                    is ApiOutcome.Success -> previewData = res.value
                                                    is ApiOutcome.Failure -> previewError = res.message
                                                }
                                                previewLoading = false
                                            }
                                        },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showHintsSheet) {
        ModalBottomSheet(onDismissRequest = { showHintsSheet = false }) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = "Hints & Reference Solution",
                    style = MaterialTheme.typography.titleLarge,
                )
                Text(
                    text = if (user == null) {
                        "Sign in to unlock progressive hints (-20% XP each) or view the reference solution (0 XP)."
                    } else {
                        "Each hint reduces first-solve XP by 20%. Viewing the reference solution awards 0 XP on first solve."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )

                hintError?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }

                (1..3).forEach { idx ->
                    val unlocked = unlockedHints[idx]
                    if (unlocked != null) {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(
                                    text = "Hint $idx",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                Text(unlocked, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    } else {
                        OutlinedButton(
                            onClick = {
                                if (user == null) {
                                    showHintsSheet = false
                                    onRequireSignIn()
                                    return@OutlinedButton
                                }
                                isHintBusy = true
                                hintError = null
                                scope.launch {
                                    when (val res = api.unlockHint(slug, idx)) {
                                        is ApiOutcome.Success -> unlockedHints[idx] = res.value.hint
                                        is ApiOutcome.Failure -> hintError = res.message
                                    }
                                    isHintBusy = false
                                }
                            },
                            enabled = !isHintBusy,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text("Unlock Hint $idx (-20% XP)")
                        }
                    }
                }

                val sol = solutionState
                if (sol != null) {
                    Card(
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Text(
                                text = "Reference Query",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.primary,
                            )
                            Text(
                                text = sol.referenceQuery,
                                fontFamily = FontFamily.Monospace,
                                style = MaterialTheme.typography.bodySmall,
                            )
                            if (sol.solutionExplanation.isNotBlank()) {
                                Text(sol.solutionExplanation, style = MaterialTheme.typography.bodySmall)
                            }
                            TextButton(
                                onClick = {
                                    onSqlChanged(TextFieldValue(sol.referenceQuery))
                                    showHintsSheet = false
                                },
                            ) {
                                Text("Load into Editor")
                            }
                        }
                    }
                } else {
                    Button(
                        onClick = {
                            if (user == null) {
                                showHintsSheet = false
                                onRequireSignIn()
                                return@Button
                            }
                            showConfirmSolutionDialog = true
                        },
                        enabled = !isHintBusy,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Text("Reveal Reference Solution (0 XP)")
                    }
                }

                Spacer(modifier = Modifier.height(20.dp))
            }
        }
    }

    if (showConfirmSolutionDialog) {
        AlertDialog(
            onDismissRequest = { showConfirmSolutionDialog = false },
            title = { Text("Reveal Reference Solution?") },
            text = { Text("Viewing the reference solution sets your XP reward for this question to 0 XP if not already solved.") },
            confirmButton = {
                Button(
                    onClick = {
                        showConfirmSolutionDialog = false
                        isHintBusy = true
                        scope.launch {
                            when (val res = api.revealSolution(slug)) {
                                is ApiOutcome.Success -> solutionState = res.value
                                is ApiOutcome.Failure -> hintError = res.message
                            }
                            isHintBusy = false
                        }
                    },
                ) {
                    Text("Reveal Solution")
                }
            },
            dismissButton = {
                TextButton(onClick = { showConfirmSolutionDialog = false }) {
                    Text("Cancel")
                }
            },
        )
    }
}

@Composable
private fun RunResultCard(result: RunQueryResponse) {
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
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(
                        imageVector = if (result.success) Icons.Default.CheckCircle else Icons.Default.ErrorOutline,
                        contentDescription = null,
                        tint = if (result.success) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                    )
                    Text(
                        text = if (result.success) "Sample Executed" else "SQL Error",
                        style = MaterialTheme.typography.titleMedium,
                    )
                }
                if (result.success) {
                    Text(
                        text = "${result.executionTimeMs} ms",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            if (result.success) {
                SqlResultTable(
                    columns = result.columns,
                    rows = jsonRowsToStrings(result.rows),
                    truncated = result.truncated,
                    totalRows = result.rowCount,
                )
            } else {
                Text(
                    text = "${result.error?.code ?: "ERROR"}: ${result.error?.message ?: "Query failed."}",
                    fontFamily = FontFamily.Monospace,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }
        }
    }
}

@Composable
private fun SubmitResultCard(result: SubmitResponse) {
    val isCorrect = result.verdict == "correct"
    Card(
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .border(
                1.dp,
                if (isCorrect) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline,
                RoundedCornerShape(14.dp),
            ),
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = when (result.verdict) {
                        "correct" -> "Accepted (${result.passed}/${result.total})"
                        "incorrect" -> "Wrong Answer (${result.passed}/${result.total})"
                        "timeout" -> "Time Limit Exceeded"
                        else -> "Execution Error"
                    },
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = if (isCorrect) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (result.xpAwarded > 0) {
                        Surface(
                            color = MaterialTheme.colorScheme.primary,
                            shape = RoundedCornerShape(50),
                        ) {
                            Text(
                                text = "+${result.xpAwarded} XP",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                            )
                        }
                    }
                    Text(
                        text = "${result.runtimeMs} ms",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }

            result.error?.let { err ->
                Text(
                    text = "${err.code}: ${err.message}",
                    fontFamily = FontFamily.Monospace,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }

            result.message?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }

            result.sampleDiff?.let { diff ->
                diff.reason?.let {
                    Text(
                        text = "Sample mismatch: $it",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                }
                Text("Your Sample Output (${diff.actualRowCount} rows)", style = MaterialTheme.typography.labelMedium)
                SqlResultTable(columns = diff.actualColumns, rows = jsonRowsToStrings(diff.actualRows))
                Spacer(modifier = Modifier.height(6.dp))
                Text("Expected Sample Output (${diff.expectedRowCount} rows)", style = MaterialTheme.typography.labelMedium)
                SqlResultTable(columns = diff.expectedColumns, rows = jsonRowsToStrings(diff.expectedRows))
            }
        }
    }
}
