"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Globe, Monitor, Moon, Sun, Sliders } from "lucide-react";
import { useSession } from "@/components/auth/session-provider";
import type { ThemePreference, UserSettingsPayload } from "@/server/settings/validation";

interface SettingsFormProps {
  initialSettings: UserSettingsPayload;
  timezones: string[];
  accountMeta: {
    email: string;
    username: string | null;
  };
}

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  Icon: typeof Moon;
}> = [
  {
    value: "dark",
    label: "Dark",
    description: "Obsidian emerald workspace",
    Icon: Moon,
  },
  {
    value: "light",
    label: "Light",
    description: "Crisp cloud paper contrast",
    Icon: Sun,
  },
  {
    value: "system",
    label: "System",
    description: "Match OS color scheme",
    Icon: Monitor,
  },
];

export function SettingsForm({ initialSettings, timezones, accountMeta }: SettingsFormProps) {
  const router = useRouter();
  const { setUser } = useSession();

  const [displayName, setDisplayName] = useState(initialSettings.display_name);
  const [timezone, setTimezone] = useState(initialSettings.timezone);
  const [theme, setTheme] = useState<ThemePreference>(initialSettings.theme);
  const [practiceMode, setPracticeMode] = useState<boolean>(initialSettings.practice_mode);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  const timezoneOptions = timezones.includes(timezone)
    ? timezones
    : [timezone, ...timezones];

  const handleUseBrowserTimezone = () => {
    try {
      const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (detected) {
        setTimezone(detected);
        setFieldErrors((prev) => {
          const next = { ...prev };
          delete next.timezone;
          return next;
        });
      }
    } catch {
      // ignore if browser timezone detection is unavailable
    }
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSavedMessage(null);
    setSaving(true);

    try {
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          display_name: displayName,
          timezone,
          theme,
          practice_mode: practiceMode,
        }),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok || !data?.ok) {
        if (data?.error?.fields) {
          setFieldErrors(data.error.fields);
        }
        setError(data?.error?.message || "Failed to save settings.");
        setSaving(false);
        return;
      }

      const saved = data.data.settings as UserSettingsPayload;
      setDisplayName(saved.display_name);
      setTimezone(saved.timezone);
      setTheme(saved.theme);
      setPracticeMode(saved.practice_mode);
      setSavedMessage("Your settings have been saved.");

      // Apply selected theme immediately on document root & sync Navbar toggle
      if (saved.theme === "dark" || saved.theme === "light") {
        document.documentElement.dataset.theme = saved.theme;
      } else {
        const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
        document.documentElement.dataset.theme = prefersDark ? "dark" : "light";
      }
      document.documentElement.dataset.themeMode = saved.theme;
      window.dispatchEvent(
        new CustomEvent("quro_theme_change", { detail: { mode: saved.theme } })
      );

      // Update client session context & re-sync SSR components (Navbar, etc.)
      setUser((prev) =>
        prev
          ? {
              ...prev,
              displayName: saved.display_name,
              timezone: saved.timezone,
            }
          : prev
      );
      router.refresh();
    } catch {
      setError("Network error while saving settings. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8" noValidate>
      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-surface-raised border border-accent/40 text-accent-ink text-sm"
        >
          {error}
        </div>
      )}

      {savedMessage && (
        <div
          role="status"
          className="p-4 rounded-xl bg-surface-raised border border-accent/40 text-text text-sm flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
          <span>{savedMessage}</span>
        </div>
      )}

      {/* Account Summary */}
      <section className="rounded-card bg-surface border border-border p-6 space-y-5">
        <div className="border-b border-border pb-4">
          <h2 className="text-lg font-semibold text-text">Profile</h2>
          <p className="text-xs text-text-muted mt-1">
            Signed in as <span className="text-text font-mono">{accountMeta.email}</span>
            {accountMeta.username ? ` (@${accountMeta.username})` : ""}
          </p>
        </div>

        {/* Display Name */}
        <div>
          <label
            htmlFor="display_name"
            className="block text-xs font-mono text-text-muted mb-1.5 uppercase tracking-wider"
          >
            Display Name
          </label>
          <input
            id="display_name"
            name="display_name"
            type="text"
            required
            minLength={2}
            maxLength={64}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            aria-invalid={Boolean(fieldErrors.display_name)}
            aria-describedby={fieldErrors.display_name ? "display_name_error" : "display_name_help"}
            className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text placeholder-text-muted focus-ring"
            placeholder="Ada Lovelace"
          />
          <p id="display_name_help" className="text-xs text-text-muted mt-1.5">
            2 to 64 characters. Shown in the navigation bar and dashboard.
          </p>
          {fieldErrors.display_name && (
            <p id="display_name_error" className="text-xs text-accent-ink mt-1">
              {fieldErrors.display_name}
            </p>
          )}
        </div>

        {/* Timezone */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="timezone"
              className="block text-xs font-mono text-text-muted uppercase tracking-wider"
            >
              Time Zone
            </label>
            <button
              type="button"
              onClick={handleUseBrowserTimezone}
              className="inline-flex items-center gap-1 text-xs text-accent-ink hover:underline focus-ring rounded"
            >
              <Globe className="w-3.5 h-3.5" aria-hidden="true" />
              Use browser timezone
            </button>
          </div>
          <select
            id="timezone"
            name="timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            aria-invalid={Boolean(fieldErrors.timezone)}
            aria-describedby={fieldErrors.timezone ? "timezone_error" : undefined}
            className="w-full px-4 py-2.5 rounded-lg bg-bg border border-border text-text font-mono text-sm focus-ring"
          >
            {timezoneOptions.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
          {fieldErrors.timezone && (
            <p id="timezone_error" className="text-xs text-accent-ink mt-1">
              {fieldErrors.timezone}
            </p>
          )}
        </div>
      </section>

      {/* Preferences */}
      <section className="rounded-card bg-surface border border-border p-6 space-y-6">
        <div className="border-b border-border pb-4 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-accent-ink" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-text">Preferences</h2>
        </div>

        {/* Theme */}
        <fieldset className="space-y-3">
          <legend className="text-xs font-mono text-text-muted uppercase tracking-wider">
            Theme Preference
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {THEME_OPTIONS.map(({ value, label, description, Icon }) => {
              const selected = theme === value;
              return (
                <label
                  key={value}
                  className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-accent ${
                    selected
                      ? "bg-surface-raised border-accent text-text"
                      : "bg-bg border-border text-text-muted hover:text-text hover:border-accent/50"
                  }`}
                >
                  <input
                    type="radio"
                    name="theme"
                    value={value}
                    checked={selected}
                    onChange={() => setTheme(value)}
                    className="mt-1 accent-[rgb(var(--color-sun-rgb))]"
                  />
                  <div>
                    <span className="flex items-center gap-1.5 text-sm font-semibold text-text">
                      <Icon className="w-4 h-4 text-accent-ink" aria-hidden="true" />
                      {label}
                    </span>
                    <span className="block text-xs text-text-muted mt-0.5">{description}</span>
                  </div>
                </label>
              );
            })}
          </div>
          {fieldErrors.theme && (
            <p className="text-xs text-accent-ink mt-1">{fieldErrors.theme}</p>
          )}
        </fieldset>

        {/* Practice Mode */}
        <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-bg border border-border">
          <div>
            <label htmlFor="practice_mode" className="text-sm font-semibold text-text block">
              Practice Mode
            </label>
            <p id="practice_mode_help" className="text-xs text-text-muted mt-1">
              Enable study-focused practice preferences when working through SQL problems.
            </p>
          </div>
          <input
            id="practice_mode"
            name="practice_mode"
            type="checkbox"
            role="switch"
            aria-checked={practiceMode}
            aria-describedby="practice_mode_help"
            checked={practiceMode}
            onChange={(e) => setPracticeMode(e.target.checked)}
            className="mt-1 h-5 w-5 rounded border-border accent-[rgb(var(--color-sun-rgb))] cursor-pointer focus-ring shrink-0"
          />
        </div>
      </section>

      <div className="flex items-center justify-end gap-3">
        <button
          type="submit"
          disabled={saving}
          data-testid="save-settings-btn"
          className="btn-sweep px-8 py-3 rounded-full bg-accent text-on-accent font-semibold text-sm focus-ring shadow-md disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Settings"}
        </button>
      </div>
    </form>
  );
}
