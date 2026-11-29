"use client";

import { Fragment, useSyncExternalStore } from "react";
import { BlockMath, InlineMath } from "react-katex";

export type Lang = "en" | "uz" | "ru";
export const LANGS: { code: Lang; label: string }[] = [
  { code: "en", label: "EN" },
  { code: "uz", label: "UZ" },
  { code: "ru", label: "RU" },
];

/* Language store: one "lang" setting shared by all lesson pages, survives reloads. */

const listeners = new Set<() => void>();
let current: Lang | null = null;

function readLang(): Lang {
  try {
    const v = localStorage.getItem("lang");
    if (v === "uz" || v === "ru" || v === "en") return v;
  } catch { /* storage blocked */ }
  return "en";
}

export function setLang(l: Lang) {
  current = l;
  try { localStorage.setItem("lang", l); } catch { /* still works for this visit */ }
  listeners.forEach((f) => f());
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb); }; },
    () => (current ??= readLang()),
    () => "en",
  );
}

/** Renders text with inline math as $…$ and display math as $$…$$. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("$$").map((block, b) =>
        b % 2 ? (
          <span key={b} className="block overflow-x-auto"><BlockMath math={block} /></span>
        ) : (
          <Fragment key={b}>
            {block.split("$").map((p, i) => (i % 2 ? <InlineMath key={i} math={p} /> : <Fragment key={i}>{p}</Fragment>))}
          </Fragment>
        ),
      )}
    </>
  );
}
