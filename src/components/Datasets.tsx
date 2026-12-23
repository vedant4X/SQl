"use client";
import { useState } from "react";
import type { DatasetMeta } from "@/server/datasets/catalog";
import type { schemaMap } from "@/app/schema-map";

type Dataset = DatasetMeta & { tables: ReturnType<typeof schemaMap> };

export function Datasets({ datasets }: { datasets: Dataset[] }) {
  const [selected, setSelected] = useState("employeedb");
  const current = datasets.find((d) => d.name === selected) ?? datasets[0];
  if (!current) return <p>No schemas available.</p>;
  return (
    <div className="catalog">
      <div className="index" role="group" aria-label="Browse dataset schemas">
        {datasets.map((d) => (
          <button
            className="rounded-card"
            key={d.name}
            aria-pressed={d === current}
            aria-controls="schema"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setSelected(d.name);
            }}
            onFocus={() => setSelected(d.name)}
            onClick={() => setSelected(d.name)}
          >
            {d.displayName}
            <span>{d.tableCount}</span>
          </button>
        ))}
      </div>
      <div id="schema" aria-live="polite">
        <h3>{current.displayName}</h3>
        <p>{current.description}</p>
        {current.tables.length === 0 && <p>Schema unavailable.</p>}
        {current.tables.map((t) => (
          <div key={t.name}>
            <code>
              <b>{t.name}</b> ({t.columns.join(", ")})
            </code>
            {t.links.map((l) => (
              <code key={l.key} className="relation">
                {l.key} → {l.table}.{l.column}
              </code>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
