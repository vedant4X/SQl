import type { TopicMeta } from "@/server/curriculum/catalog";
// Split on word boundaries so the shorter line follows the narrower top of the disc.
export function DiscPrint({ topic }: { topic: TopicMeta }) {
  const title = topic.title;
  const target = title.length * 0.43;
  const split = Array.from(title.matchAll(/ /g), (match) => match.index).reduce(
    (best, index) => (Math.abs(index - target) < Math.abs(best - target) ? index : best),
    title.length
  );
  const top = title.slice(0, split);
  const bottom = title.slice(split + 1);
  const titleLine = (text: string, baseline: number, maxWidth: number) => (
    <text
      x="500"
      y={baseline}
      textLength={Math.min(maxWidth, text.length * 88)}
      lengthAdjust="spacingAndGlyphs"
    >
      {text}
    </text>
  );
  return (
    <div className="disc-label" data-print={topic.order}>
      <svg viewBox="0 0 1000 1000" className="disc-field">
        <path fill="currentColor" d="M0 0H1000V570Q750 365 500 488T0 550Z" />
        <circle cx="500" cy="500" r="134" fill="currentColor" />
        <circle cx="500" cy="500" r="482" fill="none" stroke="var(--ink)" strokeWidth="4" />
        <text x="500" y="96" fill="var(--ink)" fontSize="34" letterSpacing="7" textAnchor="middle">
          QURO / {String(topic.order).padStart(2, "0")}
        </text>
      </svg>
      <strong>
        <svg
          viewBox="0 0 1000 1000"
          fill="var(--ink)"
          textAnchor="middle"
          fontSize="139"
          letterSpacing="-4"
          wordSpacing="12"
        >
          {titleLine(top, bottom ? 241 : 310, bottom ? 570 : 715)}{" "}
          {bottom && titleLine(bottom, 361, 785)}
        </svg>
      </strong>
    </div>
  );
}
