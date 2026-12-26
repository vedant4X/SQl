"use client";

import { openDisc, pendingReturn, returnDisc } from "./open-disc";
import { useCollectionIntro } from "./use-collection-intro";
import { DiscPrint } from "./DiscPrint";
import Link from "next/link";
import { preload } from "react-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, Disc3, Layers } from "lucide-react";
import { useLayoutEffect, useEffect, useRef, useState, type CSSProperties } from "react";
import type { TopicMeta } from "@/server/curriculum/catalog";

export function Collection({ topics }: { topics: TopicMeta[] }) {
  const [arrival, setArrival] = useState<ReturnType<typeof pendingReturn>>();
  const [position, setPosition] = useState(0);
  const [inspect, setInspect] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const tiltFrame = useRef(0);
  const tiltPoint = useRef({ x: 0, y: 0 });
  const tilted = useRef<HTMLElement | null>(null);
  function clearTilt() {
    cancelAnimationFrame(tiltFrame.current);
    tiltFrame.current = 0;
    if (!tilted.current) return;
    for (const name of ["--yaw", "--pitch", "--shine"]) tilted.current.style.removeProperty(name);
    delete tilted.current.dataset.tilting;
    tilted.current = null;
  }
  const { isSpreadRef, scrollToSpread } = useCollectionIntro(stageRef, {
    onSpreadChange: (spread) => {
      if (!spread) {
        clearTilt();
        setInspect(false);
        return;
      }
      const action = pendingActionRef.current;
      pendingActionRef.current = null;
      action?.();
    },
  });
  useLayoutEffect(() => clearTilt, [position, inspect]);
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
  const runAfterSpread = (action: () => void) => {
    if (isSpreadRef.current) {
      action();
      return;
    }
    pendingActionRef.current = action;
    scrollToSpread("smooth");
  };
  const step = (by: number) => {
    runAfterSpread(() => setPosition((prev) => prev + by));
  };
  return (
    <div className="collection-scroll">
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
          <a href="#demo">
            Interactive SQL demo ↓
          </a>
          <span className="hidden sm:block">
            {inspect ? "Move to tilt · Esc to close" : "Drag to browse · Click a CD for problems"}
          </span>
          <button
            aria-pressed={inspect}
            onClick={() => {
              if (isSpreadRef.current) {
                setInspect((prev) => !prev);
              } else {
                runAfterSpread(() => setInspect(true));
              }
            }}
          >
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
            if (!isSpreadRef.current || !e.isPrimary || e.button !== 0 || drag.current) return;
            clearTilt();
            drag.current = { pointerId: e.pointerId, x: e.clientX };
            moved.current = false;
            const link = (e.target as Element).closest("a");
            (link ?? e.currentTarget).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (
              !isSpreadRef.current ||
              !e.isPrimary ||
              (drag.current && drag.current.pointerId !== e.pointerId)
            )
              return;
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
              tiltPoint.current = { x: e.clientX, y: e.clientY };
              if (tiltFrame.current) return;
              tiltFrame.current = requestAnimationFrame(() => {
                tiltFrame.current = 0;
                const jewel = node.querySelector<HTMLElement>('.jewel[data-slot="0"]');
                if (!jewel) return;
                const rect = node.getBoundingClientRect();
                const x = (tiltPoint.current.x - rect.left) / rect.width - 0.5;
                const y = (tiltPoint.current.y - rect.top) / rect.height - 0.5;
                tilted.current = jewel;
                jewel.dataset.tilting = "";
                jewel.style.setProperty("--yaw", x * 20 + "deg");
                jewel.style.setProperty("--pitch", -y * 14 + "deg");
                jewel.style.setProperty("--shine", x * 80 + "%");
              });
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
          onPointerLeave={() => {
            if (!drag.current) clearTilt();
          }}
          aria-hidden="true"
        >
          {Array.from({ length: 11 }, (_, i) => {
            // Keep each pressing mounted while it moves between slots.
            const slot = i - 5;
            const topic = topics[wrap(position + slot)];
            const cover = `/pressings/${topic.order}.webp`;
            preload(cover, { as: "image", fetchPriority: slot === 0 ? "high" : "low" });
            const distance = Math.abs(slot);
            const angle = slot === 0 ? -11 : slot < 0 ? -49 : -46;
            const x = slot * 0.52 + Math.sign(slot) * 0.29;
            const style = {
              "--slot": slot,
              "--x": x,
              "--y": (Math.sin(slot * 0.76) * 0.181).toFixed(4),
              "--depth": distance,
              "--angle": angle + "deg",
              "--lean": (slot === 0 ? 5 : 10 * Math.cos(slot * 0.8)).toFixed(3) + "deg",
              "--roll": -5 + slot * 3 + "deg",
              "--cover": `url(${cover})`,
              zIndex: 10 - distance,
            } as CSSProperties;
            return (
              <Link
                href={"/curriculum/" + topic.slug}
                draggable={false}
                prefetch={slot === 0}
                tabIndex={-1}
                onClick={(event) => {
                  if (event.detail && moved.current) event.preventDefault();
                  else openDisc(event);
                }}
                key={position + slot}
                data-disc-link
                data-cover={cover}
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
                  runAfterSpread(() =>
                    setPosition((prev) => {
                      const delta = wrap(i - prev);
                      return prev + (delta > count / 2 ? delta - count : delta);
                    })
                  );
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
              Topic &nbsp; / &nbsp; {String(active.order).padStart(2, "0")} of {count} &nbsp; ·
              &nbsp; {active.questionCount} problems
            </p>
            <h2>{active.title}</h2>
          </div>
          <p>{active.description}</p>
          <Link
            data-disc-link
            onClick={(event) => openDisc(event)}
            href={"/curriculum/" + active.slug}
          >
            View problems <ArrowUpRight size={19} />
          </Link>
        </div>
      </section>
    </div>
  );
}
