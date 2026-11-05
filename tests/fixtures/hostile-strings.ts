// Fixture containing hostile, boundary, and injection strings specified in Section 6A

export const HOSTILE_STRINGS = {
  sqlInjectionQuote: "' OR '1'='1",
  sqlInjectionDrop: '"; DROP TABLE users; --',
  singleBackslash: "\\",
  doubleBackslash: "\\\\",
  trailingBackslash: "test_trailing_slash\\",
  percentWildcard: "%",
  underscoreWildcard: "_",
  combinedWildcards: "%test_pattern_%",
  emojiWithZwj: "👨‍👩‍👧‍👦", // Family emoji with zero-width joiners
  multilingual: {
    turkish: "İstanbul / straße / ß",
    arabic: "مرحبا بالعالم",
    hindi: "नमस्ते दुनिया",
    japanese: "こんにちは世界",
  },
  rtlOverride: "admin\u202Etxt.exe", // Right-to-left override U+202E
  zeroWidthSpace: "user\u200Bname", // Zero-width space U+200B
  nulCharacter: "user\u0000name", // NUL character U+0000
  longString300: "a".repeat(300),
  passwords: {
    // 4-byte emoji 🚀 is 4 bytes in UTF-8
    // 18 * 4 = exactly 72 bytes (maximum allowed, MUST be accepted)
    valid72Bytes: "🚀".repeat(18) + "A1", // Note: with letter and number or 18 emoji = 72 bytes
    pureEmoji72Bytes: "🚀".repeat(18), // 72 bytes
    // 19 * 4 = 76 bytes (exceeds 72 bytes, MUST be rejected)
    invalid76Bytes: "🚀".repeat(19), // 76 bytes
    spacesInsideAndEdges: "  password with spaces 123!  ",
    sqlInjectionPassword: "' OR '1'='1",
  },
  xssPayload: '<img src=x onerror=alert(1)>',
  fullwidthLetters: "Ａdmin", // Fullwidth 'A' (U+FF21) -> normalizes to ASCII 'admin'
};
