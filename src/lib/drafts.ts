export const PLAYGROUND_DRAFT_KEY = "__playground__";
export const PLAYGROUND_LOCAL_STORAGE_KEY = "quro_playground_draft";
export const QUESTION_DRAFT_PREFIX = "quro_draft_";
export const MAX_DRAFT_LENGTH = 50000;

export interface ParsedLocalDraft {
  text: string;
  updatedAt: string | null;
}

export interface LocalDraftMergeItem {
  key: string;
  draftText: string;
  updatedAt: string | null;
}

/**
 * Parses a localStorage draft string. Supports both timestamped JSON payloads
 * (`{ text, updatedAt }`) and legacy plain-text SQL strings.
 */
export function parseStoredDraft(raw: string | null): ParsedLocalDraft | null {
  if (raw === null) return null;

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (
      parsed &&
      typeof parsed === "object" &&
      "text" in parsed &&
      typeof (parsed as { text: unknown }).text === "string"
    ) {
      const candidate = parsed as { text: string; updatedAt?: unknown };
      const updatedAt =
        typeof candidate.updatedAt === "string" && !Number.isNaN(Date.parse(candidate.updatedAt))
          ? candidate.updatedAt
          : null;
      return { text: candidate.text, updatedAt };
    }
  } catch {
    // Legacy plain-text draft fallback
  }

  return { text: raw, updatedAt: null };
}

export function serializeStoredDraft(
  text: string,
  updatedAt: string = new Date().toISOString()
): string {
  return JSON.stringify({ text, updatedAt });
}

export function readLocalQuestionDraft(slug: string): ParsedLocalDraft | null {
  if (typeof window === "undefined") return null;
  try {
    return parseStoredDraft(window.localStorage.getItem(`${QUESTION_DRAFT_PREFIX}${slug}`));
  } catch {
    return null;
  }
}

export function writeLocalQuestionDraft(
  slug: string,
  text: string,
  updatedAt: string = new Date().toISOString()
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${QUESTION_DRAFT_PREFIX}${slug}`,
      serializeStoredDraft(text, updatedAt)
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function readLocalPlaygroundDraft(): ParsedLocalDraft | null {
  if (typeof window === "undefined") return null;
  try {
    return parseStoredDraft(window.localStorage.getItem(PLAYGROUND_LOCAL_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function writeLocalPlaygroundDraft(
  text: string,
  updatedAt: string = new Date().toISOString()
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PLAYGROUND_LOCAL_STORAGE_KEY,
      serializeStoredDraft(text, updatedAt)
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function collectLocalDraftsForMerge(): LocalDraftMergeItem[] {
  if (typeof window === "undefined") return [];
  const drafts: LocalDraftMergeItem[] = [];

  try {
    const pg = readLocalPlaygroundDraft();
    if (pg && pg.text.length <= MAX_DRAFT_LENGTH) {
      drafts.push({
        key: PLAYGROUND_DRAFT_KEY,
        draftText: pg.text,
        updatedAt: pg.updatedAt,
      });
    }

    const keysToRead: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(QUESTION_DRAFT_PREFIX)) {
        keysToRead.push(k);
      }
    }

    for (const storageKey of keysToRead) {
      const slug = storageKey.slice(QUESTION_DRAFT_PREFIX.length).trim();
      if (!slug || slug === PLAYGROUND_DRAFT_KEY) continue;
      const parsed = parseStoredDraft(window.localStorage.getItem(storageKey));
      if (parsed && parsed.text.length <= MAX_DRAFT_LENGTH) {
        drafts.push({
          key: slug,
          draftText: parsed.text,
          updatedAt: parsed.updatedAt,
        });
      }
    }
  } catch {
    // Ignore restricted localStorage
  }

  return drafts;
}

export function clearMergedLocalDrafts(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem("quro_guest_solved");
    window.localStorage.removeItem(PLAYGROUND_LOCAL_STORAGE_KEY);

    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(QUESTION_DRAFT_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore restricted localStorage
  }
}
