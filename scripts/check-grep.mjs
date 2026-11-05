import fs from "node:fs";
import path from "node:path";

const projectRoot = process.cwd();
const targetDirs = ["src", "migrations", "scripts"];

const ALLOWED_HEX_COLORS = new Set([
  "#1c1020",
  "#f2f4f1",
  "#ffc928",
]);

const POSTGRES_LEFTOVERS = [
  /\bRETURNING\b/i,
  /\bON\s+CONFLICT\b/i,
  /\$1\b/,
  /\bTIMESTAMPTZ\b/i,
  /\bSERIAL\b/i,
  /\bILIKE\b/i,
];

const CDN_OR_GOOGLE_FONTS = [
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
  /cdnjs\.cloudflare\.com/i,
  /cdn\.jsdelivr\.net/i,
  /unpkg\.com/i,
];

function getAllFiles(dirPath, arrayOfFiles = []) {
  if (!fs.existsSync(dirPath)) return arrayOfFiles;
  const files = fs.readdirSync(dirPath);

  for (const file of files) {
    const fullPath = path.join(dirPath, file);
    if (fs.statSync(fullPath).isDirectory()) {
      getAllFiles(fullPath, arrayOfFiles);
    } else {
      arrayOfFiles.push(fullPath);
    }
  }

  return arrayOfFiles;
}

function checkDockerCompose() {
  const dcPath = path.join(projectRoot, "docker-compose.yml");
  if (!fs.existsSync(dcPath)) return [];
  const content = fs.readFileSync(dcPath, "utf8");
  const errors = [];

  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.includes("MYSQL_ROOT_PASSWORD") || line.includes("PASSWORD")) {
      // Must use environment variable syntax ${...}
      if (!line.includes("${")) {
        errors.push(`docker-compose.yml:${i + 1} - Plaintext password detected: ${line.trim()}`);
      }
    }
  }
  return errors;
}

function checkFiles() {
  const errors = [];
  const allFiles = targetDirs.flatMap((dir) => getAllFiles(path.join(projectRoot, dir)));

  for (const filePath of allFiles) {
    // Skip checking check-grep.mjs itself for rules definitions
    const relativePath = path.relative(projectRoot, filePath).replace(/\\/g, "/");
    if (relativePath === "scripts/check-grep.mjs") continue;

    const content = fs.readFileSync(filePath, "utf8");
    const lines = content.split("\n");

    // 1. PostgreSQL leftovers
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const pattern of POSTGRES_LEFTOVERS) {
        if (pattern.test(line)) {
          errors.push(`${relativePath}:${i + 1} - Found PostgreSQL leftover matching ${pattern}: "${line.trim()}"`);
        }
      }

      // 2. Fallback secrets or "dev_only"
      if (line.includes("dev_only")) {
        errors.push(`${relativePath}:${i + 1} - Found prohibited string 'dev_only': "${line.trim()}"`);
      }
      if (/SESSION_SECRET\s*\|\|\s*["']/i.test(line) || /OTP_HMAC_SECRET\s*\|\|\s*["']/i.test(line)) {
        errors.push(`${relativePath}:${i + 1} - Prohibited fallback secret detected: "${line.trim()}"`);
      }

      // 3. Google Fonts or CDN
      for (const pattern of CDN_OR_GOOGLE_FONTS) {
        if (pattern.test(line)) {
          errors.push(`${relativePath}:${i + 1} - Prohibited external font/CDN reference matching ${pattern}: "${line.trim()}"`);
        }
      }

      // 4. Hex colors outside brand hues
      const hexMatches = line.match(/#[0-9a-fA-F]{3,8}\b/g);
      if (hexMatches) {
        for (const hex of hexMatches) {
          const normalized = hex.toLowerCase();
          if (!ALLOWED_HEX_COLORS.has(normalized)) {
            errors.push(`${relativePath}:${i + 1} - Disallowed hex color '${hex}'. Only #1C1020, #F2F4F1, #FFC928 are permitted.`);
          }
        }
      }
    }

    // 5. Template literal with SQL keyword and ${ interpolation
    // Match `...` template literals
    const templateLiteralRegex = /`([^`]*\$\{[^`]*)[`]/gs;
    let match;
    while ((match = templateLiteralRegex.exec(content)) !== null) {
      const body = match[1];
      const sqlKeywords = ["SELECT", "INSERT", "UPDATE", "DELETE", "WHERE"];
      const hasSqlKeyword = sqlKeywords.some((kw) => new RegExp(`\\b${kw}\\b`, "i").test(body));
      if (hasSqlKeyword && body.includes("${")) {
        errors.push(`${relativePath} - Unsafe SQL template literal interpolation detected: "${body.slice(0, 80).replace(/\n/g, " ")}..."`);
      }
    }
  }

  // Check docker-compose.yml
  errors.push(...checkDockerCompose());

  return errors;
}

const violations = checkFiles();
if (violations.length > 0) {
  console.error("Grep check failed with violations:");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
} else {
  console.log("Grep check passed: 0 violations.");
}
