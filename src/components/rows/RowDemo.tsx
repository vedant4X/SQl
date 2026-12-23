"use client";

import { useEffect, useRef, useState } from "react";
import { arrange, queries, type Block, type Clause } from "./model";
import type { createRenderer } from "./render";

type Draw = Awaited<ReturnType<typeof createRenderer>>;

function useRows(blocks: Block[]) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const previous = useRef(blocks);
  const update = useRef<(rows: Block[]) => void>(() => {});

  useEffect(() => {
    const el = canvas.current!;
    const panel = el.parentElement!;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false,
      frame = 0,
      loading = false,
      draw: Draw;
    let scale = Math.min(devicePixelRatio, 1.5);
    const controller = new AbortController();
    const { signal } = controller;
    const fail = () => {
      draw = undefined;
      controller.abort();
    };
    const active = () => visible && !document.hidden && !motion.matches;
    function paint(rows: Block[]) {
      previous.current = rows;
      if (draw && active()) {
        try {
          draw(rows, scale);
        } catch {
          fail();
        }
      }
    }
    async function load() {
      if (loading || !navigator.gpu) return;
      loading = true;
      try {
        const adapter = await navigator.gpu.requestAdapter();
        if (!adapter || signal.aborted) return;
        const { createRenderer } = await import("./render");
        if (signal.aborted) return;
        draw = await createRenderer(el, adapter, signal, fail);
        paint(previous.current);
      } catch {
        fail();
      }
    }
    let target = previous.current;
    function position(rows: Block[]) {
      const groups = panel.querySelectorAll<SVGGElement>("[data-block]");
      groups.forEach((g, i) => {
        const row = rows[i];
        if (row)
          g.setAttribute(
            "transform",
            "translate(" + row.x + " " + row.y + ") scale(" + row.width / target[i].width + " 1)"
          );
      });
      paint(rows);
    }
    update.current = (rows) => {
      cancelAnimationFrame(frame);
      const from = previous.current;
      target = rows;
      if (!active()) {
        position(rows);
        return;
      }
      const starts = rows.map((r) => from.find((old) => old.id === r.id) ?? { ...r, x: r.x + 32 });
      const duration = parseFloat(getComputedStyle(el).getPropertyValue("--move"));
      const start = performance.now();
      let last = start,
        slow = 0;
      function tick(now: number) {
        if (!active()) {
          position(rows);
          return;
        }
        if (now - last > 25 && ++slow >= 4) scale = Math.min(1, scale);
        last = now;
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        const p = t * t * (3 - 2 * t);
        position(
          rows.map((row, i) => {
            const a = starts[i];
            return {
              ...row,
              x: a.x + (row.x - a.x) * p,
              y: a.y + (row.y - a.y) * p,
              width: a.width + (row.width - a.width) * p,
            };
          })
        );
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      tick(start);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (!active()) {
        el.removeAttribute("data-ready");
        position(target);
        return;
      }
      position(target);
      void load();
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(el);
    const size = new ResizeObserver(() => paint(previous.current));
    size.observe(el);
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", sync);
    return () => {
      observer.disconnect();
      size.disconnect();
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", sync);
      cancelAnimationFrame(frame);
      controller.abort();
    };
  }, []);
  useEffect(() => {
    update.current(blocks);
  }, [blocks]);
  return canvas;
}

const examples = {
  JOIN: arrange("JOIN"),
  WHERE: arrange("WHERE"),
  "ORDER BY": arrange("ORDER BY"),
  "GROUP BY": arrange("GROUP BY"),
};
const explanation = {
  JOIN: "Match each employee to a department.",
  WHERE: "Keep only employees in department 1.",
  "ORDER BY": "Sort by hire date, earliest first.",
  "GROUP BY": "Count employees in each department.",
};

export function RowDemo() {
  const [clause, setClause] = useState<Clause>("JOIN");
  const { blocks, result } = examples[clause];
  const canvas = useRows(blocks);
  const join = clause === "JOIN",
    group = clause === "GROUP BY";
  return (
    <section className="demo" aria-label="Interactive SQL example">
      <div className="clauses" role="group" aria-label="Choose a SQL clause">
        {(Object.keys(queries) as Clause[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={key === clause}
            onClick={() => setClause(key)}
          >
            {key}
          </button>
        ))}
      </div>
      <div className="diagram" aria-hidden="true">
        <canvas ref={canvas} />
        <svg viewBox="0 0 600 360">
          <g transform="matrix(1 -.14 0 1 0 0)">
            <g className="headers">
              <text x={blocks[0].x} y="83">
                employees
              </text>
              <text x="390" y="83">
                {join ? "departments" : group ? "COUNT(*)" : "hire_date"}
              </text>
            </g>
            {(join || group) &&
              blocks
                .filter((b) => !b.id.startsWith("dept"))
                .map((row) => {
                  const end = blocks.find((b) => b.id === "dept" + row.dept)!;
                  const adjacent =
                    group && blocks.find((b) => b.dept === row.dept && b.x > row.x && b.x < end.x);
                  const x = row.x + row.width,
                    y = row.y + 23;
                  return (
                    <path
                      className="wire"
                      key={clause + row.id}
                      pathLength="1"
                      d={
                        adjacent
                          ? ["M", x, y, "H", adjacent.x - 10].join(" ")
                          : [
                              "M",
                              x,
                              y,
                              "C",
                              x + 52,
                              y,
                              332,
                              end.y + 23,
                              end.x - 10,
                              end.y + 23,
                            ].join(" ")
                      }
                    />
                  );
                })}
            {blocks.map(({ id, x, y, width, dept, label, detail }) => {
              const isDept = id.startsWith("dept");
              return (
                <g
                  data-block={id}
                  key={id}
                  transform={"translate(" + x + " " + y + ")"}
                  style={{ fill: "rgb(var(--row-" + dept + "))" }}
                >
                  <g className="solid">
                    <path d={"M0 0l-10 10v46l10 -10Z"} style={{ filter: "brightness(.8)" }} />
                    <path
                      d={"M0 46h" + width + "l-10 10h-" + width + "Z"}
                      style={{ filter: "brightness(.62)" }}
                    />
                    <rect width={width} height="46" />
                  </g>
                  <g className="ink">
                    {!group && (
                      <>
                        <text textAnchor="middle" x={isDept ? 20 : 35} y="30" className="key">
                          {isDept ? dept : id}
                        </text>
                        <path d={isDept ? "M40 0v46" : "M70 0v46"} />
                      </>
                    )}
                    <text x={group ? 18 : isDept ? 51 : 88} y="31">
                      {label}
                    </text>
                    {detail && (
                      <>
                        <path d={"M" + (width - (join || group ? 55 : 186)) + " 0v46"} />
                        <text x={width - 20} y="31" textAnchor="end">
                          {detail}
                        </text>
                      </>
                    )}
                  </g>
                </g>
              );
            })}
          </g>
        </svg>
      </div>
      <div className="query">
        <pre>
          <code>
            {queries[clause]
              .split(/(SELECT|FROM|JOIN|USING|WHERE|ORDER BY|GROUP BY|COUNT)/)
              .map((s, i) => (i % 2 ? <b key={i}>{s}</b> : s))}
          </code>
        </pre>
        <div role="status">
          {explanation[clause]} <strong>{result.length} rows</strong>
          <span className="sr-only">{result.map((pair) => pair.join(", ")).join(". ")}</span>
        </div>
      </div>
    </section>
  );
}
