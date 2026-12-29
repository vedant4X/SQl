"use client";

import { useState } from "react";

export function NoteCode({ code, label }: { code: string; label: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface">
      <div className="flex justify-end border-b border-border p-2">
        <button type="button" aria-label={"Copy " + label} onClick={() => void copy()} className="rounded-md border border-border px-3 py-1.5 text-sm hover:border-accent focus-ring">
          <span aria-live="polite">{status === "copied" ? "Copied" : status === "error" ? "Copy failed, retry" : "Copy SQL"}</span>
        </button>
      </div>
      <pre aria-label={label} role="region" tabIndex={0} className="max-w-full overflow-x-auto p-4 text-sm focus-ring">
        <code>{code}</code>
      </pre>
    </div>
  );
}
