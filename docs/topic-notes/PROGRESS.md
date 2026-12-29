# SQL Topic Notes progress

Base `origin/master` at `5dd3990`. The original validator walks content/notes recursively and requires 15 notes. The 12 pattern notes and three core notes keep their original URLs. There are 113 topic entries including three core links, giving 110 new files. The curriculum has 12 topics. For modules without a direct match, practice points to an adjacent read-only skill.

### 1. Foundations

- Relational model
  - [x] Tables, rows and columns
  - [x] Primary and foreign keys
  - [x] Relationships
- Data types
  - [x] Numbers
  - [x] Strings
  - [x] Date and time
  - [x] NULL
- Query basics
  - [x] Statement categories
  - [x] Logical execution order (existing link)

### 2. SELECT

- Projection
  - [x] Choosing columns
  - [x] Aliases
  - [x] Expressions and arithmetic
- Operators
  - [x] Integer and decimal division
  - [x] Operator precedence

### 3. Filtering

- Predicates
  - [x] Comparisons
  - [x] BETWEEN
  - [x] IN
  - [x] LIKE and wildcards
- Logic
  - [x] AND, OR, NOT
  - [x] Three-valued logic
  - [x] IS NULL and <=>

### 4. DISTINCT

- Deduplication
  - [x] One column
  - [x] Several columns
  - [x] DISTINCT vs GROUP BY

### 5. Sorting and pagination

- ORDER BY
  - [x] Multiple keys
  - [x] NULL ordering
  - [x] Tiebreakers
- LIMIT
  - [x] LIMIT and OFFSET
  - [x] Keyset pagination

### 6. Aggregation

- Functions
  - [x] COUNT forms
  - [x] SUM and AVG
  - [x] MIN and MAX
  - [x] GROUP_CONCAT
- Grouping
  - [x] GROUP BY
  - [x] ONLY_FULL_GROUP_BY
  - [x] HAVING vs WHERE
  - [x] WITH ROLLUP
- Conditional
  - [x] CASE inside aggregates
  - [x] Pivoting

### 7. Joins

- Basic
  - [x] INNER JOIN
  - [x] LEFT and RIGHT JOIN
  - [x] CROSS JOIN
  - [x] Join types overview (existing link)
- Patterns
  - [x] Self join
  - [x] Anti-join
  - [x] Semi-join
  - [x] Emulating FULL OUTER JOIN
- Pitfalls
  - [x] ON vs WHERE
  - [x] Row multiplication
  - [x] NULL keys

### 8. Set operations

- Combining
  - [x] UNION vs UNION ALL
  - [x] INTERSECT
  - [x] EXCEPT

### 9. Subqueries

- Shapes
  - [x] Scalar subquery
  - [x] Multi-row subquery
  - [x] Derived table
  - [x] LATERAL
- Correlation
  - [x] Correlated subquery
  - [x] EXISTS and NOT EXISTS
  - [x] NOT IN with NULL

### 10. CTEs

- Basics
  - [x] Single CTE
  - [x] Chained CTEs
- Recursion
  - [x] Anchor and recursive parts
  - [x] Series generation
  - [x] Depth limit

### 11. Window functions

- Basics
  - [x] OVER
  - [x] PARTITION BY
  - [x] Window vs GROUP BY
- Ranking
  - [x] ROW_NUMBER
  - [x] RANK and DENSE_RANK
  - [x] NTILE
- Offset
  - [x] LAG and LEAD
  - [x] FIRST_VALUE and LAST_VALUE
- Frames
  - [x] Running total
  - [x] Moving average
  - [x] ROWS vs RANGE
  - [x] Default frame

### 12. CASE, strings and dates

- Conditional
  - [x] CASE
  - [x] COALESCE
  - [x] NULLIF
- Strings
  - [x] Concatenation
  - [x] Substring and position
  - [x] Trim, case and padding
- Dates
  - [x] Extracting parts
  - [x] Date arithmetic
  - [x] Formatting
  - [x] Bucketing

### 13. Performance

- Indexes
  - [x] B-tree
  - [x] Composite and leftmost prefix
  - [x] Covering indexes
  - [x] Indexes and EXPLAIN (existing link)
- Plans
  - [x] Reading EXPLAIN
  - [x] EXPLAIN ANALYZE
  - [x] Access types
- Rewrites
  - [x] SARGable predicates
  - [x] Filtering early

### 14. Data definition

- Tables
  - [x] CREATE and ALTER
  - [x] Constraints
  - [x] Views

### 15. Data modification and transactions

- DML
  - [x] INSERT
  - [x] UPDATE
  - [x] DELETE vs TRUNCATE vs DROP
  - [x] Upsert
- Transactions
  - [x] ACID
  - [x] COMMIT, ROLLBACK and SAVEPOINT
  - [x] Isolation levels
  - [x] Locks and deadlocks

### 16. Database design

- Normalization
  - [x] 1NF
  - [x] 2NF
  - [x] 3NF
- Modelling
  - [x] One-to-many
  - [x] Many-to-many
  - [x] Denormalization

## Verification

- M1. TypeScript and lint passed. MySQL ran the reference checks, 15 existing examples and 2 new examples.
- Validated foundations/relational-model schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated foundations/data-types schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated foundations/query-basics schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated select/projection schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated select/operators schema and read sample inputs and both outputs per new lesson from MySQL.
- M1 CodeRabbit completed with zero confirmed findings. Checked three questions. Core links enter the tree with their respective modules, validator resolves references and adjacency is called only with a matched entry.
- Validated filtering/predicates schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated filtering/logic schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated distinct/deduplication schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated sorting-pagination/order-by schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated sorting-pagination/limit schema and read sample inputs and both outputs per new lesson from MySQL.
- M2. All 516 reference checks across sample and hidden variants, 15 existing examples and 84 concept input/output queries passed. 4 catalog tests passed with local environment loaded.
- Validated aggregation/functions schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated aggregation/grouping schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated aggregation/conditional schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated joins/basic schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated joins/patterns schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated joins/pitfalls schema and read sample inputs and both outputs per new lesson from MySQL.
- M2 CodeRabbit reported four minor issues. Clarified minimum price, self references and scalar NULL semantics. Corrected fee arithmetic and checked its values on MySQL. The first input exists, interview links are separate from diagrams and the cursor uses a required date.
- Validated set-operations/combining schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated subqueries/shapes schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated subqueries/correlation schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated ctes/basics schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated ctes/recursion schema and read sample inputs and both outputs per new lesson from MySQL.
- M3 MySQL passed 516 reference checks, 15 legacy samples and 189 new sample reads.
- Validated window-functions/basics schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated window-functions/ranking schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated window-functions/offset schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated window-functions/frames schema and read sample inputs and both outputs per new lesson from MySQL.
- M3 CodeRabbit completed with no confirmed findings. Inspected the suggested anti-join link. Links route to independent interview notes. Use the duplicate pattern for inner join multiplicity.
- Validated case-strings-dates/conditional schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated case-strings-dates/strings schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated case-strings-dates/dates schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated performance/indexes schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated performance/plans schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated performance/rewrites schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated data-definition/tables schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated data-modification/dml schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated data-modification/transactions schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated database-design/normalization schema and read sample inputs and both outputs per new lesson from MySQL.
- Validated database-design/modelling schema and read sample inputs and both outputs per new lesson from MySQL.
- M4 MySQL passed 516 reference checks, 15 legacy samples and 330 new sample reads.
- M4 CodeRabbit not run. Free CLI review allowance exhausted. No paid continuation.
- M5. The chooser, interview index, module links and concept paths passed browser checks. Desktop and mobile ran the accessibility and overflow checks in both themes. The mobile account test registered a new local test user, submitted Interview Q1 and checked the solved card and level counter. Preview MySQL 8.4, read-only, matched all 110 inputs and 220 outputs. The production build rendered 144 Notes URLs with 36,749 topic links and fragment references checked, zero broken.

Local verification output with the existing environment loaded for this worktree

```text
Tests  181 passed (181)
Tests  355 passed (355)
MySQL 8.0.46 reference checks completed.
Checking 330 topic examples on MySQL sample datasets...
All 516 questions and 15 notes passed validation.
✓ Generating static pages (182/182)
312 passed (6.6m)
```

The signed-in mobile smoke test used a local test account. Verification against the signed-in production account still requires access to the user's restored Edge tab.

## Review and release

M1 through M3 used `origin/master` as the review base because the local master worktree was behind. M5 CodeRabbit review was not run. The CLI reported its free limit again. The full project checks, read-only checks and manual link audit are recorded above.

After release approval, push the feature branch for review and use a Vercel preview to check the built routes, the topic drawer and existing core note URLs. Merge the approved change into master and verify the production Notes chooser, topic navigation and mobile Interview progress on the production domain. This feature uses traced JSON files and the current database structure.

## Blocked

The free CodeRabbit CLI review quota was exhausted after M3.
