"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Moon, Sun } from "lucide-react";
import { LANGS, setLang, useLang } from "./lang";

/** Sticky top bar for lesson pages: back, title, language, theme. */
export function TopBar({ title, backLabel, themeLabel, children }: { title: string; backLabel: string; themeLabel: string; children?: ReactNode }) {
  const lang = useLang();

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // Same theme setting as the e-book page.
  useEffect(() => {
    let saved: string | null = null;
    try { saved = localStorage.getItem("theme"); } catch { /* storage blocked */ }
    const dark = saved ? saved === "dark" : window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    document.documentElement.classList.toggle("dark", !!dark);
  }, []);

  const toggleTheme = () => {
    const dark = document.documentElement.classList.toggle("dark");
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch { /* not saved */ }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
        <Link href="/" aria-label={backLabel} className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <a href="#top" className="truncate font-serif text-lg font-medium">{title}</a>
        <div className="flex-1" />
        <div className="flex shrink-0 rounded-full bg-surface-container p-0.5" role="group" aria-label="Language">
          {LANGS.map((l) => (
            <button
              key={l.code}
              onClick={() => setLang(l.code)}
              aria-pressed={lang === l.code}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                lang === l.code ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-variant hover:text-on-surface"
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
        <button onClick={toggleTheme} aria-label={themeLabel} title={themeLabel} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container">
          <Moon className="h-5 w-5 dark:hidden" />
          <Sun className="hidden h-5 w-5 dark:block" />
        </button>
      </div>
      {children}
    </header>
  );
}
