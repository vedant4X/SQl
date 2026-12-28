import { describe, it, expect, beforeAll, afterAll } from "vitest";
import mysql from "mysql2/promise";
import { getCliSslConfig } from "../../scripts/lib/mysql-cli.mjs";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { env } from "@/server/env";
import { HOSTILE_STRINGS } from "../fixtures/hostile-strings";
import {
  normalizeEmail,
  normalizeUsername,
  cleanDisplayName,
  validatePassword,
} from "@/server/auth/validation";
import { escapeLikePattern, formatUtcDateTime } from "@/server/db";

describe("Database Layer Hostile Input & Invariant Suite (Section 6A & 17)", () => {
  let appConn: mysql.Connection;

  beforeAll(async () => {
    appConn = await mysql.createConnection({
      ssl: getCliSslConfig(),
      host: env.MYSQL_HOST,
      port: env.MYSQL_PORT,
      user: env.MYSQL_APP_USER,
      password: env.MYSQL_APP_PASSWORD,
      database: env.MYSQL_APP_DATABASE,
      charset: "utf8mb4",
      timezone: "Z",
    });

    // Clean test user data
    await appConn.query("DELETE FROM users WHERE email LIKE '%@test-hostile.dev'");
  });

  afterAll(async () => {
    await appConn.query("DELETE FROM users WHERE email LIKE '%@test-hostile.dev'");
    await appConn.end();
  });

  async function getUserCount(): Promise<number> {
    const [rows] = await appConn.query("SELECT COUNT(*) as cnt FROM users");
    return (rows as Array<{ cnt: number }>)[0].cnt;
  }

  it("SQL injection strings in queries run safely with ? placeholders", async () => {
    const initialCount = await getUserCount();

    // 1. Parameterized lookup of ' OR '1'='1
    const [rows] = await appConn.query(
      "SELECT * FROM users WHERE email = ? OR username = ?",
      [HOSTILE_STRINGS.sqlInjectionQuote, HOSTILE_STRINGS.sqlInjectionQuote]
    );
    expect(Array.isArray(rows)).toBe(true);
    expect((rows as unknown[]).length).toBe(0);

    // 2. Parameterized lookup of '; DROP TABLE users; --
    const [dropRows] = await appConn.query(
      "SELECT * FROM users WHERE display_name = ?",
      [HOSTILE_STRINGS.sqlInjectionDrop]
    );
    expect((dropRows as unknown[]).length).toBe(0);

    // Verify users table exists and row count is unchanged
    const finalCount = await getUserCount();
    expect(finalCount).toBe(initialCount);
  });

  it("Backslashes (single, double, trailing) save and read back identically", async () => {
    const id = crypto.randomUUID();
    const email = `slash-${id}@test-hostile.dev`;
    const emailNorm = normalizeEmail(email);
    const hash = await bcrypt.hash("Password123!", 12);
    const displayNameWithSlashes = "Slash \\ Test \\\\ Trailing\\";
    const cleanedName = cleanDisplayName(displayNameWithSlashes);
    const now = formatUtcDateTime(new Date());

    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'user', 'UTC', ?, ?)`,
      [id, email, emailNorm, hash, cleanedName, now, now]
    );

    const [rows] = await appConn.query(
      "SELECT display_name FROM users WHERE id = ?",
      [id]
    );
    const readName = (rows as Array<{ display_name: string }>)[0].display_name;
    expect(readName).toBe(cleanedName);
  });

  it("Emoji with Zero-Width Joiner (family emoji) saves in utf8mb4 without corruption", async () => {
    const id = crypto.randomUUID();
    const email = `emoji-${id}@test-hostile.dev`;
    const emailNorm = normalizeEmail(email);
    const hash = await bcrypt.hash("Password123!", 12);
    const familyEmojiName = `Team ${HOSTILE_STRINGS.emojiWithZwj}`;
    const cleaned = cleanDisplayName(familyEmojiName);
    const now = formatUtcDateTime(new Date());

    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'user', 'UTC', ?, ?)`,
      [id, email, emailNorm, hash, cleaned, now, now]
    );

    const [rows] = await appConn.query(
      "SELECT display_name FROM users WHERE id = ?",
      [id]
    );
    const readName = (rows as Array<{ display_name: string }>)[0].display_name;
    expect(readName).toBe(cleaned);
    expect(readName).toContain(HOSTILE_STRINGS.emojiWithZwj);
  });

  it("Multilingual international scripts (Turkish, Arabic, Hindi, Japanese) save and read back", async () => {
    const id = crypto.randomUUID();
    const email = `multi-${id}@test-hostile.dev`;
    const emailNorm = normalizeEmail(email);
    const hash = await bcrypt.hash("Password123!", 12);
    const multiName = `${HOSTILE_STRINGS.multilingual.hindi} - ${HOSTILE_STRINGS.multilingual.japanese}`;
    const cleaned = cleanDisplayName(multiName);
    const now = formatUtcDateTime(new Date());

    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'user', 'UTC', ?, ?)`,
      [id, email, emailNorm, hash, cleaned, now, now]
    );

    const [rows] = await appConn.query(
      "SELECT display_name FROM users WHERE id = ?",
      [id]
    );
    const readName = (rows as Array<{ display_name: string }>)[0].display_name;
    expect(readName).toBe(cleaned);
  });

  it("Admin search for '%' and '_' escapes wildcards correctly", async () => {
    const id1 = crypto.randomUUID();
    const id2 = crypto.randomUUID();
    const hash = await bcrypt.hash("Password123!", 12);
    const now = formatUtcDateTime(new Date());

    // User with literal percent sign
    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'user', 'UTC', ?, ?)`,
      [id1, `pct-${id1}@test-hostile.dev`, `pct-${id1}@test-hostile.dev`, hash, "Growth 100% Achieved", now, now]
    );

    // Normal user without percent sign
    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'user', 'UTC', ?, ?)`,
      [id2, `norm-${id2}@test-hostile.dev`, `norm-${id2}@test-hostile.dev`, hash, "Standard Regular User", now, now]
    );

    // Search for literal "%"
    const searchPattern = `%${escapeLikePattern("%")}%`;
    const [pctResults] = await appConn.query(
      "SELECT id, display_name FROM users WHERE display_name LIKE ? ESCAPE '\\\\'",
      [searchPattern]
    );

    const matches = pctResults as Array<{ id: string; display_name: string }>;
    expect(matches.some((u) => u.id === id1)).toBe(true);
    expect(matches.some((u) => u.id === id2)).toBe(false);
  });

  it("Normalizes fullwidth letters to prevent duplicate spoofing", async () => {
    const rawAscii = "AdminUser";
    const rawFullwidth = "ＡdminUser"; // Fullwidth 'A'

    const norm1 = normalizeUsername(rawAscii);
    const norm2 = normalizeUsername(rawFullwidth);

    // NFKC normalization must map fullwidth to ASCII lowercase
    expect(norm1).toBe("adminuser");
    expect(norm2).toBe("adminuser");
    expect(norm1).toBe(norm2);

    const id1 = crypto.randomUUID();
    const id2 = crypto.randomUUID();
    const hash = await bcrypt.hash("Password123!", 12);
    const now = formatUtcDateTime(new Date());

    // Insert first account
    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'Admin One', 'user', 'UTC', ?, ?)`,
      [id1, `admin1-${id1}@test-hostile.dev`, `admin1-${id1}@test-hostile.dev`, rawAscii, norm1, hash, now, now]
    );

    // Attempt insert of second spoofing account -> MUST FAIL with duplicate key error (1062)
    await expect(
      appConn.query(
        `INSERT INTO users (id, email, email_normalized, username, username_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Admin Two', 'user', 'UTC', ?, ?)`,
        [id2, `admin2-${id2}@test-hostile.dev`, `admin2-${id2}@test-hostile.dev`, rawFullwidth, norm2, hash, now, now]
      )
    ).rejects.toThrow(/duplicate entry/i);
  });

  it("Password boundaries: accepts exactly 72 bytes, rejects 76 bytes", () => {
    // 72-byte password: 18 four-byte emoji (72 bytes) with 1 letter and 1 digit
    // Let's create a 72-byte string: 17 * 4 = 68 bytes + 'A1' (2 bytes) + '!!' (2 bytes) = 72 bytes
    const p72 = "🚀".repeat(17) + "A1!!";
    expect(Buffer.byteLength(p72, "utf8")).toBe(72);
    expect(validatePassword(p72).valid).toBe(true);

    // 76-byte password: 18 four-byte emoji (72 bytes) + 'A1!!' (4 bytes) = 76 bytes
    const p76 = "🚀".repeat(18) + "A1!!";
    expect(Buffer.byteLength(p76, "utf8")).toBe(76);
    expect(validatePassword(p76).valid).toBe(false);
    expect(validatePassword(p76).error).toContain("72 bytes");
  });

  it("Password with leading and trailing spaces matches only with identical spaces", async () => {
    const rawPassword = "  secret with spaces 123  ";
    const hash = await bcrypt.hash(rawPassword, 12);

    expect(await bcrypt.compare(rawPassword, hash)).toBe(true);
    expect(await bcrypt.compare(rawPassword.trim(), hash)).toBe(false);
  });

  it("XSS display name stored as safe plain text", async () => {
    const id = crypto.randomUUID();
    const email = `xss-${id}@test-hostile.dev`;
    const hash = await bcrypt.hash("Password123!", 12);
    const cleaned = cleanDisplayName(HOSTILE_STRINGS.xssPayload);
    const now = formatUtcDateTime(new Date());

    await appConn.query(
      `INSERT INTO users (id, email, email_normalized, password_hash, display_name, role, timezone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'user', 'UTC', ?, ?)`,
      [id, email, email, hash, cleaned, now, now]
    );

    const [rows] = await appConn.query(
      "SELECT display_name FROM users WHERE id = ?",
      [id]
    );
    const readName = (rows as Array<{ display_name: string }>)[0].display_name;
    expect(readName).toBe(HOSTILE_STRINGS.xssPayload);
  });
});
