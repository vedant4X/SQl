import type { HTMLAttributes } from "react";

interface GlassSurfaceProps extends HTMLAttributes<HTMLElement> {
  as?: "div" | "section" | "article" | "header" | "nav";
  variant?: "default" | "accent";
  interactive?: boolean;
  backdropBlur?: boolean;
}

// Existing callers keep the same surface contract across the application.
export function GlassSurface({
  as: Component = "div",
  variant,
  interactive,
  backdropBlur,
  className = "",
  ...props
}: GlassSurfaceProps) {
  const classes = [
    "glass-surface",
    "rounded-glass",
    backdropBlur && "glass-blur-layer",
    variant === "accent" && "glass-surface--accent",
    interactive && "glass-surface--interactive",
    className,
  ];
  return <Component className={classes.filter(Boolean).join(" ")} {...props} />;
}
