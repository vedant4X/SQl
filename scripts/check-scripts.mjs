import fs from "node:fs";
import path from "node:path";

const packageJsonPath = path.resolve(process.cwd(), "package.json");
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));

const scripts = packageJson.scripts || {};
const errors = [];

for (const [name, command] of Object.entries(scripts)) {
  // Extract file references following node, ts-node, etc.
  const nodeMatches = command.match(/\b(?:node|ts-node)\s+([^\s&|]+)/g);
  if (nodeMatches) {
    for (const match of nodeMatches) {
      const parts = match.split(/\s+/);
      const filePath = parts[1];
      if (filePath && !filePath.startsWith("-")) {
        const fullPath = path.resolve(process.cwd(), filePath);
        if (!fs.existsSync(fullPath)) {
          errors.push(`Script "${name}" references missing file: ${filePath}`);
        }
      }
    }
  }
}

if (errors.length > 0) {
  console.error("Script existence check failed:");
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
} else {
  console.log("Script existence check passed: all referenced script files exist.");
}
