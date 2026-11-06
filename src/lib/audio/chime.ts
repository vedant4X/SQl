/**
 * Web Audio API synthesized solve chime (Section 10).
 * No external audio files or network requests required.
 * Honors the quro_mute localStorage toggle.
 */

export function playSolveChime(): void {
  if (typeof window === "undefined") return;

  try {
    const isMuted = localStorage.getItem("quro_mute") === "true";
    if (isMuted) return;

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    // Harmonic arpeggio: E5 (659.25), G#5 (830.61), B5 (987.77)
    const notes = [659.25, 830.61, 987.77];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.08 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 0.5);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.55);
    });

    // Close AudioContext after notes finish
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // AudioContext blocked by browser policy or unavailable
  }
}
