import { describe, it, expect, afterAll } from "vitest";
import crypto from "node:crypto";
import { getAppPool, formatUtcDateTime } from "@/server/db";
import { getUserDashboardData } from "@/server/dashboard/stats";

const createdUserIds: string[] = [];

async function seedDashboardUser(timezone: string) {
  const userId = crypto.randomUUID();
  createdUserIds.push(userId);
  const pool = getAppPool();
  const nowStr = formatUtcDateTime(new Date());
  const email = `dash_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@example.com`;
  const username = `dash_${Date.now().toString(36)}`.slice(0, 24);

  await pool.query(
    `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'hash123', 'Dashboard Tester', 'user', ?, ?, ?)`,
    [userId, email, email.toLowerCase(), username, username.toLowerCase(), timezone, nowStr, nowStr]
  );

  return { userId };
}

describe("Dashboard Stats Aggregation (src/server/dashboard/stats.ts)", () => {
  afterAll(async () => {
    if (createdUserIds.length > 0) {
      const pool = getAppPool();
      await pool.query("DELETE FROM users WHERE id IN (?)", [createdUserIds]);
    }
  });

  it("computes real XP, level, attempts, accuracy, timezone streak across midnight, saved questions, and recommendations", async () => {
    const { userId } = await seedDashboardUser("Asia/Kolkata");
    const pool = getAppPool();

    const sub1 = new Date("2026-12-04T18:20:00.000Z"); // 23:50 IST on Dec 4
    const sub2 = new Date("2026-12-04T18:40:00.000Z"); // 00:10 IST on Dec 5
    const sub3 = new Date("2026-12-04T19:00:00.000Z"); // 00:30 IST on Dec 5 (incorrect)
    const now = new Date("2026-12-05T06:00:00.000Z"); // 11:30 IST on Dec 5

    // 2 correct + 1 incorrect => 3 attempts, 67% accuracy
    await pool.query(
      `INSERT INTO submissions (id, user_id, question_id, query_text, verdict, passed, total, runtime_ms, error_code, created_at)
       VALUES
         (?, ?, 'select-all-departments', 'SELECT * FROM departments', 'correct', 3, 3, 12, NULL, ?),
         (?, ?, 'select-airline-destinations', 'SELECT destination FROM flights', 'correct', 3, 3, 14, NULL, ?),
         (?, ?, 'select-concat-employee-full-name', 'SELECT bad FROM departments', 'incorrect', 0, 3, 8, NULL, ?)`,
      [
        crypto.randomUUID(), userId, formatUtcDateTime(sub1),
        crypto.randomUUID(), userId, formatUtcDateTime(sub2),
        crypto.randomUUID(), userId, formatUtcDateTime(sub3),
      ]
    );

    // XP: 20 + 40 = 60 XP -> Level 2 (floor(sqrt(60/50)) + 1 = 2)
    await pool.query(
      `INSERT INTO xp_events (id, user_id, question_id, amount, created_at)
       VALUES
         (?, ?, 'select-all-departments', 20, ?),
         (?, ?, 'select-airline-destinations', 40, ?)`,
      [
        crypto.randomUUID(), userId, formatUtcDateTime(sub1),
        crypto.randomUUID(), userId, formatUtcDateTime(sub2),
      ]
    );

    // Question progress: 2 solved, 1 attempted
    await pool.query(
      `INSERT INTO question_progress (user_id, question_id, status, attempts, hints_used, solution_viewed, first_solved_at, best_runtime_ms, last_solved_query, last_solved_at)
       VALUES
         (?, 'select-all-departments', 'solved', 1, 0, 0, ?, 12, 'SELECT * FROM departments', ?),
         (?, 'select-airline-destinations', 'solved', 1, 0, 0, ?, 14, 'SELECT destination FROM flights', ?),
         (?, 'select-concat-employee-full-name', 'attempted', 1, 0, 0, NULL, NULL, NULL, NULL)`,
      [
        userId, formatUtcDateTime(sub1), formatUtcDateTime(sub1),
        userId, formatUtcDateTime(sub2), formatUtcDateTime(sub2),
        userId,
      ]
    );

    // Saved questions
    await pool.query(
      `INSERT INTO saved_questions (user_id, question_id, created_at)
       VALUES (?, 'select-concat-employee-full-name', ?)`,
      [userId, formatUtcDateTime(sub3)]
    );

    const istData = await getUserDashboardData(userId, "Asia/Kolkata", now);
    expect(istData.totalXp).toBe(60);
    expect(istData.level).toBe(2);
    expect(istData.attempts).toBe(3);
    expect(istData.correctAttempts).toBe(2);
    expect(istData.accuracy).toBe(67);
    expect(istData.solvedCount).toBe(2);
    expect(istData.streak).toBe(2);
    expect(istData.timezone).toBe("Asia/Kolkata");
    expect(istData.savedQuestions).toHaveLength(1);
    expect(istData.savedQuestions[0].slug).toBe("select-concat-employee-full-name");
    expect(istData.savedQuestions[0].status).toBe("attempted");

    // Attempted questions prioritized first, solved questions excluded
    expect(istData.recommendedQuestions.length).toBeGreaterThan(0);
    expect(istData.recommendedQuestions[0].slug).toBe("select-concat-employee-full-name");
    expect(istData.recommendedQuestions[0].status).toBe("attempted");
    expect(istData.recommendedQuestions.some((q) => q.slug === "select-all-departments")).toBe(false);

    // Switching timezone to UTC drops Dec 4 18:20Z + 18:40Z onto same UTC calendar day -> streak = 1
    const utcData = await getUserDashboardData(userId, "UTC", now);
    expect(utcData.streak).toBe(1);
  });
});
