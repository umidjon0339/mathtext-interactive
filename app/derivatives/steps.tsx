"use client";

import { useRef, useState } from "react";
import { Line, Mafs, MovablePoint, Plot, Point, Polygon, Text } from "mafs";
import { compile, derivative, parse, simplify } from "mathjs";
import { Pause, Play } from "lucide-react";
import { Rich, useT } from "./i18n";
import {
  Button, C, Chips, Corner, FnChips, GraphCard, Grid, LegendItem, M, Readout, Row, Toggle, Var, ZoomTools,
  clamp, num, onCurve, presetById, useAnimation, useGraphHeight, useSmallScreen, useZoom, type Range, type V2,
} from "./ui";

/**
 * Click-to-move for a graph. Ignores the click that ends a drag
 * (pointer moved) and clicks that start on a draggable point.
 */
function useTap(handler: (p: V2) => void) {
  const down = useRef<[number, number] | null>(null);
  return {
    wrap: { onPointerDownCapture: (e: React.PointerEvent) => { down.current = [e.clientX, e.clientY]; } },
    onClick: (p: V2, e: MouseEvent) => {
      const d = down.current;
      if (!d || Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 5) return;
      if ((e.target as Element).closest?.(".mafs-movable-point")) return;
      handler(p);
    },
  };
}

/* ------------------------------------------------------------------ */
/* 1. Zoom in: every smooth curve looks straight up close              */
/* ------------------------------------------------------------------ */

const zf = (x: number) => Math.sin(2 * x) + 0.4 * x;
const zdf = (x: number) => 2 * Math.cos(2 * x) + 0.4;

export function ZoomStep() {
  const t = useT();
  const [x0, setX0] = useState(0.4);
  const [zoom, setZoom] = useState(1);
  const [showTangent, setShowTangent] = useState(false);
  const { run, stop, running } = useAnimation();
  const height = useGraphHeight(360, 300);
  const small = useSmallScreen();

  const w = 3 / zoom;
  const y0 = zf(x0);
  const view = { x: [x0 - w, x0 + w] as Range, y: [y0 - w, y0 + w] as Range };
  const visibleSlope = (zf(x0 + w) - zf(x0 - w)) / (2 * w);
  const zoomLabel = zoom < 10 ? zoom.toFixed(1) : Math.round(zoom);

  const animateTo = (target: number, ms: number) => {
    const a = Math.log10(zoom), b = Math.log10(target);
    run(ms, (p) => setZoom(10 ** (a + (b - a) * p)), (p) => p * p * (3 - 2 * p));
  };

  return (
    <GraphCard
      legend={
        <>
          <LegendItem color={C.f}><M>{"f(x)"}</M></LegendItem>
          {showTangent && <LegendItem color={C.tan} dashed>{t.tangent}</LegendItem>}
        </>
      }
      controls={
        <>
          <Var name={t.s1.zoom} value={zoom} onChange={(v) => { stop(); setZoom(v); }} min={1} max={1000} log digits={0} />
          <Var name={<M>x</M>} value={x0} onChange={setX0} min={-2.5} max={2.5} />
          <Row>
            <Button primary onClick={() => (running ? stop() : animateTo(zoom > 500 ? 1 : 1000, 2600))}>
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              {zoom > 500 ? t.zoomOut : t.zoomIn}
            </Button>
            <Toggle on={showTangent} onChange={setShowTangent} color={C.tan}>{t.tangent}</Toggle>
          </Row>
        </>
      }
      readout={
        <Readout>
          <span>{t.s1.visible} <M>{`\\approx ${num(visibleSlope, 3)}`}</M></span>
          {zoom >= 100 && (
            <span className="text-on-surface-variant">
              {t.s1.straight} <M color={C.df}>{`f'(${num(x0)}) = ${num(zdf(x0), 3)}`}</M>
            </span>
          )}
        </Readout>
      }
    >
      <Corner>×{zoomLabel}</Corner>
      <Mafs height={height} pan={false} viewBox={{ ...view, padding: 0 }}>
        <Grid view={view} labels={false} equal />
        {showTangent && <Line.PointSlope point={[x0, y0]} slope={zdf(x0)} color={C.tan} style="dashed" />}
        <Plot.OfX y={zf} color={C.f} weight={3.5} />
        <Point x={x0} y={y0} color={C.f} />
      </Mafs>

      {/* Overview: where the zoom window is on the whole curve */}
      <div className="pointer-events-none absolute bottom-3 right-3 overflow-hidden rounded-xl border border-border bg-surface-container-lowest/90 shadow-sm">
        <Mafs width={small ? 104 : 150} height={small ? 66 : 96} pan={false} preserveAspectRatio={false} viewBox={{ x: [-3, 3], y: [-2.4, 2.4], padding: 0 }}>
          <Plot.OfX y={zf} color={C.f} weight={1.5} />
          <Polygon
            points={[[x0 - w, y0 - w], [x0 + w, y0 - w], [x0 + w, y0 + w], [x0 - w, y0 + w]]}
            color={C.df} fillOpacity={0.15} weight={1.5}
          />
          <Point x={x0} y={y0} color={C.df} />
        </Mafs>
      </div>
    </GraphCard>
  );
}

/* ------------------------------------------------------------------ */
/* 2. Secant → tangent: shrink h                                        */
/* ------------------------------------------------------------------ */

const nonzero = (h: number) => (Math.abs(h) < 0.001 ? (h < 0 ? -0.001 : 0.001) : h);

export function SecantStep() {
  const t = useT();
  const [fid, setFid] = useState("sq");
  const fn = presetById(fid);
  const [x, setX] = useState(0.8);
  const [h, setH] = useState(1.4);
  const [showTangent, setShowTangent] = useState(true);
  const { run, stop, running } = useAnimation();
  const height = useGraphHeight(400, 320);

  const [xmin, xmax] = fn.view.x;
  const xq = x + h;
  const P: V2 = [x, fn.f(x)];
  const Q: V2 = [xq, fn.f(xq)];
  const dy = Q[1] - P[1];
  const secant = dy / h;
  const zoom = useZoom(fn.view, P);
  const big = Math.abs(h) > 0.25 * zoom.k;
  const tap = useTap(([px]) => { stop(); setX(clamp(px, xmin, xmax)); });

  const shrink = () => {
    const h0 = h;
    run(2600, (p) => setH(nonzero(h0 * (0.001 / Math.abs(h0)) ** p)), (p) => p);
  };

  return (
    <div className="space-y-4">
      <FnChips value={fid} onChange={(id) => { stop(); setFid(id); setX(0.8); setH(1.4); zoom.reset(); }} />
      <GraphCard
        legend={
          <>
            <LegendItem color={C.f}><M>{`f(x)=${fn.tex}`}</M></LegendItem>
            <LegendItem color={C.df}>{t.secant} PQ</LegendItem>
            {showTangent && <LegendItem color={C.tan} dashed>{t.tangent}</LegendItem>}
          </>
        }
        tools={<ZoomTools zoom={zoom} />}
        controls={
          <>
            <Var name={<M>x</M>} value={x} onChange={(v) => { stop(); setX(v); }} min={xmin} max={xmax} />
            <Var name={<M>h</M>} value={h} onChange={(v) => { stop(); setH(nonzero(v)); }} min={-2} max={2} step={0.01} digits={3} color={C.df} />
            <Row>
              <Button primary onClick={running ? stop : shrink}>
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                <M>{"h \\to 0"}</M>
              </Button>
              <Button onClick={() => { stop(); setH(1.4); }}>{t.reset}</Button>
              <Toggle on={showTangent} onChange={setShowTangent} color={C.tan}>{t.tangent}</Toggle>
            </Row>
          </>
        }
        readout={
          <div className="space-y-2 text-[1.05rem]">
            <div className="flex flex-wrap items-center gap-x-2" style={{ color: C.df }}>
              <span className="w-24 text-sm text-on-surface-variant">{t.secant}</span>
              <M>{`\\frac{f(x+h)-f(x)}{h} = \\frac{${num(Q[1], 3)} - ${num(P[1], 3)}}{${num(h, 3)}} = ${num(secant, 3)}`}</M>
            </div>
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="w-24 text-sm text-on-surface-variant">{t.tangent}</span>
              <M>{`f'(${num(x)}) = ${num(fn.df(x), 3)}`}</M>
            </div>
          </div>
        }
      >
        <div {...tap.wrap}>
          <Mafs height={height} pan={false} viewBox={{ ...zoom.view, padding: 0.2 }} onClick={tap.onClick}>
            <Grid view={zoom.view} equal />
            <Plot.OfX y={fn.f} color={C.f} weight={3.5} />
            {showTangent && <Line.PointSlope point={P} slope={fn.df(x)} color={C.tan} style="dashed" />}
            <Line.ThroughPoints point1={P} point2={Q} color={C.df} weight={2.5} />
            {big && (
              <>
                <Line.Segment point1={P} point2={[xq, P[1]]} color={C.muted} style="dashed" />
                <Line.Segment point1={[xq, P[1]]} point2={Q} color={C.muted} style="dashed" />
                <Text x={(x + xq) / 2} y={P[1]} attach={dy > 0 ? "s" : "n"} attachDistance={10} size={15} color={C.muted}>{`h = ${h.toFixed(2)}`}</Text>
                <Text x={xq} y={(P[1] + Q[1]) / 2} attach={h > 0 ? "e" : "w"} attachDistance={10} size={15} color={C.muted}>{`Δy = ${dy.toFixed(2)}`}</Text>
              </>
            )}
            <Text x={Q[0]} y={Q[1]} attach={h > 0 ? "se" : "sw"} attachDistance={16} size={16} color={C.df}>Q</Text>
            <Text x={P[0]} y={P[1]} attach={h > 0 ? "nw" : "ne"} attachDistance={16} size={16} color={C.f}>P</Text>
            <MovablePoint point={Q} color={C.df} onMove={([qx]) => { stop(); setH(nonzero(clamp(qx, xmin, xmax) - x)); }} constrain={onCurve(fn.f)} />
            <MovablePoint point={P} color={C.f} onMove={([px]) => { stop(); setX(clamp(px, xmin, xmax)); }} constrain={onCurve(fn.f)} />
          </Mafs>
        </div>
      </GraphCard>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. Build the graph of f′ by moving along f                           */
/* ------------------------------------------------------------------ */

export function BuildStep() {
  const t = useT();
  const [fid, setFid] = useState("cube");
  const fn = presetById(fid);
  const startOf = (v: Range) => v[0] + 0.15 * (v[1] - v[0]);
  const start = startOf(fn.view.x);
  const [x, setX] = useState(start);
  const [seen, setSeen] = useState<Range>([start, start]);
  const [reveal, setReveal] = useState(false);
  const { run, stop, running } = useAnimation();
  const topH = useGraphHeight(280, 230);
  const botH = useGraphHeight(220, 190);
  const [xmin, xmax] = fn.view.x;

  const moveTo = (nx: number) => {
    const v = clamp(nx, xmin, xmax);
    setX(v);
    setSeen(([lo, hi]) => [Math.min(lo, v), Math.max(hi, v)]);
  };
  const tap = useTap(([px]) => { stop(); moveTo(px); });

  const reset = (id: string) => {
    stop();
    const s = startOf(presetById(id).view.x);
    setFid(id); setX(s); setSeen([s, s]); setReveal(false);
  };

  const play = () => {
    const from = x > xmax - 0.05 ? xmin : x;
    run(Math.max(600, 5000 * ((xmax - from) / (xmax - xmin))), (p) => moveTo(from + (xmax - from) * p), (p) => p);
  };

  const slope = fn.df(x);
  const topView = { x: fn.view.x, y: fn.view.y };
  const botView = { x: fn.view.x, y: fn.dview };

  return (
    <div className="space-y-4">
      <FnChips value={fid} onChange={reset} />
      <GraphCard
        legend={
          <>
            <LegendItem color={C.f}><M>{`f(x)=${fn.tex}`}</M></LegendItem>
            <LegendItem color={C.tan}>{t.tangent}</LegendItem>
            <LegendItem color={C.df}><Rich text={t.s3.slopeOfF} /></LegendItem>
          </>
        }
        controls={
          <>
            <Var name={<M>x</M>} value={x} onChange={(v) => { stop(); moveTo(v); }} min={xmin} max={xmax} />
            <Row>
              <Button primary onClick={running ? stop : play}>
                {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {running ? t.pause : t.play}
              </Button>
              <Button onClick={() => reset(fid)}>{t.reset}</Button>
              <Toggle on={reveal} onChange={setReveal} color={C.df}><Rich text={t.s3.showFull} /></Toggle>
            </Row>
          </>
        }
        readout={
          <Readout>
            <M>{`x = ${num(x)}`}</M>
            <span><span className="text-sm text-on-surface-variant">{t.slope}</span> <M color={C.df}>{`f'(x) = ${num(slope)}`}</M></span>
            {reveal && <M color={C.df}>{`f'(x) = ${fn.dtex}`}</M>}
          </Readout>
        }
      >
        <div {...tap.wrap}>
          <Corner><M>{"y = f(x)"}</M></Corner>
          <Mafs height={topH} pan={false} preserveAspectRatio={false} viewBox={{ ...topView, padding: 0.25 }} onClick={tap.onClick}>
            <Grid view={topView} />
            <Line.Segment point1={[x, fn.view.y[0] - 1]} point2={[x, fn.view.y[1] + 1]} color={C.muted} style="dashed" opacity={0.6} />
            <Plot.OfX y={fn.f} color={C.f} weight={3.5} />
            <Line.PointSlope point={[x, fn.f(x)]} slope={slope} color={C.tan} />
            <MovablePoint point={[x, fn.f(x)]} color={C.f} onMove={([px]) => { stop(); moveTo(px); }} constrain={onCurve(fn.f)} />
          </Mafs>
          <div className="relative border-t border-border">
            <Corner><M>{"y = f'(x)"}</M></Corner>
            <Mafs height={botH} pan={false} preserveAspectRatio={false} viewBox={{ ...botView, padding: 0.25 }} onClick={tap.onClick}>
              <Grid view={botView} />
              <Line.Segment point1={[x, fn.dview[0] - 1]} point2={[x, fn.dview[1] + 1]} color={C.muted} style="dashed" opacity={0.6} />
              {reveal && <Plot.OfX y={fn.df} color={C.df} opacity={0.35} style="dashed" />}
              <Plot.OfX y={fn.df} domain={seen} color={C.df} weight={3.5} />
              <Line.Segment point1={[x, 0]} point2={[x, slope]} color={C.df} weight={3} opacity={0.45} />
              <Point x={x} y={slope} color={C.df} />
              <Text x={x} y={slope} attach={slope >= 0 ? "ne" : "se"} attachDistance={12} size={14} color={C.df}>{slope.toFixed(2)}</Text>
            </Mafs>
          </div>
        </div>
      </GraphCard>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. Find where the slope is zero                                      */
/* ------------------------------------------------------------------ */

interface FlatCurve { id: string; tex: string; f: (x: number) => number; df: (x: number) => number; zeros: number[]; view: { x: Range; y: Range } }

const FLAT: FlatCurve[] = [
  {
    id: "quartic", tex: "\\tfrac{x^4}{4}-\\tfrac{x^3}{3}-x^2",
    f: (x) => x ** 4 / 4 - x ** 3 / 3 - x * x, df: (x) => x ** 3 - x * x - 2 * x,
    zeros: [-1, 0, 2], view: { x: [-2, 3], y: [-3.5, 2] },
  },
  {
    id: "cubic", tex: "x^3-3x",
    f: (x) => x ** 3 - 3 * x, df: (x) => 3 * x * x - 3,
    zeros: [-1, 1], view: { x: [-2.4, 2.4], y: [-4, 4] },
  },
  {
    id: "sin", tex: "\\sin x",
    f: Math.sin, df: Math.cos,
    zeros: [Math.PI / 2, (3 * Math.PI) / 2, (5 * Math.PI) / 2], view: { x: [0, 8.6], y: [-1.6, 1.6] },
  },
];

export function FlatStep() {
  const t = useT();
  const [cid, setCid] = useState("quartic");
  const cv = FLAT.find((c) => c.id === cid) ?? FLAT[0];
  const [x, setX] = useState(cv.view.x[0] + 0.2);
  const [found, setFound] = useState<number[]>([]);
  const height = useGraphHeight(380, 300);
  const done = found.length === cv.zeros.length;
  const [xmin, xmax] = cv.view.x;

  const move = (px: number) => {
    const v = clamp(px, xmin, xmax);
    const z = cv.zeros.find((z) => Math.abs(v - z) < (xmax - xmin) * 0.018);
    if (z === undefined) return setX(v);
    setX(z);
    setFound((f) => (f.includes(z) ? f : [...f, z]));
  };
  const tap = useTap(([px]) => move(px));
  const choose = (id: string) => {
    const c = FLAT.find((c) => c.id === id) ?? FLAT[0];
    setCid(id); setX(c.view.x[0] + 0.2); setFound([]);
  };

  const s = cv.zeros.includes(x) ? 0 : cv.df(x);
  const color = s === 0 ? C.tan : s > 0 ? C.up : C.down;
  const word = s === 0 ? t.flat : s > 0 ? t.rising : t.falling;
  const edges = [xmin, ...cv.zeros, xmax];

  return (
    <div className="space-y-4">
      <Chips options={FLAT.map((c) => ({ id: c.id, label: <M>{c.tex}</M> }))} value={cid} onChange={choose} />
      <GraphCard
        legend={
          done ? (
            <>
              <LegendItem color={C.up}><Rich text={t.s4.up} /></LegendItem>
              <LegendItem color={C.down}><Rich text={t.s4.down} /></LegendItem>
            </>
          ) : (
            <>
              <LegendItem color={C.f}><M>{`f(x)=${cv.tex}`}</M></LegendItem>
              <LegendItem color={color}>{t.tangent}</LegendItem>
            </>
          )
        }
        tools={
          <span className="flex items-center gap-1.5 pr-1 text-sm text-on-surface-variant">
            {cv.zeros.map((z) => (
              <span key={z} className="h-2.5 w-2.5 rounded-full border" style={{ borderColor: C.tan, background: found.includes(z) ? C.tan : "transparent" }} />
            ))}
            <span className="ml-1">{found.length}/{cv.zeros.length} {t.s4.found}</span>
          </span>
        }
        controls={
          <>
            <Var name={<M>x</M>} value={x} onChange={move} min={xmin} max={xmax} color={color} />
            {done && (
              <Row>
                <span className="text-on-surface-variant">{t.s4.done}</span>
                <Button onClick={() => choose(cid)}>{t.s4.again}</Button>
              </Row>
            )}
          </>
        }
        readout={
          <Readout>
            <M color={color}>{`f'(${num(x)}) = ${num(s)}`}</M>
            <span className="rounded-full px-2.5 py-0.5 text-sm font-medium" style={{ color, background: "var(--color-surface-container)" }}>{word}</span>
          </Readout>
        }
      >
        <div {...tap.wrap}>
          <Mafs height={height} pan={false} preserveAspectRatio={false} viewBox={{ ...cv.view, padding: 0.2 }} onClick={tap.onClick}>
            <Grid view={cv.view} />
            {done
              ? edges.slice(1).map((b, i) => {
                  const a = edges[i];
                  return <Plot.OfX key={a} y={cv.f} domain={[a, b]} weight={3.5} color={cv.df((a + b) / 2) > 0 ? C.up : C.down} />;
                })
              : <Plot.OfX y={cv.f} color={C.f} weight={3.5} />}
            {found.map((z) => (
              <Line.Segment key={z} point1={[z - 0.4, cv.f(z)]} point2={[z + 0.4, cv.f(z)]} color={C.tan} weight={2.5} />
            ))}
            <Line.PointSlope point={[x, cv.f(x)]} slope={s} color={color} weight={2} opacity={0.85} />
            <MovablePoint point={[x, cv.f(x)]} color={color} onMove={([px]) => move(px)} constrain={onCurve(cv.f)} />
          </Mafs>
        </div>
      </GraphCard>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. Why (x²)′ = 2x — a growing square                                 */
/* ------------------------------------------------------------------ */

export function SquareStep() {
  const t = useT();
  const [s, setS] = useState(2);
  const [d, setD] = useState(0.6);
  const { run, stop, running } = useAnimation();
  const height = useGraphHeight(380, 300);

  const dA = 2 * s * d + d * d;
  const diag = (lo: number, hi: number) => ([px, py]: V2): V2 => {
    const v = clamp((px + py) / 2, lo, hi);
    return [v, v];
  };
  const label = (x: number, y: number, tex: string, show = true) =>
    show ? <Text x={x} y={y} size={15} color={C.tan}>{tex}</Text> : null;
  const swatch = (color: string, op: number) => (
    <span className="inline-block h-3.5 w-3.5 rounded-[4px] border" style={{ borderColor: color, background: `color-mix(in srgb, ${color} ${op}%, transparent)` }} />
  );

  return (
    <GraphCard
      legend={
        <>
          <span className="inline-flex items-center gap-1.5 text-sm">{swatch(C.f, 25)}<M>{"x^2"}</M></span>
          <span className="inline-flex items-center gap-1.5 text-sm">{swatch(C.df, 35)}<M>{"2x\\,dx"}</M></span>
          <span className="inline-flex items-center gap-1.5 text-sm">{swatch(C.down, 50)}<M>{"dx^2"}</M></span>
        </>
      }
      controls={
        <>
          <Var name={<M>x</M>} value={s} onChange={(v) => { stop(); setS(v); }} min={0.5} max={3.4} />
          <Var name={<M>dx</M>} value={d} onChange={(v) => { stop(); setD(v); }} min={0} max={1.2} step={0.01} digits={3} color={C.df} />
          <Row>
            <Button primary onClick={() => { if (running) return stop(); const d0 = d > 0.005 ? d : 0.8; run(2200, (p) => setD(d0 * (1 - p))); }}>
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <M>{"dx \\to 0"}</M>
            </Button>
            <Button onClick={() => { stop(); setD(0.6); }}>{t.reset}</Button>
          </Row>
        </>
      }
      readout={
        <div className="space-y-2 text-[1.05rem]">
          <div className="flex flex-wrap items-center gap-x-1.5">
            <M>{"\\Delta A ="}</M>
            <M color={C.df}>{`2\\cdot${num(s)}\\cdot${num(d, 3)}`}</M>
            <M>+</M>
            <M color={C.down}>{`${num(d, 3)}^2`}</M>
            <M>{`= ${num(dA, 3)}`}</M>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <M>{`\\frac{\\Delta A}{dx} = 2x + dx = ${d > 0 ? num(dA / d, 3) : num(2 * s, 3)}`}</M>
            <M color={C.df}>{`2x = ${num(2 * s, 3)}`}</M>
          </div>
          {d < 0.01 && <p className="text-sm text-on-surface-variant"><Rich text={t.s5.corner} /></p>}
        </div>
      }
    >
      <Mafs height={height} pan={false} viewBox={{ x: [-0.6, 4.8], y: [-0.7, 4.8], padding: 0 }}>
        <Grid view={{ x: [-0.6, 4.8], y: [-0.7, 4.8] }} labels={false} equal />
        <Polygon points={[[0, 0], [s, 0], [s, s], [0, s]]} color={C.f} fillOpacity={0.22} />
        <Polygon points={[[s, 0], [s + d, 0], [s + d, s], [s, s]]} color={C.df} fillOpacity={0.32} />
        <Polygon points={[[0, s], [s, s], [s, s + d], [0, s + d]]} color={C.df} fillOpacity={0.32} />
        <Polygon points={[[s, s], [s + d, s], [s + d, s + d], [s, s + d]]} color={C.down} fillOpacity={0.5} />
        {label(s / 2, s / 2, "x²")}
        {label(s + d / 2, s / 2, "x·dx", d > 0.45)}
        {label(s / 2, s + d / 2, "x·dx", d > 0.3)}
        <Text x={s / 2} y={-0.3} size={15} color={C.f}>{`x = ${s.toFixed(2)}`}</Text>
        {d > 0.25 && <Text x={s + d / 2} y={-0.3} size={15} color={C.df}>dx</Text>}
        <Text x={-0.3} y={s / 2} size={15} color={C.f}>x</Text>
        <MovablePoint point={[s + d, s + d]} color={C.df} onMove={([v]) => { stop(); setD(clamp(v - s, 0, 1.2)); }} constrain={diag(s, s + 1.2)} />
        <MovablePoint point={[s, s]} color={C.f} onMove={([v]) => { stop(); setS(v); }} constrain={diag(0.5, 3.4)} />
      </Mafs>
    </GraphCard>
  );
}

/* ------------------------------------------------------------------ */
/* 6. Playground: any function                                         */
/* ------------------------------------------------------------------ */

const EXAMPLES = ["x^2", "x^3 - 3x", "sin(x)", "e^x", "1/x", "sqrt(x)", "ln(x)", "x*sin(x)"];

interface Parsed { f: (x: number) => number; df: (x: number) => number; tex: string; dtex: string | null }

function safe(fn: (x: number) => unknown) {
  return (x: number) => {
    try {
      const v = fn(x);
      return typeof v === "number" ? v : NaN;
    } catch {
      return NaN;
    }
  };
}

/** mathjs LaTeX → textbook style: 3x instead of "3 x" or "3·x". */
const texTidy = (s: string) => s.replace(/~/g, "").replace(/(\d)\s*\\cdot\s*(?=\{?\s*[a-z\\(])/g, "$1");

function parseFn(input: string): Parsed | null {
  const src = input.replace(/\bln\s*\(/g, "log(");
  try {
    const node = parse(src);
    const code = node.compile();
    const f = safe((x) => code.evaluate({ x }));
    // Reject input that never evaluates (unknown names, etc.)
    if (![-2, -0.5, 0.5, 1, 2, 3].some((v) => Number.isFinite(f(v)))) return null;
    const tex = texTidy(node.toTex({ implicit: "hide", parenthesis: "auto" }));
    try {
      let d = derivative(node, "x");
      try { d = simplify(d); } catch { /* keep unsimplified */ }
      const dcode = compile(d.toString());
      const raw = safe((x) => dcode.evaluate({ x }));
      // f′ only exists where f does (e.g. ln x has no slope at x < 0).
      const df = (x: number) => (Number.isFinite(f(x)) ? raw(x) : NaN);
      return { f, df, tex, dtex: texTidy(d.toTex({ implicit: "hide", parenthesis: "auto" })) };
    } catch {
      return { f, df: (x) => (f(x + 1e-5) - f(x - 1e-5)) / 2e-5, tex, dtex: null };
    }
  } catch {
    return null;
  }
}

const PLAY_VIEW = { x: [-5, 5] as Range, y: [-4, 4] as Range };

export function PlaygroundStep() {
  const t = useT();
  const [input, setInput] = useState("x^3 - 3x");
  const [fn, setFn] = useState<Parsed>(() => parseFn("x^3 - 3x")!);
  const [valid, setValid] = useState(true);
  const [x, setX] = useState(1.5);
  const [showDf, setShowDf] = useState(true);
  const [showTangent, setShowTangent] = useState(true);
  const height = useGraphHeight(420, 320);

  // Keep drawing the last function that parsed while the user is mid-typing.
  const change = (v: string) => {
    setInput(v);
    const p = parseFn(v);
    setValid(p !== null);
    if (p) setFn(p);
  };

  // Keep the point on a part of the curve that exists.
  const px = Number.isFinite(fn.f(x)) ? x : [1, 0.5, 2, -1, 3].find((v) => Number.isFinite(fn.f(v)));
  const P: V2 | undefined = px === undefined ? undefined : [px, fn.f(px)];
  const slope = px === undefined ? NaN : fn.df(px);
  const zoom = useZoom(PLAY_VIEW, P);
  const tap = useTap(([nx]) => { if (Number.isFinite(fn.f(nx))) setX(nx); });

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <label className="flex items-center gap-3 rounded-2xl border border-border bg-surface-container-lowest px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] focus-within:border-on-surface">
          <M color={C.f}>{"f(x) ="}</M>
          <input
            value={input}
            onChange={(e) => change(e.target.value)}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="min-w-0 flex-1 bg-transparent font-mono text-lg outline-none"
            aria-label="f(x)"
          />
        </label>
        {!valid && <p className="text-sm text-error">{t.s6.error}</p>}
        <Chips options={EXAMPLES.map((e) => ({ id: e, label: <span className="font-mono">{e}</span> }))} value={input} onChange={change} />
      </div>

      <GraphCard
        legend={
          <>
            <LegendItem color={C.f}><M>{"f(x)"}</M></LegendItem>
            {showDf && <LegendItem color={C.df}><M>{"f'(x)"}</M></LegendItem>}
            {showTangent && <LegendItem color={C.tan}>{t.tangent}</LegendItem>}
          </>
        }
        tools={<ZoomTools zoom={zoom} />}
        controls={
          <>
            <Var name={<M>x</M>} value={px ?? x} onChange={(v) => { if (Number.isFinite(fn.f(v))) setX(v); }} min={-8} max={8} />
            <Row>
              <Toggle on={showDf} onChange={setShowDf} color={C.df}><M>{"f'(x)"}</M></Toggle>
              <Toggle on={showTangent} onChange={setShowTangent} color={C.tan}>{t.tangent}</Toggle>
            </Row>
          </>
        }
        readout={
          <div className="space-y-1.5 text-[1.05rem]">
            <div className="overflow-x-auto"><M color={C.f}>{`f(x) = ${fn.tex}`}</M></div>
            <div className="overflow-x-auto">
              {fn.dtex ? <M color={C.df}>{`f'(x) = ${fn.dtex}`}</M> : <span className="text-sm text-on-surface-variant">{"f′(x) — " + t.s6.numeric}</span>}
            </div>
            {px !== undefined && <div><M>{`f'(${num(px)}) = ${num(slope, 3)}`}</M></div>}
          </div>
        }
      >
        <div {...tap.wrap}>
          <Mafs height={height} pan={false} viewBox={zoom.view} onClick={tap.onClick}>
            <Grid view={zoom.view} equal />
            {showDf && <Plot.OfX y={fn.df} color={C.df} weight={2.5} />}
            <Plot.OfX y={fn.f} color={C.f} weight={3.5} />
            {P && Number.isFinite(slope) && (
              <>
                {showTangent && <Line.PointSlope point={P} slope={slope} color={C.tan} />}
                {showDf && (
                  <>
                    <Line.Segment point1={P} point2={[P[0], slope]} color={C.muted} style="dashed" />
                    <Point x={P[0]} y={slope} color={C.df} />
                  </>
                )}
              </>
            )}
            {P && (
              <MovablePoint
                point={P}
                color={C.f}
                onMove={([nx]) => setX(nx)}
                constrain={([nx]: V2): V2 => (Number.isFinite(fn.f(nx)) ? [nx, fn.f(nx)] : P)}
              />
            )}
          </Mafs>
        </div>
      </GraphCard>
    </div>
  );
}
