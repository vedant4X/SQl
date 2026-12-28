# Quro Curriculum Content Progress

The challenge ladder brings the curriculum to **480 questions** across **12 topics**, with **40 per topic** and **120 in Level 1**.

## Original Curriculum Rollout

Target: 9 topics (1 per level for Levels 2–10), 32 questions each = 288 new questions (384 total).
Per-level mix: 12 easy, 12 medium, 8 hard.

| Level | Topic Slug | Title | Batch 1 (1-8) | Batch 2 (9-16) | Batch 3 (17-24) | Batch 4 (25-32) | Validator (`sample`/`hidden1`/`hidden2`) | Fresh Subagent Blind Solve | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | `ordering-pagination` | Ordering and Pagination | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 3 | `aggregation-grouping` | Aggregation and Grouping | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 4 | `joins` | Joins | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 5 | `subqueries-exists` | Subqueries and EXISTS | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 6 | `ctes` | Common Table Expressions | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 7 | `ranking-windows` | Ranking Window Functions | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 8 | `offset-aggregate-windows` | Offset and Aggregate Windows | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 9 | `case-strings-dates` | CASE, Strings and Dates | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |
| 10 | `query-optimization` | Query Optimization | done (1-8) | done (9-16) | done (17-24) | done (25-32) | PASS (sample/hidden1/hidden2) | PASS (32/32) | done |

## Original Verification & Subagent Notes
- Total curriculum content: **384 questions** across **12 topics** (`96` in Level 1 + `288` new across Levels 2–10, `32` per level: `12 easy`, `12 medium`, `8 hard` across all 15 datasets).
- All 384 reference queries validated against MySQL (`sample`, `hidden1`, `hidden2`) via `npm run content:validate` and `verify-level.mjs`.
- Redacted 29 full-solution `starterQuery` entries across Levels 3, 5, 7, and 8 into scaffold templates so no solution code is sent outside gated endpoints.
- Fresh `sql-blind-solver` subagent verification: **32/32 PASS** on every Level 2–10 topic (`288/288` across `sample`, `hidden1`, and `hidden2`).

## Level 10 Future Work (EXPLAIN-Based Grading)
Level 10 currently covers only result-row-gradable query optimization rewrites (SARGable predicates, filter pushdown, `EXISTS` semi-joins, `NOT EXISTS` anti-joins, window replacements for correlated subqueries, pre-aggregation CTEs, and single-pass conditional aggregation). Adding an `EXPLAIN FORMAT=JSON` / execution-plan grader in the judge would enable covering:
1. Composite B-tree index column ordering and leftmost-prefix matching (`(a, b)` vs `(b, a)`).
2. Covering index (`Using index`) design vs secondary index lookups with bookmark table reads.
3. Access type improvements (`ALL` / `index` full scans vs `ref` / `range` / `eq_ref` / `const`).
4. Eliminating `Using filesort` and `Using temporary` via aligned `GROUP BY` / `ORDER BY` index ordering.
5. Choosing join order, avoiding type-conversion implicit casts (`VARCHAR` vs `INT`), and reducing `rows` examined on multi-table plans.
