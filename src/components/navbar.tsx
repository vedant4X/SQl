"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Menu, Settings, User, X } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { MuteToggle } from "@/components/mute-toggle";
import { useSession } from "@/components/auth/session-provider";
import { SHOW_PLAYGROUND } from "@/config/features";

interface NavItem {
  label: string;
  href: string;
}

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { label: "Curriculum", href: "/curriculum" },
  { label: "Interview", href: "/interview" },
  { label: "Notes", href: "/notes" },
  ...(SHOW_PLAYGROUND ? [{ label: "Playground", href: "/playground" }] : []),
  { label: "Datasets", href: "/#datasets" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, status, googleSignIn, setUser, refreshSession } = useSession();
  const [isOpen, setIsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const navItems: NavItem[] = user
    ? [
        ...PUBLIC_NAV_ITEMS,
        { label: "Dashboard", href: "/dashboard" },
        ...(user.role === "admin" ? [{ label: "Admin", href: "/admin" }] : []),
      ]
    : PUBLIC_NAV_ITEMS;

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        setUser(null);
        setIsOpen(false);
        router.push("/");
        router.refresh();
      }
    } catch {
      // keep session intact on unexpected network failure
    } finally {
      setLoggingOut(false);
    }
  };

  // Focus trap and Escape listener
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
        menuButtonRef.current?.focus();
      }

      if (e.key === "Tab" && drawerRef.current) {
        const focusables = drawerRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const isActive = (href: string) => {
    if (href.startsWith("/#")) return false;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const retrySession = (
    <button type="button" className="text-sm focus-ring" onClick={() => void refreshSession()}>
      Retry account status
    </button>
  );

  return (
    <>
    <header className="sticky top-0 z-40 w-full border-b border-border glass-surface glass-blur-layer rounded-none">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between lg:justify-start lg:gap-2 xl:gap-8">
        {/* Mobile menu button (left below lg) */}
        <div className="flex items-center gap-3 lg:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Open mobile navigation menu"
            aria-expanded={isOpen}
            className="p-2 rounded-lg border border-border text-text hover:text-accent-ink focus-ring"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <BrandLogo href="/" />
        </div>

        {/* Brand logo (desktop) */}
        <div className="hidden lg:flex items-center gap-8">
          <BrandLogo href="/" />
        </div>

        {/* Center links (desktop) */}
        <nav aria-label="Main Navigation" className="hidden lg:flex items-center gap-1.5 xl:gap-6">
          {navItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link text-sm font-medium transition-colors flex items-center gap-2 focus-ring whitespace-nowrap ${
                  active ? "active text-text" : "text-text-muted hover:text-text"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-accent inline-block"
                  />
                )}
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right side controls: Theme, Mute, Session Controls */}
        <div className="ml-auto flex items-center justify-end gap-2 sm:gap-3">
          <MuteToggle />
          <ThemeToggle />
          <div aria-busy={status === "loading"} className="hidden shrink-0 sm:flex sm:w-[12rem] xl:w-[19rem] justify-end">
          {status === "loading" ? null : status === "error" ? retrySession : user ? (
            <div className="hidden lg:flex items-center gap-2">
              <span
                data-testid="nav-user-name"
                title={user.displayName}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface border border-border text-text text-xs font-medium max-w-[130px] lg:max-w-[88px] xl:max-w-[170px] truncate"
              >
                <User className="w-3.5 h-3.5 text-accent-ink shrink-0" aria-hidden="true" />
                <span className="truncate">{user.displayName}</span>
              </span>
              <Link
                href="/settings"
                data-testid="nav-settings-link"
                aria-label="Account settings"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-colors focus-ring whitespace-nowrap ${
                  pathname === "/settings"
                    ? "border-accent text-accent-ink bg-surface-raised"
                    : "border-border hover:border-accent text-text hover:text-accent-ink"
                }`}
              >
                <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sr-only xl:not-sr-only">Settings</span>
              </Link>
              <button
                type="button"
                data-testid="nav-logout-btn"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-border hover:border-accent text-text hover:text-accent-ink text-xs font-medium transition-colors focus-ring whitespace-nowrap disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="sr-only xl:not-sr-only">{loggingOut ? "Logging out..." : "Log out"}</span>
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2">
              <Link
                href="/login"
                className="px-4 py-2 rounded-full border border-border hover:border-accent text-text hover:text-accent-ink text-sm font-medium transition-colors focus-ring whitespace-nowrap"
              >
                Log in
              </Link>
              {!googleSignIn && (
                <Link
                  href="/register"
                  className="px-5 py-2 rounded-full bg-accent text-on-accent hover:opacity-90 text-sm font-semibold transition-opacity focus-ring whitespace-nowrap"
                >
                  Get Started
                </Link>
              )}
            </div>
          )}
          </div>
        </div>
      </div>
    </header>

      {/* Mobile Drawer (rendered outside <header> so backdrop-filter does not clip fixed positioning) */}
      {isOpen && (
        <div
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Menu"
          className="fixed inset-0 z-50 bg-bg text-text p-6 flex flex-col justify-between overflow-y-auto lg:hidden"
        >
          <div>
            <div className="flex items-center justify-between pb-6 border-b border-border">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg border border-border text-text hover:text-accent-ink focus-ring"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile Links" className="flex flex-col gap-4 mt-8">
              {[...navItems, ...(user ? [{ label: "Settings", href: "/settings" }] : [])].map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className={`text-lg font-medium py-2 flex items-center gap-3 transition-colors focus-ring ${
                      active ? "text-accent-ink" : "text-text-muted hover:text-text"
                    }`}
                  >
                    {active && <span className="w-2 h-2 rounded-full bg-accent" />}
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="pt-6 border-t border-border flex flex-col gap-3">
            {status === "loading" ? null : status === "error" ? retrySession : user ? (
              <>
                <div
                  data-testid="mobile-nav-user-name"
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface border border-border text-sm font-medium text-text"
                >
                  <User className="w-4 h-4 text-accent-ink shrink-0" aria-hidden="true" />
                  <span className="truncate">{user.displayName}</span>
                </div>
                <button
                  type="button"
                  data-testid="mobile-nav-logout-btn"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-full border border-border hover:border-accent text-text font-medium text-base focus-ring disabled:opacity-50"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>{loggingOut ? "Logging out..." : "Log out"}</span>
                </button>
              </>
            ) : (
              <>
                {!googleSignIn && (
                  <Link
                    href="/register"
                    onClick={() => setIsOpen(false)}
                    className="w-full text-center py-3 rounded-full bg-accent text-on-accent font-medium text-base focus-ring"
                  >
                    Get Started
                  </Link>
                )}
                <Link
                  href="/login"
                  onClick={() => setIsOpen(false)}
                  className="w-full text-center py-3 rounded-full border border-border text-text font-medium text-base focus-ring"
                >
                  Log in
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
