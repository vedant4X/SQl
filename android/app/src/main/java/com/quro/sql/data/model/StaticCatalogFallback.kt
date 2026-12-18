package com.quro.sql.data.model

/**
 * Fallback metadata for Quro's 12 topics and 15 datasets when connecting to an
 * un-updated deployment that doesn't yet expose GET /api/topics or GET /api/datasets.
 * Contains strictly public catalog names/descriptions—no hidden data or solutions.
 */
object StaticCatalogFallback {
    val topics: List<TopicMeta> = listOf(
        TopicMeta("select-basics", "SQL & SELECT Basics", "Projections & Basic Queries", "Master column projections, table retrieval, arithmetic expressions, and column aliases.", 1, 1, "Database", 32),
        TopicMeta("where-filtering", "WHERE & Logical Operators", "Row Filtering & Predicates", "Filter relational rows using comparison operators, compound boolean logic, pattern matching, and null checks.", 1, 2, "SlidersHorizontal", 32),
        TopicMeta("distinct", "DISTINCT Deduplication", "Unique Value Projections", "Eliminate duplicate rows, evaluate multi-column uniqueness, and extract distinct categorical dimensions.", 1, 3, "Filter", 32),
        TopicMeta("ordering-pagination", "Ordering and Pagination", "ORDER BY, Ties & LIMIT / OFFSET", "Sort ascending and descending result sets, enforce multi-column deterministic tiebreakers, and slice pages with LIMIT and OFFSET.", 2, 4, "ArrowUpDown", 32),
        TopicMeta("aggregation-grouping", "Aggregation and Grouping", "GROUP BY, HAVING & Summary Aggregates", "Summarize datasets with COUNT, SUM, AVG, MIN, and MAX, segment groups accurately, and filter post-aggregation results with HAVING.", 3, 5, "BarChart3", 32),
        TopicMeta("joins", "Relational Joins", "INNER, LEFT, RIGHT, Self & Cross Joins", "Combine normalized tables across foreign keys, preserve unmatched entities with outer joins, and compare rows via self-joins.", 4, 6, "GitMerge", 32),
        TopicMeta("subqueries-exists", "Subqueries and EXISTS", "Scalar, Correlated, IN & Semi-Joins", "Write scalar, multi-row, derived-table, and correlated subqueries with EXISTS / NOT EXISTS while handling NULL semantics safely.", 5, 7, "Layers", 32),
        TopicMeta("ctes", "Common Table Expressions", "WITH Clauses, Chained & Recursive CTEs", "Break down multi-step relational problems using readable single, chained, and bounded recursive CTE pipelines.", 6, 8, "Workflow", 32),
        TopicMeta("ranking-windows", "Ranking Window Functions", "ROW_NUMBER, RANK, DENSE_RANK & NTILE", "Assign row numbers, handle dense vs sparse ranking ties, partition top-N-per-group leaderboards, and bucket records into quartiles.", 7, 9, "Trophy", 32),
        TopicMeta("offset-aggregate-windows", "Offset and Aggregate Windows", "LAG, LEAD, Running Totals & Frames", "Compare consecutive events with LAG/LEAD, compute cumulative totals, moving averages, and custom ROWS/RANGE window frames.", 8, 10, "TrendingUp", 32),
        TopicMeta("case-strings-dates", "CASE, Strings and Dates", "Conditional Buckets, Text & Calendar Math", "Build conditional pivoting with CASE WHEN, normalize text values, and calculate date intervals cleanly across datasets.", 9, 11, "Calendar", 32),
        TopicMeta("query-optimization", "Query Optimization", "SARGable Predicates & Anti-Pattern Rewrites", "Refactor non-SARGable filters, redundant sorts, nullable NOT IN pitfalls, and correlated subqueries into clean, equivalent SQL.", 10, 12, "Zap", 32),
    )

    val datasets: List<DatasetMeta> = listOf(
        DatasetMeta("employeedb", "Employee DB", "educational", "Corporate organizational structure, departments, employee compensation, and job titles.", 4),
        DatasetMeta("ecommercedb", "E-Commerce DB", "educational", "Online store customers, product catalogs, customer orders, and transaction payments.", 4),
        DatasetMeta("collegedb", "College DB", "educational", "Academic institutions, professors, courses, student records, and course enrollments.", 4),
        DatasetMeta("airline", "Airline System", "scenario", "Flight operations, airport schedules, passenger bookings, and ticket itineraries.", 4),
        DatasetMeta("banking", "Banking Core", "scenario", "Customer accounts, branch networks, wire transactions, and loan balances.", 4),
        DatasetMeta("finance", "Market Finance", "scenario", "Public companies, stock exchange tickers, portfolio executions, and dividends.", 4),
        DatasetMeta("food_delivery", "Food Delivery", "scenario", "Restaurant menus, customer food orders, courier tracking, and meal dispatches.", 4),
        DatasetMeta("hospital", "Hospital Clinical", "scenario", "Inpatient appointments, physicians, medical records, and departmental logs.", 4),
        DatasetMeta("hotel", "Hotel Hospitality", "scenario", "Room inventory, guest stays, booking reservations, and folio checkout billing.", 4),
        DatasetMeta("hr", "HR Talent", "scenario", "Job requisitions, applicant resumes, interview ratings, and offer letters.", 4),
        DatasetMeta("inventory", "Supply Inventory", "scenario", "Warehouse stock levels, supplier shipments, product barcodes, and bin movements.", 4),
        DatasetMeta("library", "Public Library", "scenario", "Catalog book editions, literary authors, patron cardholders, and loan checkouts.", 4),
        DatasetMeta("movie_streaming", "Movie Streaming", "scenario", "Media content titles, genres, user subscriber tiers, and playback logs.", 4),
        DatasetMeta("sales", "Enterprise Sales", "scenario", "Sales territories, enterprise CRM leads, deal pipelines, and commission payouts.", 4),
        DatasetMeta("social_media", "Social Media", "scenario", "User profiles, content feeds, threaded discussions, likes, and follower graphs.", 4),
    )
}
