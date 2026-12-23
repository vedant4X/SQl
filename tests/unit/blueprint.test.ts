import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { schemaMap } from "@/app/schema-map";
import { getDatasetsCatalog } from "@/server/datasets/catalog";
import { blueprint, contrastRatio, type RGB } from "@/config/tokens";

describe("Blueprint schema explorer", () => {
  for (const dataset of getDatasetsCatalog()) {
    it("maps every table and foreign key in " + dataset.name, () => {
      const ddl = readFileSync("datasets/" + dataset.name + "/schema.sql", "utf8");
      const tables = schemaMap(dataset.name);
      expect(tables).toHaveLength(dataset.tableCount);
      expect(tables.flatMap((t) => t.links)).toHaveLength(
        (ddl.match(/FOREIGN KEY/gi) ?? []).length
      );
      for (const table of tables) {
        expect(table.columns.length).toBeGreaterThan(0);
        for (const link of table.links) {
          expect(table.columns).toContain(link.key);
          expect(tables.find((t) => t.name === link.table)?.columns).toContain(link.column);
        }
      }
    });
  }
  it("keeps every department readable in both rendering paths", () => {
    const rgb = (token: string) => {
      const [r, g, b] = token.split(" ").map(Number);
      return [r, g, b] as RGB;
    };
    for (const key of ["--row-1", "--row-2", "--row-3"] as const) {
      expect(
        contrastRatio(rgb(blueprint["--row-ink"]), rgb(blueprint[key]))
      ).toBeGreaterThanOrEqual(4.5);
    }
  });
});
