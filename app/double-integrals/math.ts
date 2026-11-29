export type F2 = (x: number, y: number) => number;

export interface Surface {
  id: string;
  tex: string;
  f: F2;
}

/** The square the surfaces are drawn over. */
export const DOMAIN = { min: -2.5, max: 2.5 };
/** Heights are colored from 0 (low) to this value (high). */
export const Z_TOP = 4.2;

export const SURFACES: Surface[] = [
  { id: "dome", tex: "4-\\tfrac{x^2+y^2}{4}", f: (x, y) => 4 - (x * x + y * y) / 4 },
  { id: "hill", tex: "\\tfrac12+3e^{-(x^2+y^2)/2}", f: (x, y) => 0.5 + 3 * Math.exp(-(x * x + y * y) / 2) },
  { id: "waves", tex: "2+\\sin x\\cos y", f: (x, y) => 2 + Math.sin(x) * Math.cos(y) },
  { id: "plane", tex: "2+\\tfrac{x+y}{3}", f: (x, y) => 2 + (x + y) / 3 },
  { id: "saddle", tex: "2+\\tfrac{x^2-y^2}{4}", f: (x, y) => 2 + (x * x - y * y) / 4 },
];

export interface Region { a: number; b: number; c: number; d: number }

/** ∫ g over [lo, hi] by Simpson's rule (n even). */
export function simpson(g: (t: number) => number, lo: number, hi: number, n = 60) {
  const h = (hi - lo) / n;
  let s = g(lo) + g(hi);
  for (let i = 1; i < n; i++) s += (i % 2 ? 4 : 2) * g(lo + i * h);
  return (s * h) / 3;
}

/** A(x) = ∫_c^d f(x, y) dy — area of the slice at x. */
export const sliceArea = (f: F2, x: number, r: Region) => simpson((y) => f(x, y), r.c, r.d);

/** V = ∬_R f dA = ∫_a^b A(x) dx. */
export const volume = (f: F2, r: Region) => simpson((x) => sliceArea(f, x, r), r.a, r.b);

/** Midpoint Riemann sum with n × n boxes. */
export function boxSum(f: F2, r: Region, n: number) {
  const dx = (r.b - r.a) / n;
  const dy = (r.d - r.c) / n;
  let s = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += f(r.a + (i + 0.5) * dx, r.c + (j + 0.5) * dy);
  return s * dx * dy;
}

/* Height → color: blue (low) → teal → amber (high). */
const STOPS: [number, number, number][] = [
  [0.17, 0.37, 0.83],
  [0.12, 0.71, 0.66],
  [0.96, 0.75, 0.29],
];

export function heightColor(z: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, z / Z_TOP)) * (STOPS.length - 1);
  const i = Math.min(STOPS.length - 2, Math.floor(t));
  const k = t - i;
  const [p, q] = [STOPS[i], STOPS[i + 1]];
  return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
}
