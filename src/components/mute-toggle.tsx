"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";

export function MuteToggle() {
  const [isMuted, setIsMuted] = useState<boolean>(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem("quro_mute");
      if (stored !== null) {
        setIsMuted(stored === "true");
      }
    } catch {
      // localStorage may fail in restricted contexts
    }
  }, []);

  const toggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    try {
      localStorage.setItem("quro_mute", String(nextMuted));
      window.dispatchEvent(
        new CustomEvent("quro_mute_change", { detail: { isMuted: nextMuted } })
      );
    } catch {
      // fallback
    }
  };

  return (
    <button
      type="button"
      onClick={toggleMute}
      aria-label={isMuted ? "Unmute audio effects" : "Mute audio effects"}
      aria-pressed={isMuted}
      className="p-2 rounded-full border border-border text-text hover:text-accent-ink transition-colors focus-ring"
    >
      {isMuted ? (
        <VolumeX className="w-4 h-4" aria-hidden="true" />
      ) : (
        <Volume2 className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}
