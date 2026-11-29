"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { InlineMath } from "react-katex";
import { Coordinates } from "mafs";
import { Check, Minus, Plus, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { Rich, useT } from "./i18n";

// One color per meaning, the same on every graph (defined in globals.css).
export const C = {
  f: "var(--d-f)", // the function
  df: "var(--d-df)", // slope / derivative
  tan: "var(--d-tan)", // tangent line
  up: "var(--d-up)", // rising
  down: "var(--d-down)", // falling
  muted: "var(--color-outline)",
};

export type Range = [number, number];
export type V2 = [number, number];

export interface Fn {
  id: string;
  tex: string;
  dtex: string;
  f: (x: number) => number;
  df: (x: number) => number;
  view: { x: Range; y: Range };
  dview: Range; // y-range for the graph of f′
}

export const PRESETS: Fn[] = [
  { id: "sq", tex: "x^2", dtex: "2x", f: (x) => x * x, df: (x) => 2 * x, view: { x: [-3, 3], y: [-1, 6] }, dview: [-6, 6] },
  { id: "cube", tex: "x^3-3x", dtex: "3x^2-3", f: (x) => x ** 3 - 3 * x, df: (x) => 3 * x * x - 3, view: { x: [-2.6, 2.6], y: [-4, 4] }, dview: [-4, 8] },
  { id: "sin", tex: "\\sin x", dtex: "\\cos x", f: Math.sin, df: Math.cos, view: { x: [-4, 4], y: [-2, 2] }, dview: [-2, 2] },
  { id: "exp", tex: "e^x", dtex: "e^x", f: Math.exp, df: Math.exp, view: { x: [-3, 2], y: [-1, 6] }, dview: [-1, 6] },
];
export const presetById = (id: string): Fn => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Keeps a draggable point on the curve y = f(x). */
export const onCurve = (f: (x: number) => number) => ([px]: V2): V2 => [px, f(px)];

/** Number for KaTeX: fixed decimals, no "-0.00". */
export function num(n: number, digits = 2) {
  if (!Number.isFinite(n)) return "\\text{—}";
  const s = n.toFixed(digits);
  return /^-0\.?0*$/.test(s) ? s.slice(1) : s;
}

/** 1, 2 or 5 × 10ⁿ — a readable grid spacing. */
export function niceStep(v: number) {
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m < 2 ? 1 : m < 5 ? 2 : 5) * p;
}

/* ---------------- hooks ---------------- */

/** Runs an eased 0→1 animation; starting a new one cancels the old one. */
export function useAnimation() {
  const raf = useRef<number | null>(null);
  const [running, setRunning] = useState(false);
  const stop = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    setRunning(false);
  }, []);
  useEffect(() => () => { if (raf.current !== null) cancelAnimationFrame(raf.current); }, []);
  const run = useCallback(
    (ms: number, onFrame: (p: number) => void, ease = (p: number) => 1 - (1 - p) ** 3) => {
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      setRunning(true);
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / ms);
        onFrame(ease(p));
        if (p < 1) raf.current = requestAnimationFrame(tick);
        else { raf.current = null; setRunning(false); }
      };
      raf.current = requestAnimationFrame(tick);
    },
    [],
  );
  return { run, stop, running };
}

const smallQuery = "(max-width: 640px)";
export function useSmallScreen() {
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(smallQuery); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); },
    () => window.matchMedia(smallQuery).matches,
    () => false,
  );
}

/** Graph height that fits the screen. */
export function useGraphHeight(desktop: number, phone = Math.round(desktop * 0.8)) {
  return useSmallScreen() ? phone : desktop;
}

/** Zoom buttons for a graph. Zooming in moves the view toward `focus`. */
export function useZoom(base: { x: Range; y: Range }, focus?: V2) {
  const [k, setK] = useState(1);
  const fit = (r: Range, f: number | undefined): Range => {
    const mid = (r[0] + r[1]) / 2;
    const c = k < 1 && f !== undefined && Number.isFinite(f) ? f + (mid - f) * k : mid;
    const half = ((r[1] - r[0]) / 2) * k;
    return [c - half, c + half];
  };
  return {
    view: { x: fit(base.x, focus?.[0]), y: fit(base.y, focus?.[1]) },
    k,
    zoomIn: () => setK((v) => Math.max(1 / 16, v / 1.6)),
    zoomOut: () => setK((v) => Math.min(6, v * 1.6)),
    reset: () => setK(1),
  };
}

/* ---------------- graph pieces ---------------- */

const tidy = (n: number) => String(Number(n.toFixed(6))).replace("-", "−");

/**
 * Cartesian grid whose spacing follows the zoom level.
 * `equal`: the graph keeps its aspect ratio, so both axes share one spacing.
 */
export function Grid({ view, labels = true, equal = false }: { view: { x: Range; y: Range }; labels?: boolean; equal?: boolean }) {
  const n = useSmallScreen() ? 4 : 6;
  const xspan = view.x[1] - view.x[0];
  const yspan = view.y[1] - view.y[0];
  const xs = niceStep((equal ? Math.min(xspan, yspan) : xspan) / n);
  const ys = equal ? xs : niceStep(yspan / 5);
  return (
    <Coordinates.Cartesian
      xAxis={{ lines: xs, labels: labels ? tidy : false }}
      yAxis={{ lines: ys, labels: labels ? tidy : false }}
      subdivisions={false}
    />
  );
}

export function LegendItem({ color, dashed, children }: { color: string; dashed?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-on-surface">
      <svg width="18" height="8" aria-hidden>
        <line x1="1" y1="4" x2="17" y2="4" stroke={color} strokeWidth="3" strokeLinecap="round" strokeDasharray={dashed ? "4 3" : undefined} />
      </svg>
      {children}
    </span>
  );
}

export function IconButton({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className="grid h-8 w-8 place-items-center rounded-full text-on-surface-variant transition hover:bg-surface-container hover:text-on-surface disabled:opacity-30"
    >
      {children}
    </button>
  );
}

export function ZoomTools({ zoom }: { zoom: ReturnType<typeof useZoom> }) {
  const t = useT();
  return (
    <>
      <IconButton label={t.zoomOut} onClick={zoom.zoomOut} disabled={zoom.k >= 6}><ZoomOut className="h-4 w-4" /></IconButton>
      <IconButton label={t.zoomIn} onClick={zoom.zoomIn} disabled={zoom.k <= 1 / 16}><ZoomIn className="h-4 w-4" /></IconButton>
      <IconButton label={t.resetView} onClick={zoom.reset} disabled={zoom.k === 1}><RotateCcw className="h-4 w-4" /></IconButton>
    </>
  );
}

/** A graph with its legend, tools, controls and live values in one card. */
export function GraphCard({
  legend, tools, children, controls, readout,
}: { legend?: ReactNode; tools?: ReactNode; children: ReactNode; controls?: ReactNode; readout?: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-surface-container-lowest shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      {(legend || tools) && (
        <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border px-4 py-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">{legend}</div>
          <div className="-mr-1 flex items-center">{tools}</div>
        </div>
      )}
      <div className="relative">{children}</div>
      {controls && <div className="space-y-3 border-t border-border px-4 py-4">{controls}</div>}
      {readout && <div className="border-t border-border bg-surface-container-low px-4 py-3">{readout}</div>}
    </div>
  );
}

/** Label pinned to a graph corner. */
export function Corner({ children, right = false }: { children: ReactNode; right?: boolean }) {
  return (
    <div className={`pointer-events-none absolute top-2.5 z-10 rounded-full bg-surface-container-lowest/85 px-2.5 py-0.5 text-sm text-on-surface-variant backdrop-blur ${right ? "right-3" : "left-3"}`}>
      {children}
    </div>
  );
}

/* ---------------- controls ---------------- */

/** A number you can type, step with −/+ or arrow keys. */
export function NumberField({
  value, onChange, min, max, step, digits = 2, color, factor, compact = false,
}: {
  value: number; onChange: (v: number) => void; min: number; max: number; step: number;
  digits?: number; color?: string; factor?: number; // factor: −/+ divide/multiply instead of add
  compact?: boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = parseFloat(draft.replace(",", ".").replace("−", "-"));
    if (Number.isFinite(v)) onChange(clamp(v, min, max));
    setDraft(null);
  };
  const nudge = (dir: number) =>
    onChange(clamp(factor ? value * factor ** dir : Number((value + dir * step).toFixed(6)), min, max));
  return (
    <div className="flex h-9 shrink-0 items-center rounded-full border border-border bg-surface-container-lowest">
      <button aria-label="−" onClick={() => nudge(-1)} className={`grid h-9 ${compact ? "w-7" : "w-8"} place-items-center rounded-l-full text-on-surface-variant hover:bg-surface-container`}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      <input
        value={draft ?? value.toFixed(digits)}
        inputMode="decimal"
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "ArrowUp") { e.preventDefault(); nudge(1); }
          if (e.key === "ArrowDown") { e.preventDefault(); nudge(-1); }
        }}
        className={`${compact ? "w-14" : "w-16"} bg-transparent text-center font-medium tabular-nums outline-none`}
        style={color ? { color } : undefined}
      />
      <button aria-label="+" onClick={() => nudge(1)} className={`grid h-9 ${compact ? "w-7" : "w-8"} place-items-center rounded-r-full text-on-surface-variant hover:bg-surface-container`}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** One variable: name, slider, and an editable number. `log` makes the slider logarithmic. */
export function Var({
  name, value, onChange, min, max, step = 0.01, digits = 2, color = C.f, log = false, suffix,
}: {
  name: ReactNode; value: number; onChange: (v: number) => void; min: number; max: number;
  step?: number; digits?: number; color?: string; log?: boolean; suffix?: ReactNode;
}) {
  const toS = (v: number) => (log ? Math.log10(v) : v);
  const fromS = (s: number) => (log ? 10 ** s : s);
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-nowrap">
      <span className="shrink-0 text-[1.05rem] max-sm:flex-1 sm:w-14" style={{ color }}>{name}</span>
      <input
        type="range"
        min={toS(min)} max={toS(max)} step={log ? 0.01 : step} value={toS(value)}
        onChange={(e) => onChange(fromS(Number(e.target.value)))}
        className="h-7 min-w-0 flex-1 cursor-pointer max-sm:order-last max-sm:basis-full"
        style={{ accentColor: color }}
      />
      <NumberField value={value} onChange={onChange} min={min} max={max} step={step} digits={digits} color={color} factor={log ? 2 : undefined} />
      {suffix}
    </div>
  );
}

/** Pill that switches something on/off. */
export function Toggle({ on, onChange, children, color }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode; color?: string }) {
  return (
    <button
      onClick={() => onChange(!on)}
      aria-pressed={on}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm transition ${
        on ? "border-on-surface/70 bg-surface-container text-on-surface" : "border-border text-on-surface-variant hover:bg-surface-container"
      }`}
    >
      <span
        className="grid h-4 w-4 place-items-center rounded-[5px] border"
        style={{ borderColor: color ?? "currentColor", background: on ? color ?? "currentColor" : "transparent" }}
      >
        {on && <Check className="h-3 w-3 text-surface" strokeWidth={3} />}
      </span>
      {children}
    </button>
  );
}

export function Button({ onClick, children, disabled, primary }: { onClick: () => void; children: ReactNode; disabled?: boolean; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-sm font-medium transition disabled:opacity-40 ${
        primary ? "bg-on-surface text-surface hover:opacity-90" : "border border-border hover:bg-surface-container"
      }`}
    >
      {children}
    </button>
  );
}

export function Chips<T extends string>({
  options, value, onChange,
}: { options: { id: T; label: ReactNode }[]; value: T | null; onChange: (id: T) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          aria-pressed={o.id === value}
          className={`h-9 rounded-full border px-3.5 text-sm transition ${
            o.id === value ? "border-on-surface bg-on-surface text-surface" : "border-border text-on-surface hover:bg-surface-container"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function FnChips({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return <Chips options={PRESETS.map((p) => ({ id: p.id, label: <InlineMath math={p.tex} /> }))} value={value} onChange={onChange} />;
}

export function Row({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}

/** Live values under a graph. */
export function Readout({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[1.05rem]">{children}</div>;
}

export function M({ children, color }: { children: string; color?: string }) {
  return (
    <span style={color ? { color } : undefined}>
      <InlineMath math={children} />
    </span>
  );
}

export function KeyIdea({ text }: { text: string }) {
  const t = useT();
  return (
    <div className="rounded-2xl border-l-4 bg-surface-container-low px-5 py-4" style={{ borderColor: C.df }}>
      <p className="mb-1 text-xs font-semibold uppercase tracking-wider" style={{ color: C.df }}>{t.keyIdea}</p>
      <div className="font-serif text-[1.1rem] leading-relaxed"><Rich text={text} /></div>
    </div>
  );
}
