"use client";

import { openDisc, pendingReturn, returnDisc } from "./open-disc";
import { DiscPrint } from "./DiscPrint";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Disc3, Layers } from "lucide-react";
import { useLayoutEffect, useEffect, useRef, useState, type CSSProperties } from "react";
import type { TopicMeta } from "@/server/curriculum/catalog";

export function Collection({ topics }: { topics: TopicMeta[] }) {
  const [arrival, setArrival] = useState<ReturnType<typeof pendingReturn>>();
  const [position, setPosition] = useState(0);
  const [inspect, setInspect] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const trip = pendingReturn();
    if (!trip) return;
    const selected = topics.findIndex((t) => t.slug === trip.slug);
    if (selected < 0) return;
    setPosition(selected - trip.slot);
    setInspect(trip.inspect);
    setArrival(trip);
  }, [topics]);
  useLayoutEffect(() => {
    if (arrival && stageRef.current) {
      returnDisc(stageRef.current, arrival);
      setArrival(undefined);
    }
  }, [arrival]);
  const drag = useRef<{ pointerId: number; x: number } | null>(null);
  const moved = useRef(false);
  const count = topics.length;
  const wrap = (n: number) => ((n % count) + count) % count;
  const active = topics[wrap(position)];
  useEffect(() => {
    if (!inspect) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) setInspect(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [inspect]);
  if (!active) return null;
  const step = (by: number) => setPosition((prev) => prev + by);
  return (
    <section
      className="collection"
      aria-label="SQL practice collection"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          step(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="collection-tools">
        <a href="#demo">Interactive SQL demo ↓</a>
        <span className="hidden sm:block">
          {inspect ? "Move to tilt · Esc to close" : "Drag to browse · Click a CD for problems"}
        </span>
        <button aria-pressed={inspect} onClick={() => setInspect(!inspect)}>
          {inspect ? <Layers size={16} /> : <Disc3 size={16} />}
          {inspect ? "Show collection" : "Inspect cover"}
        </button>
      </div>
      <div
        className="stage"
        ref={stageRef}
        data-inspect={inspect}
        data-restoring={arrival ? "" : undefined}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0 || drag.current) return;
          drag.current = { pointerId: e.pointerId, x: e.clientX };
          moved.current = false;
          const link = (e.target as Element).closest("a");
          (link ?? e.currentTarget).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.isPrimary || (drag.current && drag.current.pointerId !== e.pointerId)) return;
          const node = e.currentTarget;
          if (drag.current) {
            const dx = e.clientX - drag.current.x;
            if (!moved.current && Math.abs(dx) <= 6) return;
            if (!moved.current) node.dataset.dragging = "true";
            moved.current = true;
            node.style.translate = Math.max(-200, Math.min(200, dx)) + "px";
            return;
          }
          if (e.pointerType === "mouse") {
            const rect = node.getBoundingClientRect();
            node.style.setProperty(
              "--yaw",
              ((e.clientX - rect.left) / rect.width - 0.5) * 20 + "deg"
            );
            node.style.setProperty(
              "--pitch",
              (0.5 - (e.clientY - rect.top) / rect.height) * 14 + "deg"
            );
            node.style.setProperty(
              "--shine",
              ((e.clientX - rect.left) / rect.width - 0.5) * 80 + "%"
            );
          }
        }}
        onPointerUp={(e) => {
          if (drag.current?.pointerId !== e.pointerId) return;
          const dx = e.clientX - drag.current.x;
          drag.current = null;
          delete e.currentTarget.dataset.dragging;
          e.currentTarget.style.removeProperty("translate");
          if (Math.abs(dx) > 32) step(dx < 0 ? 1 : -1);
        }}
        onLostPointerCapture={(e) => {
          if (drag.current?.pointerId !== e.pointerId) return;
          drag.current = null;
          delete e.currentTarget.dataset.dragging;
          e.currentTarget.style.removeProperty("translate");
        }}
        onPointerLeave={(e) => {
          if (drag.current) return;
          for (const key of ["--pitch", "--yaw", "--shine"])
            e.currentTarget.style.removeProperty(key);
        }}
        aria-hidden="true"
      >
        {Array.from({ length: 11 }, (_, i) => {
          // Keep each pressing mounted while it moves between slots.
          const slot = i - 5;
          const topic = topics[wrap(position + slot)];
          const distance = Math.abs(slot);
          const angle = slot === 0 ? -11 : slot < 0 ? -49 : -46;
          const x = slot * 0.52 + Math.sign(slot) * 0.29;
          const style = {
            "--x": x,
            "--y": (Math.sin(slot * 0.76) * 0.181).toFixed(4),
            "--depth": distance,
            "--angle": angle + "deg",
            "--lean": (slot === 0 ? 5 : 10 * Math.cos(slot * 0.8)).toFixed(3) + "deg",
            "--roll": -5 + slot * 3 + "deg",
            "--cover": "url(/pressings/" + topic.order + ".webp)",
            zIndex: 10 - distance,
          } as CSSProperties;
          return (
            <Link
              href={"/curriculum/" + topic.slug}
              draggable={false}
              prefetch={false}
              tabIndex={-1}
              onClick={(event) => {
                if (event.detail && moved.current) event.preventDefault();
                else openDisc(event);
              }}
              key={position + slot}
              data-slot={slot}
              style={style}
              className="jewel"
            >
              <div className="tray">
                <div className="well">
                  <div className="hub" />
                </div>
                <div className="record">
                  <DiscPrint topic={topic} />
                </div>
              </div>
              <div className="spine">
                Quro • {String(topic.order).padStart(2, "0")} / {topic.title}
              </div>
              <div className="rim" />
              <div className="lid" />
            </Link>
          );
        })}
      </div>
      <div className="track">
        <button aria-label="Previous topic" onClick={() => step(-1)}>
          <ArrowLeft />
        </button>
        <div className="scale">
          {topics.map((topic, i) => (
            <button
              key={topic.order}
              aria-label={"Go to " + topic.title}
              aria-current={active === topic ? "step" : undefined}
              onClick={() => {
                const delta = wrap(i - position);
                step(delta > count / 2 ? delta - count : delta);
              }}
            >
              {String(topic.order).padStart(2, "0")}
            </button>
          ))}
        </div>
        <button aria-label="Next topic" onClick={() => step(1)}>
          <ArrowRight />
        </button>
      </div>
      <div className="caption" aria-live="polite">
        <div>
          <p>
            Topic &nbsp; / &nbsp; {String(active.order).padStart(2, "0")} of {count} &nbsp; · &nbsp;{" "}
            {active.questionCount} problems
          </p>
          <h2>{active.title}</h2>
        </div>
        <p>{active.description}</p>
        <Link onClick={openDisc} href={"/curriculum/" + active.slug}>
          View problems <ArrowUpRight size={19} />
        </Link>
      </div>
    </section>
  );
}
