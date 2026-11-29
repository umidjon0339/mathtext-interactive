"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Line, Mafs, Point, Polygon, Polyline } from "mafs";
import { BlockMath } from "react-katex";
import { Boxes, Layers, Mountain, Pause, Play, Rotate3d, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import "katex/dist/katex.min.css";
import "mafs/core.css";
import { Rich, useLang } from "../_shared/lang";
import { TopBar } from "../_shared/top-bar";
import { Button, Chips, Grid, IconButton, M, NumberField, Var, clamp, num, useAnimation, useSmallScreen } from "../derivatives/ui";
import { TProvider, useT } from "./i18n";
import { DOMAIN, SURFACES, Z_TOP, boxSum, heightColor, simpson, sliceArea, volume, type Region } from "./math";
import type { CameraApi, Mode } from "./scene";

// WebGL only runs in the browser.
const Scene = dynamic(() => import("./scene"), { ssr: false });

const SLICE = "var(--d-df)";
const MODES: { id: Mode; Icon: typeof Mountain }[] = [
  { id: "surface", Icon: Mountain },
  { id: "boxes", Icon: Boxes },
  { id: "slices", Icon: Layers },
];
const GAP = 0.5; // smallest region side

export default function Lesson() {
  const lang = useLang();
  return (
    <TProvider lang={lang}>
      <Page />
    </TProvider>
  );
}

const css = (rgb: [number, number, number]) => `rgb(${rgb.map((v) => Math.round(v * 255)).join(" ")})`;
const COLORBAR = `linear-gradient(to right, ${[0, 0.5, 1].map((t) => css(heightColor(t * Z_TOP))).join(", ")})`;

function Page() {
  const t = useT();
  const [sid, setSid] = useState("dome");
  const surf = SURFACES.find((s) => s.id === sid) ?? SURFACES[0];
  const f = surf.f;
  const [r, setR] = useState<Region>({ a: -2, b: 2, c: -1.5, d: 1.5 });
  const [mode, setMode] = useState<Mode>("surface");
  const [n, setN] = useState(4);
  const [x0, setX0] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const api = useRef<CameraApi | null>(null);
  const onReady = useCallback((a: CameraApi) => { api.current = a; }, []);
  const onUserStart = useCallback(() => setAutoRotate(false), []);
  const { run, stop, running } = useAnimation();
  const small = useSmallScreen();
  const height = small ? 380 : 540;

  const xs = clamp(x0, r.a, r.b);
  const V = useMemo(() => volume(f, r), [f, r]);
  const S = useMemo(() => boxSum(f, r, n), [f, r, n]);
  const A = sliceArea(f, xs, r);
  const table = useMemo(
    () => Array.from({ length: 121 }, (_, k) => { const x = r.a + ((r.b - r.a) * k) / 120; return [x, sliceArea(f, x, r)] as [number, number]; }),
    [f, r],
  );
  const swept = xs - r.a < 1e-6 ? 0 : simpson((x) => sliceArea(f, x, r), r.a, xs, 40);
  const maxA = Math.max(...table.map(([, a]) => a), 0.1);

  const edit = (k: keyof Region) => (v: number) => {
    stop();
    setR((p) => {
      const q = { ...p, [k]: v };
      if (k === "a") q.a = clamp(v, DOMAIN.min, p.b - GAP);
      if (k === "b") q.b = clamp(v, p.a + GAP, DOMAIN.max);
      if (k === "c") q.c = clamp(v, DOMAIN.min, p.d - GAP);
      if (k === "d") q.d = clamp(v, p.c + GAP, DOMAIN.max);
      return q;
    });
  };

  const play = () => {
    if (running) return stop();
    if (mode === "boxes") run(3200, (p) => setN(1 + Math.round(29 * p)), (p) => p);
    if (mode === "slices") run(4500, (p) => setX0(r.a + (r.b - r.a) * p), (p) => p);
  };

  const zoom = (k: number) => api.current?.zoom(k);

  return (
    <div className="lesson-page min-h-dvh bg-surface text-on-surface">
      <TopBar title={t.pageTitle} backLabel={t.back} themeLabel={t.theme} />

      <main id="top" className="mx-auto max-w-6xl scroll-mt-24 px-4 pb-20">
        {/* Intro */}
        <section className="grid items-end gap-x-10 gap-y-4 py-8 sm:py-10 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <h1 className="font-serif text-[2.4rem] leading-tight sm:text-5xl">{t.pageTitle}</h1>
            <p className="mt-3 max-w-2xl text-lg leading-relaxed text-on-surface-variant"><Rich text={t.lead} /></p>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-border bg-surface-container-lowest px-6 py-1 text-lg">
            <BlockMath math={"V=\\iint_R f(x,y)\\,dA"} />
          </div>
        </section>

        {/* Viewer */}
        <div className="overflow-hidden rounded-3xl border border-border bg-surface-container-lowest shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
          {/* Mode switch + camera tools */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
            <div className="flex rounded-full bg-surface-container p-1" role="tablist">
              {MODES.map(({ id, Icon }) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={mode === id}
                  onClick={() => { stop(); setMode(id); }}
                  className={`inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium transition sm:px-4 ${
                    mode === id ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {t.modes[id].name}
                </button>
              ))}
            </div>
            <div className="flex items-center">
              <IconButton label={t.zoomOut} onClick={() => zoom(1.2)}><ZoomOut className="h-4 w-4" /></IconButton>
              <IconButton label={t.zoomIn} onClick={() => zoom(1 / 1.2)}><ZoomIn className="h-4 w-4" /></IconButton>
              <IconButton label={t.resetView} onClick={() => api.current?.reset()}><RotateCcw className="h-4 w-4" /></IconButton>
              <button
                onClick={() => setAutoRotate((v) => !v)}
                aria-pressed={autoRotate}
                title={t.rotate}
                aria-label={t.rotate}
                className={`grid h-8 w-8 place-items-center rounded-full transition ${autoRotate ? "bg-on-surface text-surface" : "text-on-surface-variant hover:bg-surface-container"}`}
              >
                <Rotate3d className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* 3D */}
          <div className="relative bg-gradient-to-b from-surface-container-lowest to-surface-container-low" style={{ height }}>
            <Scene f={f} r={r} mode={mode} n={n} x0={xs} height={height} autoRotate={autoRotate} onUserStart={onUserStart} onReady={onReady} />
            <div className="pointer-events-none absolute left-3 top-3 rounded-full bg-surface-container-lowest/85 px-3 py-1 text-[0.95rem] backdrop-blur">
              <M>{`z = ${surf.tex}`}</M>
            </div>
            <div className="pointer-events-none absolute bottom-3 left-3 text-xs text-on-surface-variant">{t.dragHint}</div>
            <div className="pointer-events-none absolute bottom-3 right-3 flex items-center gap-2 rounded-full bg-surface-container-lowest/85 px-3 py-1 text-xs text-on-surface-variant backdrop-blur">
              <span>0</span>
              <span className="h-2 w-20 rounded-full" style={{ background: COLORBAR }} />
              <span>{Z_TOP}</span>
              <M>{"z"}</M>
            </div>
          </div>

          <div className="grid border-t border-border lg:grid-cols-2">
            {/* Controls */}
            <div className="space-y-4 p-4 sm:p-5">
              <Chips options={SURFACES.map((s) => ({ id: s.id, label: <M>{s.tex}</M> }))} value={sid} onChange={(id) => { stop(); setSid(id); }} />

              <div className="space-y-2">
                <RangeRow name="x" lo={r.a} hi={r.b} loName="a" hiName="b" onLo={edit("a")} onHi={edit("b")} />
                <RangeRow name="y" lo={r.c} hi={r.d} loName="c" hiName="d" onLo={edit("c")} onHi={edit("d")} />
              </div>

              {mode === "boxes" && (
                <>
                  <Var name={<M>n</M>} value={n} onChange={(v) => { stop(); setN(Math.round(v)); }} min={1} max={40} step={1} digits={0} color={SLICE} />
                  <Button primary onClick={play}>
                    {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    <M>{"n = 1 \\to 30"}</M>
                  </Button>
                </>
              )}
              {mode === "slices" && (
                <>
                  <Var name={<M>x</M>} value={xs} onChange={(v) => { stop(); setX0(v); }} min={r.a} max={r.b} color={SLICE} />
                  <Button primary onClick={play}>
                    {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    <M>{"a \\to b"}</M>
                  </Button>
                </>
              )}
            </div>

            {/* What the numbers say */}
            <div className="space-y-3 border-t border-border bg-surface-container-low p-4 sm:p-5 lg:border-l lg:border-t-0">
              <p className="font-serif text-[1.05rem] leading-relaxed"><Rich text={t.modes[mode].idea} /></p>

              {mode === "surface" && (
                <div className="space-y-1 text-[1.05rem]">
                  <M>{`R = [${num(r.a)},\\,${num(r.b)}]\\times[${num(r.c)},\\,${num(r.d)}]`}</M>
                  <div className="overflow-x-auto text-lg">
                    <BlockMath math={`V=\\iint_R f\\,dA = ${num(V, 3)}`} />
                  </div>
                </div>
              )}

              {mode === "boxes" && (
                <div className="space-y-2 text-[1.05rem]">
                  <Stat label={t.boxSum}>
                    <M color={SLICE}>{`\\sum_{i,j=1}^{${n}} f(x_i,y_j)\\,\\Delta x\\,\\Delta y = ${num(S, 3)}`}</M>
                  </Stat>
                  <Stat label={t.volume}><M>{`V = ${num(V, 3)}`}</M></Stat>
                  <Stat label={t.error}><M>{`|\\,\\text{S} - V\\,| = ${num(Math.abs(S - V), 4)}`}</M></Stat>
                  <div className="pt-1 text-sm text-on-surface-variant"><M>{`${n}\\times${n} = ${n * n}`}</M></div>
                </div>
              )}

              {mode === "slices" && (
                <div className="space-y-2 text-[1.05rem]">
                  <Stat label={t.sliceArea}>
                    <M color={SLICE}>{`A(${num(xs)}) = \\int_{${num(r.c)}}^{${num(r.d)}} f(${num(xs)},y)\\,dy = ${num(A, 3)}`}</M>
                  </Stat>
                  <Stat label={t.sweptVolume}>
                    <M>{`\\int_{${num(r.a)}}^{${num(xs)}} A(x)\\,dx = ${num(swept, 3)}\\;/\\;${num(V, 3)}`}</M>
                  </Stat>
                  <div className="overflow-hidden rounded-2xl border border-border bg-surface-container-lowest">
                    <Mafs
                      height={170}
                      pan={false}
                      preserveAspectRatio={false}
                      viewBox={{ x: [r.a, r.b], y: [0, maxA * 1.15], padding: 0.15 }}
                      onClick={([px]) => { stop(); setX0(clamp(px, r.a, r.b)); }}
                    >
                      <Grid view={{ x: [r.a, r.b], y: [0, maxA * 1.15] }} />
                      <Polygon
                        points={[[r.a, 0], ...table.filter(([x]) => x <= xs), [xs, sliceArea(f, xs, r)], [xs, 0]]}
                        color={SLICE} fillOpacity={0.25} weight={0}
                      />
                      <Polyline points={table} color={SLICE} weight={3} />
                      <Line.Segment point1={[xs, 0]} point2={[xs, A]} color={SLICE} style="dashed" />
                      <Point x={xs} y={A} color={SLICE} />
                    </Mafs>
                  </div>
                  <p className="text-sm text-on-surface-variant"><M>{"y = A(x)"}</M></p>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
      <span className="w-36 shrink-0 text-sm text-on-surface-variant">{label}</span>
      <span className="min-w-0 overflow-x-auto overflow-y-hidden py-1">{children}</span>
    </div>
  );
}

/** "x from a to b" with two editable numbers. */
function RangeRow({ name, lo, hi, loName, hiName, onLo, onHi }: {
  name: string; lo: number; hi: number; loName: string; hiName: string; onLo: (v: number) => void; onHi: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <span className="w-5 text-[1.05rem]"><M>{name}</M></span>
      <span className="text-sm text-on-surface-variant"><M>{loName}</M></span>
      <NumberField value={lo} onChange={onLo} min={DOMAIN.min} max={DOMAIN.max} step={0.25} compact />
      <span className="text-sm text-on-surface-variant"><M>{hiName}</M></span>
      <NumberField value={hi} onChange={onHi} min={DOMAIN.min} max={DOMAIN.max} step={0.25} compact />
    </div>
  );
}
