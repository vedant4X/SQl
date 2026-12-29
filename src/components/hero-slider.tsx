"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { SHOW_PLAYGROUND } from "@/config/features";

const slides = [
  [
    "Practice SQL",
    "Until It",
    "Clicks",
    "Write a query, run it on MySQL 8.4 and see which rows come back. Submit it to check your logic against hidden data.",
  ],
  [
    "Test beyond",
    "the sample",
    "rows",
    "A query can work on one table and miss a tie or a NULL in another. Try your answer against two hidden datasets.",
  ],
  [
    "One language,",
    "fifteen",
    "datasets",
    "Follow an order from cart to payment, trace a flight booking or match employees to departments.",
  ],
];

export function HeroSlider() {
  const [current, setCurrent] = useState(0);
  const [first, second, last, description] = slides[current];
  return (
    <div className="intro">
      <h1>
        {first} <br />
        {second} <span className="text-accent">{last}</span>.
      </h1>
      <p>{description}</p>
      <div className="flex items-center flex-wrap gap-5">
        <Link className="primary" href="/curriculum">
          Start practicing <ArrowRight size={19} />
        </Link>
        {SHOW_PLAYGROUND ? (
          <Link href="/playground" className="text-sm font-semibold hover:underline">
            Open playground
          </Link>
        ) : (
          <Link href="/interview" className="text-sm font-semibold hover:underline">
            Practice for interviews
          </Link>
        )}
      </div>
      <div className="pager">
        <button aria-label="Previous slide" onClick={() => setCurrent((current + 2) % 3)}>
          <ChevronLeft size={18} />
        </button>
        <span aria-live="polite">0{current + 1} — 03</span>
        <button aria-label="Next slide" onClick={() => setCurrent((current + 1) % 3)}>
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}
