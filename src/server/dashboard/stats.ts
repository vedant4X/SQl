import type { RowDataPacket } from "mysql2";
import { getAppPool, toDate } from "@/server/db";
import { calculateLevel } from "@/server/xp";
import { getAllTopics, getInterviewPatternTitle, getInterviewQuestions, getQuestion, getQuestionNumber, getTopic } from "@/server/curriculum/catalog";
import { isValidTimeZone } from "@/server/settings/validation";

export interface SavedQuestionItem {
  slug: string;
  title: string;
  problemNumber: number;
  topicSlug: string;
  topicTitle: string;
  difficulty: "easy" | "medium" | "hard";
  dataset: string;
  status: "attempted" | "solved" | null;
  savedAt: string;
}

export interface RecommendedQuestionItem {
  slug: string;
  title: string;
  problemNumber: number;
  topicSlug: string;
  topicTitle: string;
  level: number;
  difficulty: "easy" | "medium" | "hard";
  dataset: string;
  status: "attempted" | null;
}

export interface DashboardData {
  totalXp: number;
  level: number;
  currentLevelFloorXp: number;
  nextLevelXp: number;
  streak: number;
  timezone: string;
  attempts: number;
  correctAttempts: number;
  accuracy: number | null;
  solvedCount: number;
  totalQuestions: number;
  interviewSolvedCount: number;
  interviewTotalQuestions: number;
  savedQuestions: SavedQuestionItem[];
  recommendedQuestions: RecommendedQuestionItem[];
}

/**
 * Formats a UTC Date into a local YYYY-MM-DD calendar date key in the user's IANA timezone.
 */
const dateKeyFormatters = new Map<string, Intl.DateTimeFormat>();

export function toLocalDateKey(date: Date, timeZone: string): string {
  const safeTz = isValidTimeZone(timeZone) ? timeZone.trim() : "UTC";
  let formatter = dateKeyFormatters.get(safeTz);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dateKeyFormatters.set(safeTz, formatter);
  }
  const parts = formatter.formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

/**
 * Returns the previous YYYY-MM-DD calendar date using pure UTC date-component arithmetic
 * so daylight-saving 23h/25h days never skip or double-count a day.
 */
export function previousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map((n) => parseInt(n, 10));
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  return prev.toISOString().slice(0, 10);
}

/**
 * Computes consecutive active day streak in the user's local timezone.
 * Active if the user solved at least once today or yesterday in their timezone.
 */
export function calculateStreakDays(
  correctDates: Date[],
  timeZone: string,
  now: Date = new Date()
): number {
  if (correctDates.length === 0) return 0;

  const safeTz = isValidTimeZone(timeZone) ? timeZone.trim() : "UTC";
  const todayKey = toLocalDateKey(now, safeTz);
  const yesterdayKey = previousDateKey(todayKey);

  const dateSet = new Set<string>();
  for (const dt of correctDates) {
    if (Number.isNaN(dt.getTime())) continue;
    const key = toLocalDateKey(dt, safeTz);
    if (key <= todayKey) {
      dateSet.add(key);
    }
  }

  let cursor: string | null = null;
  if (dateSet.has(todayKey)) {
    cursor = todayKey;
  } else if (dateSet.has(yesterdayKey)) {
    cursor = yesterdayKey;
  } else {
    return 0;
  }

  let streak = 0;
  while (dateSet.has(cursor)) {
    streak += 1;
    cursor = previousDateKey(cursor);
  }
  return streak;
}

/**
 * Queries real user stats, saved questions, and curriculum recommendations.
 */
export async function getUserDashboardData(
  userId: string,
  timeZone: string,
  now: Date = new Date()
): Promise<DashboardData> {
  const pool = getAppPool();
  const safeTz = isValidTimeZone(timeZone) ? timeZone.trim() : "UTC";

  const [
    [xpRows],
    [submissionRows],
    [progressRows],
    [savedRows],
  ] = await Promise.all([
    pool.query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(amount), 0) AS totalXp FROM xp_events WHERE user_id = ?",
      [userId]
    ),
    pool.query<RowDataPacket[]>(
      "SELECT verdict, created_at FROM submissions WHERE user_id = ? ORDER BY created_at DESC",
      [userId]
    ),
    pool.query<RowDataPacket[]>(
      "SELECT question_id, status FROM question_progress WHERE user_id = ?",
      [userId]
    ),
    pool.query<RowDataPacket[]>(
      "SELECT question_id, created_at FROM saved_questions WHERE user_id = ? ORDER BY created_at DESC",
      [userId]
    ),
  ]);

  const totalXp = Number(xpRows[0]?.totalXp ?? 0);
  const level = calculateLevel(totalXp);
  const currentLevelFloorXp = (level - 1) * (level - 1) * 50;
  const nextLevelXp = level * level * 50;

  const attempts = submissionRows.length;
  let correctAttempts = 0;
  const correctDates: Date[] = [];

  for (const row of submissionRows) {
    if (row.verdict === "correct") {
      correctAttempts += 1;
      const dt = toDate(row.created_at);
      if (dt) correctDates.push(dt);
    }
  }

  const accuracy = attempts > 0 ? Math.round((correctAttempts / attempts) * 100) : null;
  const streak = calculateStreakDays(correctDates, safeTz, now);

  const progressMap = new Map<string, "attempted" | "solved">();
  for (const row of progressRows) {
    const status = row.status as "attempted" | "solved";
    progressMap.set(row.question_id, status);
  }

  // Build ordered topic map and curriculum question list
  const topics = getAllTopics();
  const topicTitleBySlug = new Map<string, string>();
  const attemptedQueue: RecommendedQuestionItem[] = [];
  const untouchedQueue: RecommendedQuestionItem[] = [];
  let totalQuestions = 0;
  let solvedCount = 0;

  for (const topicMeta of topics) {
    topicTitleBySlug.set(topicMeta.slug, topicMeta.title);
    const topicData = getTopic(topicMeta.slug);
    if (!topicData) continue;

    for (const q of topicData.questions) {
      totalQuestions += 1;
      const status = progressMap.get(q.slug) ?? null;
      if (status === "solved") {
        solvedCount += 1;
      } else if (status === "attempted") {
        attemptedQueue.push({
          slug: q.slug,
          title: q.title,
          problemNumber: q.problemNumber,
          topicSlug: topicMeta.slug,
          topicTitle: topicMeta.title,
          level: q.level,
          difficulty: q.difficulty,
          dataset: q.dataset,
          status: "attempted",
        });
      } else if (status === null) {
        untouchedQueue.push({
          slug: q.slug,
          title: q.title,
          problemNumber: q.problemNumber,
          topicSlug: topicMeta.slug,
          topicTitle: topicMeta.title,
          level: q.level,
          difficulty: q.difficulty,
          dataset: q.dataset,
          status: null,
        });
      }
    }
  }

  const recommendedQuestions = [...attemptedQueue, ...untouchedQueue].slice(0, 4);

  const savedQuestions: SavedQuestionItem[] = [];
  for (const row of savedRows) {
    const q = getQuestion(row.question_id);
    if (!q) continue;
    const savedDate = toDate(row.created_at) ?? now;
    savedQuestions.push({
      slug: q.slug,
      title: q.title,
      problemNumber: getQuestionNumber(q.slug) ?? q.order,
      topicSlug: q.topic,
      topicTitle: topicTitleBySlug.get(q.topic) ?? getInterviewPatternTitle(q.topic) ?? q.topic,
      difficulty: q.difficulty,
      dataset: q.dataset,
      status: progressMap.get(q.slug) ?? null,
      savedAt: savedDate.toISOString(),
    });
  }

  const interviewQuestions = getInterviewQuestions();
  const interviewSolvedCount = interviewQuestions.filter((q) => progressMap.get(q.slug) === "solved").length;

  return {
    totalXp,
    level,
    currentLevelFloorXp,
    nextLevelXp,
    streak,
    timezone: safeTz,
    attempts,
    correctAttempts,
    accuracy,
    solvedCount,
    totalQuestions,
    interviewSolvedCount,
    interviewTotalQuestions: interviewQuestions.length,
    savedQuestions,
    recommendedQuestions,
  };
}
