"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { BRAND_NAME } from "@/config/brand";
import { ThemeToggle } from "@/components/theme-toggle";
import { MuteToggle } from "@/components/mute-toggle";

interface NavItem {
  label: string;
  href: string;
}

const NAV_ITEMS: NavItem[] = [
  { label: "Curriculum", href: "/curriculum" },
  { label: "Playground", href: "/playground" },
  { label: "Datasets", href: "/#datasets" },
  { label: "Dashboard", href: "/dashboard" },
];

export function Navbar() {
  const pathname = usePathname();
  const [isOpen, setIsOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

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
    return pathname === href;
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-bg/85 backdrop-blur-md">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Mobile menu button (left on mobile) */}
        <div className="flex items-center gap-3 md:hidden">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label="Open mobile navigation menu"
            aria-expanded={isOpen}
            className="p-2 rounded-lg border border-border text-text hover:text-accent focus-ring"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <Link
            href="/"
            className="text-xl font-bold tracking-tight text-text hover:text-accent transition-colors focus-ring"
          >
            {BRAND_NAME}
          </Link>
        </div>

        {/* Brand logo (desktop) */}
        <div className="hidden md:flex items-center gap-8">
          <Link
            href="/"
            className="text-xl font-bold tracking-tight text-text hover:text-accent transition-colors focus-ring"
          >
            {BRAND_NAME}
          </Link>
        </div>

        {/* Center links (desktop) */}
        <nav aria-label="Main Navigation" className="hidden md:flex items-center gap-8">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link text-sm font-medium transition-colors flex items-center gap-2 focus-ring ${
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

        {/* Right side controls: Theme, Mute, Get Started */}
        <div className="flex items-center gap-3">
          <MuteToggle />
          <ThemeToggle />
          <Link
            href="/register"
            className="hidden sm:inline-flex px-5 py-2 rounded-full border border-border hover:border-accent text-text hover:text-accent text-sm font-medium transition-colors focus-ring"
          >
            Get Started
          </Link>
        </div>
      </div>

      {/* Mobile Drawer (with clip-path reveal & focus trap) */}
      {isOpen && (
        <div
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation Menu"
          className="fixed inset-0 z-50 bg-bg text-text p-6 flex flex-col justify-between md:hidden"
        >
          <div>
            <div className="flex items-center justify-between pb-6 border-b border-border">
              <span className="text-xl font-bold tracking-tight text-text">{BRAND_NAME}</span>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg border border-border text-text hover:text-accent focus-ring"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="Mobile Links" className="flex flex-col gap-4 mt-8">
              {NAV_ITEMS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsOpen(false)}
                    className={`text-lg font-medium py-2 flex items-center gap-3 transition-colors focus-ring ${
                      active ? "text-accent" : "text-text-muted hover:text-text"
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
            <Link
              href="/register"
              onClick={() => setIsOpen(false)}
              className="w-full text-center py-3 rounded-full bg-accent text-on-accent font-medium text-base focus-ring"
            >
              Get Started
            </Link>
            <Link
              href="/login"
              onClick={() => setIsOpen(false)}
              className="w-full text-center py-3 rounded-full border border-border text-text font-medium text-base focus-ring"
            >
              Log in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
