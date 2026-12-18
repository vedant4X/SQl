import Link from "next/link";
import { BRAND_NAME, BRAND_PREFIX } from "@/config/brand";

interface BrandLogoProps {
  href?: string;
  size?: "md" | "lg";
}

/**
 * Shared Quro wordmark with small "vedant's" prefix before the logo.
 * Keeps the Home link text strictly "Quro" when href is provided.
 */
export function BrandLogo({ href, size = "lg" }: BrandLogoProps) {
  const wordmarkSize = size === "md" ? "text-lg" : "text-xl";

  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <span className="text-[11px] font-medium tracking-normal text-text-muted leading-none">
        {BRAND_PREFIX}
      </span>
      {href ? (
        <Link
          href={href}
          className={`${wordmarkSize} font-bold tracking-tight text-text hover:text-accent-ink transition-colors focus-ring`}
        >
          {BRAND_NAME}
        </Link>
      ) : (
        <span className={`${wordmarkSize} font-bold tracking-tight text-text`}>
          {BRAND_NAME}
        </span>
      )}
    </span>
  );
}
