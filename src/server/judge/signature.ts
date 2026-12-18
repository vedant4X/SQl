import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";

export interface GradingAttestationPayload {
  userId: string;
  questionSlug: string;
  submissionId: string;
  verdict: "correct" | "incorrect" | "error" | "timeout";
  passed: number;
  total: number;
  runtimeMs: number;
  xpAwarded: number;
}

function canonicalPayload(p: GradingAttestationPayload): string {
  return [
    p.userId,
    p.questionSlug,
    p.submissionId,
    p.verdict,
    String(p.passed),
    String(p.total),
    String(p.runtimeMs),
    String(p.xpAwarded),
  ].join("|");
}

export function signGradingOutcome(payload: GradingAttestationPayload): string {
  return createHmac("sha256", env.SESSION_SECRET)
    .update(`grading:${canonicalPayload(payload)}`)
    .digest("base64url");
}

export function verifyGradingOutcome(
  payload: GradingAttestationPayload,
  signature: string
): boolean {
  if (!signature || typeof signature !== "string") return false;
  const expected = signGradingOutcome(payload);
  const a = Buffer.from(signature, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
