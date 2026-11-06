export const BASE_XP_BY_DIFFICULTY = {
  easy: 20,
  medium: 40,
  hard: 60,
} as const;

export type Difficulty = keyof typeof BASE_XP_BY_DIFFICULTY;

/**
 * Calculates XP awarded for solving a question:
 * - Base XP: easy 20, medium 40, hard 60
 * - Each hint used cuts XP by 20% of base (1 hint = -20%, 2 hints = -40%, 3 hints = -60%)
 * - Viewing solution sets award to 0
 * - XP never goes below 0
 */
export function calculateQuestionXp(
  difficulty: Difficulty,
  hintsUsed: number,
  solutionViewed: boolean
): number {
  if (solutionViewed) {
    return 0;
  }

  const base = BASE_XP_BY_DIFFICULTY[difficulty] || 20;
  const clampedHints = Math.max(0, Math.min(3, hintsUsed));
  const penaltyFraction = clampedHints * 0.2; // 20% per hint
  const xp = base * (1 - penaltyFraction);

  return Math.max(0, Math.round(xp));
}

/**
 * Level = floor(sqrt(totalXP / 50)) + 1
 * 0 gives 1
 * 49 gives 1
 * 50 gives 2
 * 199 gives 2
 * 200 gives 3
 */
export function calculateLevel(totalXp: number): number {
  if (totalXp <= 0) return 1;
  return Math.floor(Math.sqrt(totalXp / 50)) + 1;
}
