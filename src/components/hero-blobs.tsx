"use client";

import { useEffect, useRef, useState } from "react";

export function HeroBlobs() {
  const containerRef = useRef<HTMLDivElement>(null);
  const parallaxRef = useRef<HTMLDivElement>(null);
  const [isReducedMotion, setIsReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setIsReducedMotion(mq.matches);

    const onChange = (e: MediaQueryListEvent) => setIsReducedMotion(e.matches);
    mq.addEventListener("change", onChange);

    if (mq.matches) {
      return () => mq.removeEventListener("change", onChange);
    }

    let isVisible = true;
    let ticking = false;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0 }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    const onScroll = () => {
      if (!isVisible || ticking || !parallaxRef.current) return;
      ticking = true;
      requestAnimationFrame(() => {
        if (parallaxRef.current) {
          const scrolled = window.scrollY;
          // Throttled 0.15x scroll parallax
          parallaxRef.current.style.transform = `translate3d(0, ${scrolled * 0.15}px, 0)`;
        }
        ticking = false;
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      mq.removeEventListener("change", onChange);
    };
  }, []);

  const d1 = "M430,320Q370,440,250,420Q130,400,140,270Q150,140,280,120Q410,100,430,320Z";
  const d2 = "M400,350Q330,460,210,430Q90,400,120,280Q150,160,290,130Q430,100,400,350Z";
  const d3 = "M440,300Q390,420,270,430Q150,440,130,310Q110,180,240,140Q370,100,440,300Z";

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 overflow-hidden pointer-events-none select-none z-0"
    >
      {/* Emerald aura beam from top-right */}
      <div
        className="absolute -top-32 -right-32 w-[700px] h-[700px] opacity-15"
        style={{
          background:
            "radial-gradient(circle at 100% 0%, rgb(var(--green-rgb)) 0%, transparent 70%)",
        }}
      />

      {/* Parallax layer */}
      <div ref={parallaxRef} className="absolute inset-0 w-full h-full">
        {/* Blob 1: Doom Green accent */}
        <div className="blob-1 absolute -top-16 -left-16 w-[560px] h-[560px] opacity-25">
          <svg
            viewBox="0 0 600 600"
            className="w-full h-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id="doomGreenBlobGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgb(var(--green-rgb))" stopOpacity="1" />
                <stop offset="70%" stopColor="rgb(var(--green-rgb))" stopOpacity="0.4" />
                <stop offset="100%" stopColor="rgb(var(--green-rgb))" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path d={d1} fill="url(#doomGreenBlobGrad)">
              {!isReducedMotion && (
                <animate
                  attributeName="d"
                  dur="22s"
                  repeatCount="indefinite"
                  values={`${d1};${d2};${d3};${d1}`}
                />
              )}
            </path>
          </svg>
        </div>

        {/* Blob 2: Forged Gold accent */}
        <div className="blob-2 absolute top-1/4 right-0 w-[680px] h-[680px] opacity-[0.10]">
          <svg
            viewBox="0 0 600 600"
            className="w-full h-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id="goldBlobGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgb(var(--gold-rgb))" stopOpacity="0.9" />
                <stop offset="60%" stopColor="rgb(var(--gold-rgb))" stopOpacity="0.35" />
                <stop offset="100%" stopColor="rgb(var(--gold-rgb))" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M480,310Q420,420,310,430Q200,440,150,330Q100,220,200,150Q300,80,420,170Q540,260,480,310Z"
              fill="url(#goldBlobGrad)"
            />
          </svg>
        </div>

        {/* Blob 3: Graphite-Green depth accent */}
        <div className="blob-3 absolute -bottom-20 left-1/3 w-[480px] h-[480px] opacity-40">
          <svg
            viewBox="0 0 600 600"
            className="w-full h-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <radialGradient id="graphiteGreenBlobGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgb(var(--green-deep-rgb))" stopOpacity="0.35" />
                <stop offset="100%" stopColor="rgb(var(--bg-rgb))" stopOpacity="0" />
              </radialGradient>
            </defs>
            <path
              d="M410,330Q380,460,260,430Q140,400,120,280Q100,160,220,120Q340,80,390,190Q440,300,410,330Z"
              fill="url(#graphiteGreenBlobGrad)"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
