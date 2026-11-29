"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { BlockMath } from "react-katex";
import "katex/dist/katex.min.css";
import "mafs/core.css";
import { Rich, TProvider, useLang, useT } from "./i18n";
import { TopBar } from "../_shared/top-bar";
import { BuildStep, FlatStep, PlaygroundStep, SecantStep, SquareStep, ZoomStep } from "./steps";
import { KeyIdea } from "./ui";

const SECTIONS: { id: string; key: "s1" | "s2" | "s3" | "s4" | "s5" | "s6"; Step: ComponentType }[] = [
  { id: "zoom", key: "s1", Step: ZoomStep },
  { id: "secant", key: "s2", Step: SecantStep },
  { id: "slope-graph", key: "s3", Step: BuildStep },
  { id: "extrema", key: "s4", Step: FlatStep },
  { id: "power-rule", key: "s5", Step: SquareStep },
  { id: "playground", key: "s6", Step: PlaygroundStep },
];

const pad = (n: number) => String(n).padStart(2, "0");

export default function Lesson() {
  const lang = useLang();
  return (
    <TProvider lang={lang}>
      <Page />
    </TProvider>
  );
}

function useActiveSection() {
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(e.target.id);
      },
      { rootMargin: "-35% 0px -55% 0px" },
    );
    SECTIONS.forEach((s) => { const el = document.getElementById(s.id); if (el) io.observe(el); });
    return () => io.disconnect();
  }, []);
  return active;
}

function Page() {
  const t = useT();
  const active = useActiveSection();
  const chipsRef = useRef<HTMLDivElement>(null);

  // Keep the active topic chip visible in the phone nav.
  useEffect(() => {
    const bar = chipsRef.current;
    const chip = bar?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (bar && chip) bar.scrollTo({ left: chip.offsetLeft - 16, behavior: "smooth" });
  }, [active]);

  return (
    <div className="lesson-page min-h-dvh bg-surface text-on-surface">
      <TopBar title={t.pageTitle} backLabel={t.close} themeLabel={t.theme}>
        {/* Topic nav for phones and tablets */}
        <div ref={chipsRef} className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2.5 lg:hidden">
          {SECTIONS.map((s, i) => (
            <a
              key={s.id}
              data-id={s.id}
              href={`#${s.id}`}
              className={`shrink-0 rounded-full border px-3 py-1 text-sm transition ${
                active === s.id ? "border-on-surface bg-on-surface text-surface" : "border-border text-on-surface-variant"
              }`}
            >
              <span className="mr-1 tabular-nums opacity-60">{i + 1}</span>{t[s.key].toc}
            </a>
          ))}
        </div>
      </TopBar>

      <div className="mx-auto grid max-w-6xl gap-12 px-4 lg:grid-cols-[13rem_minmax(0,1fr)]">
        {/* Contents rail (desktop) */}
        <aside className="hidden lg:block">
          <nav className="sticky top-24 py-10" aria-label={t.contents}>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{t.contents}</p>
            <ol className="space-y-0.5 border-l border-border">
              {SECTIONS.map((s, i) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className={`-ml-px flex gap-2.5 border-l-2 py-1.5 pl-3 text-sm transition ${
                      active === s.id ? "border-on-surface font-medium text-on-surface" : "border-transparent text-on-surface-variant hover:text-on-surface"
                    }`}
                  >
                    <span className="tabular-nums opacity-50">{pad(i + 1)}</span>
                    {t[s.key].toc}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>

        <main id="top" className="min-w-0 max-w-3xl scroll-mt-24 pb-24">
          {/* Intro */}
          <section className="py-10 sm:py-14">
            <h1 className="font-serif text-[2.6rem] leading-tight sm:text-5xl">{t.pageTitle}</h1>
            <p className="mt-4 max-w-2xl text-lg leading-relaxed text-on-surface-variant sm:text-xl">{t.lead}</p>

            <div className="mt-7 rounded-3xl border border-border bg-surface-container-lowest px-5 py-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{t.definition}</p>
              <div className="overflow-x-auto text-lg">
                <BlockMath math={"f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}"} />
              </div>
            </div>
            <p className="mt-4 text-on-surface-variant">{t.howTo} {t.tapHint}</p>

            <ol className="mt-8 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SECTIONS.map((s, i) => (
                <li key={s.id} className="min-w-0">
                  <a href={`#${s.id}`} className="group flex items-center gap-3 rounded-2xl border border-border px-4 py-3 transition hover:border-on-surface/40 hover:bg-surface-container-low">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-container text-sm font-semibold tabular-nums group-hover:bg-on-surface group-hover:text-surface">
                      {i + 1}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-medium"><Rich text={t[s.key].title} /></span>
                      <span className="block truncate text-sm text-on-surface-variant">{t[s.key].question}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </section>

          {/* Topics */}
          {SECTIONS.map((s, i) => {
            const st = t[s.key];
            return (
              <section key={s.id} id={s.id} className="scroll-mt-32 border-t border-border py-12 sm:py-16 lg:scroll-mt-20">
                <div className="mb-6 flex items-start gap-4">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-on-surface font-serif text-lg font-semibold text-surface tabular-nums">
                    {i + 1}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{t.topic} {i + 1}</p>
                    <h2 className="font-serif text-[1.9rem] leading-tight"><Rich text={st.title} /></h2>
                    <p className="mt-2 text-lg">{st.question}</p>
                    <p className="mt-1 text-on-surface-variant"><Rich text={st.hint} /></p>
                  </div>
                </div>
                <s.Step />
                <div className="mt-6">
                  <KeyIdea text={st.key} />
                </div>
              </section>
            );
          })}
        </main>
      </div>
    </div>
  );
}
