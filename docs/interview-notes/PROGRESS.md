# Interview and Notes progress

The original checkout contains 384 questions and 96 Level 1 questions. The feature worktree is based on local `origin/master` at `9cb347b`, where the spec's 480 questions, 120 Level 1 questions, and 12 topics are already present.

| Milestone | Status |
| --- | --- |
| M1 Playground flag and navigation | In a separate browser run, the flag restored desktop, mobile, footer and hero links and removed noindex. The 1024px administrator navigation fit and theme controls stayed fixed after the account loaded, including with Playground restored. |
| M2 Catalog, practice, dashboard and Interview UI | The catalog tests preserved 480 curriculum questions, 12 topics and 120 Level 1 questions. Integration and browser checks verified grading, separate dashboard counts, and authenticated restoration of hints and solutions. |
| M3 Interview questions | All 36 reference answers passed submit on all three variants and all 36 shortcuts were rejected locally. Preview MySQL 8.4.13 passed all 108 reference queries. |
| M4 Notes, examples and links | All 15 printed examples matched local and preview MySQL. All 15 details were pre-rendered. Search, keyboard copy, and Now solve passed browser checks. |
| M5 Build, browser checks and final review | Full verification and the final production build passed. Playwright exited 0 with 288 passed. CodeRabbit review completed and the follow-up disconnected after the fixes. |

| Pattern | Warm-up | Core | Tough | Note |
| --- | --- | --- | --- | --- |
| Nth highest | [x] | [x] | [x] | [x] |
| Top N per group | [x] | [x] | [x] | [x] |
| Duplicates | [x] | [x] | [x] | [x] |
| Anti-joins | [x] | [x] | [x] | [x] |
| Conditional aggregation | [x] | [x] | [x] | [x] |
| Above the group average | [x] | [x] | [x] | [x] |
| Running totals | [x] | [x] | [x] | [x] |
| Period change | [x] | [x] | [x] | [x] |
| Gaps and islands | [x] | [x] | [x] | [x] |
| Median and percentiles | [x] | [x] | [x] | [x] |
| Cohorts and retention | [x] | [x] | [x] | [x] |
| NULL traps | [x] | [x] | [x] | [x] |

Local MySQL validated all three variants per interview question and matched all 15 printed note examples, including the logical execution order, JOIN types, and indexes with EXPLAIN notes. Submit integration independently accepted every reference and rejected every shortcut. Preview MySQL 8.4.13 independently passed 108/108 interview reference runs and matched all 15 printed note examples. Preview readiness verified TLS, 13 app tables, 45 dataset schemas, and all four grant checks.

CodeRabbit M5 completed and found one minor mismatch between the month-over-month template and its calendar illustration. The template now fills missing months before applying LAG. The 24 submissions per integration user are under the existing limit of 30 per minute. The mobile test determines which navigation to inspect before opening the drawer. The repeated date and effective-date warnings were refuted by the dataset schema. The verification review ended when the CodeRabbit WebSocket closed. No paid continuation was used.

CodeRabbit M4 found one minor ambiguity in the top-N note. It now specifies ranking by the metric alone and keeping the unique key only in the final sort.

CodeRabbit M3 found one minor signed-arithmetic issue in monthly streaks. The original expression raised ER_DATA_OUT_OF_RANGE on a January 2000 start. The signed row position produced the expected -1 island key. Rejected four unverified findings after confirming both e-commerce date fields are DATE and the salary key is unique on employee_id and from_date.

Verification output: npm ci added 445 packages and found 0 vulnerabilities. npm run verify passed 177 unit tests in 21 files and 355 integration tests in 35 files. The validator passed all 516 questions and 15 notes, with the MySQL reference-query checks active. The production build has 62 app route entries and 15 static note details. Production Playwright reported 288 passed (5.2m). Browser checks used the local test database and file mailer with the optimized production build. Interview, an accepted solve, Notes, and a note were checked at 375px and 1440px in light and dark, including keyboard copy and the note-to-solve link.

CodeRabbit M1 completed with zero confirmed findings and two unverified checks for working routes and navigation width. M2 completed with zero confirmed findings and five unverified checks for note links and unlocked-content restoration.
