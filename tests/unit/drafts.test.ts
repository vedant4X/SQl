import { describe, it, expect, beforeEach } from "vitest";
import {
  clearMergedLocalDrafts,
  collectLocalDraftsForMerge,
  PLAYGROUND_DRAFT_KEY,
  PLAYGROUND_LOCAL_STORAGE_KEY,
  parseStoredDraft,
  serializeStoredDraft,
} from "@/lib/drafts";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe("LocalStorage Draft Serialization & Merge Collection", () => {
  beforeEach(() => {
    const mockWindow = { localStorage: createMemoryStorage() };
    (globalThis as unknown as { window: { localStorage: Storage } }).window = mockWindow;
  });

  it("parses timestamped JSON drafts and legacy plain-text drafts safely", () => {
    const iso = "2026-12-05T12:00:00.000Z";
    const serialized = serializeStoredDraft("SELECT 1;", iso);
    expect(parseStoredDraft(serialized)).toEqual({ text: "SELECT 1;", updatedAt: iso });

    // Legacy string fallback returns updatedAt: null so it never overwrites timestamped account drafts
    expect(parseStoredDraft("SELECT * FROM legacy;")).toEqual({
      text: "SELECT * FROM legacy;",
      updatedAt: null,
    });
    expect(parseStoredDraft(null)).toBeNull();
  });

  it("collects question and playground drafts while ignoring unrelated keys, then clears merged keys", () => {
    const ls = (globalThis as unknown as { window: { localStorage: Storage } }).window.localStorage;
    ls.setItem(
      PLAYGROUND_LOCAL_STORAGE_KEY,
      serializeStoredDraft("CREATE TABLE p (id INT);", "2026-12-05T10:00:00.000Z")
    );
    ls.setItem(
      "quro_draft_select-all-departments",
      serializeStoredDraft("SELECT * FROM departments;", "2026-12-05T11:00:00.000Z")
    );
    ls.setItem("quro_mute", "true");
    ls.setItem("quro_guest_solved", "[\"select-all-departments\"]");

    const collected = collectLocalDraftsForMerge();
    expect(collected).toEqual(
      expect.arrayContaining([
        {
          key: PLAYGROUND_DRAFT_KEY,
          draftText: "CREATE TABLE p (id INT);",
          updatedAt: "2026-12-05T10:00:00.000Z",
        },
        {
          key: "select-all-departments",
          draftText: "SELECT * FROM departments;",
          updatedAt: "2026-12-05T11:00:00.000Z",
        },
      ])
    );
    expect(collected).toHaveLength(2);

    clearMergedLocalDrafts();
    expect(ls.getItem(PLAYGROUND_LOCAL_STORAGE_KEY)).toBeNull();
    expect(ls.getItem("quro_draft_select-all-departments")).toBeNull();
    expect(ls.getItem("quro_guest_solved")).toBeNull();
    // Preserve non-guest settings like audio mute
    expect(ls.getItem("quro_mute")).toBe("true");
  });
});
