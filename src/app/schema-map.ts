import fs from "node:fs";
import path from "node:path";

// Only the public DDL is read. Match the table/column forms used in the
// bundled schemas and pass only identifiers to the interactive catalog.
export function schemaMap(dataset: string) {
  const file = path.join(process.cwd(), "datasets", dataset, "schema.sql");
  if (!fs.existsSync(file)) return [];
  const ddl = fs.readFileSync(file, "utf8");
  return Array.from(
    ddl.matchAll(/CREATE TABLE (\w+)\s*\(([\s\S]*?)\) ENGINE/gi),
    ([, name, body]) => ({
      name,
      columns: Array.from(
        body.matchAll(/^\s*(\w+)\s+(?:INT|VARCHAR|DATE|DECIMAL)\b/gim),
        (m) => m[1]
      ),
      links: Array.from(
        body.matchAll(/FOREIGN KEY \((\w+)\) REFERENCES (\w+)\((\w+)\)/gi),
        ([, key, table, column]) => ({ key, table, column })
      ),
    })
  );
}
