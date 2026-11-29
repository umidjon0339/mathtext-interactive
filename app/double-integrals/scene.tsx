"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { DOMAIN, heightColor, type F2, type Region } from "./math";

export type Mode = "surface" | "boxes" | "slices";
export interface CameraApi { zoom: (k: number) => void; reset: () => void }

const CAM: [number, number, number] = [7.3, -8.2, 5.9];
const TARGET: [number, number, number] = [0, 0, 1.55];
const SLICE = "#e0620d";

/* ---------------- helpers ---------------- */

function useIsDark() {
  return useSyncExternalStore(
    (cb) => {
      const mo = new MutationObserver(cb);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => mo.disconnect();
    },
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
}

const tmp = new THREE.Color();
/** Height color as linear RGB (what three.js expects in buffers). */
function linearColor(z: number, shade = 1): [number, number, number] {
  const [r, g, b] = heightColor(z);
  tmp.setRGB(r * shade, g * shade, b * shade, THREE.SRGBColorSpace);
  return [tmp.r, tmp.g, tmp.b];
}

/** Free a geometry's GPU memory when it is replaced or unmounted. */
function useDispose(geo: THREE.BufferGeometry) {
  useEffect(() => () => geo.dispose(), [geo]);
}

/** Grid mesh of z = f(x, y) over a rectangle, colored by height. */
function surfaceGeometry(f: F2, x0: number, x1: number, y0: number, y1: number, nx: number, ny: number) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= ny; j++) {
      const x = x0 + ((x1 - x0) * i) / nx, y = y0 + ((y1 - y0) * j) / ny, z = f(x, y);
      pos.push(x, y, z);
      col.push(...linearColor(z));
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const a = i * (ny + 1) + j, b = a + ny + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Vertical wall from the floor up to the surface along a path of (x, y) points. */
function wallGeometry(f: F2, path: [number, number][]) {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  path.forEach(([x, y], k) => {
    const z = f(x, y);
    pos.push(x, y, 0, x, y, z);
    col.push(...linearColor(z, 0.62), ...linearColor(z, 0.9));
    if (k > 0) {
      const a = 2 * (k - 1);
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const line = (from: [number, number], to: [number, number], n = 40): [number, number][] =>
  Array.from({ length: n + 1 }, (_, k) => [from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n]);

/* ---------------- scene parts ---------------- */

/** The solid between the floor rectangle and the surface. */
function Solid({ f, x0, x1, y0, y1 }: { f: F2; x0: number; x1: number; y0: number; y1: number }) {
  const top = useMemo(() => surfaceGeometry(f, x0, x1, y0, y1, 48, 48), [f, x0, x1, y0, y1]);
  const walls = useMemo(
    () => wallGeometry(f, [...line([x0, y0], [x1, y0]), ...line([x1, y0], [x1, y1]), ...line([x1, y1], [x0, y1]), ...line([x0, y1], [x0, y0])]),
    [f, x0, x1, y0, y1],
  );
  useDispose(top);
  useDispose(walls);
  return (
    <group>
      <mesh geometry={top}><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.55} metalness={0.05} /></mesh>
      <mesh geometry={walls}><meshStandardMaterial vertexColors side={THREE.DoubleSide} roughness={0.7} /></mesh>
    </group>
  );
}

/** The whole surface as faint glass with contour-like grid lines, for context. */
function Ghost({ f, dark, opacity }: { f: F2; dark: boolean; opacity: number }) {
  const geo = useMemo(() => surfaceGeometry(f, DOMAIN.min, DOMAIN.max, DOMAIN.min, DOMAIN.max, 60, 60), [f]);
  const lines = useMemo(() => {
    const pts: number[] = [];
    const n = 60, step = 0.5;
    for (let v = DOMAIN.min; v <= DOMAIN.max + 1e-9; v += step) {
      for (let k = 0; k < n; k++) {
        const t0 = DOMAIN.min + ((DOMAIN.max - DOMAIN.min) * k) / n;
        const t1 = DOMAIN.min + ((DOMAIN.max - DOMAIN.min) * (k + 1)) / n;
        pts.push(v, t0, f(v, t0) + 0.004, v, t1, f(v, t1) + 0.004); // along y
        pts.push(t0, v, f(t0, v) + 0.004, t1, v, f(t1, v) + 0.004); // along x
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, [f]);
  useDispose(geo);
  useDispose(lines);
  return (
    <group>
      <mesh geometry={geo} renderOrder={2}>
        <meshStandardMaterial
          vertexColors transparent opacity={opacity} depthWrite={false} side={THREE.DoubleSide}
          polygonOffset polygonOffsetFactor={2} polygonOffsetUnits={2}
        />
      </mesh>
      <lineSegments geometry={lines} renderOrder={3}>
        <lineBasicMaterial color={dark ? "#ffffff" : "#1d1c1a"} transparent opacity={dark ? 0.16 : 0.14} depthWrite={false} />
      </lineSegments>
    </group>
  );
}

/** n × n Riemann boxes, height = f at each cell's midpoint. */
function Boxes({ f, r, n }: { f: F2; r: Region; n: number }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    const dx = (r.b - r.a) / n, dy = (r.d - r.c) / n;
    const gap = n > 1 ? 0.9 : 0.98;
    let k = 0;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const h = f(r.a + (i + 0.5) * dx, r.c + (j + 0.5) * dy);
        o.position.set(r.a + (i + 0.5) * dx, r.c + (j + 0.5) * dy, h / 2);
        o.scale.set(dx * gap, dy * gap, Math.max(Math.abs(h), 1e-3));
        o.updateMatrix();
        mesh.setMatrixAt(k, o.matrix);
        const [cr, cg, cb] = heightColor(h);
        mesh.setColorAt(k, c.setRGB(cr, cg, cb, THREE.SRGBColorSpace));
        k++;
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [f, r, n]);
  return (
    <instancedMesh key={n} ref={ref} args={[undefined, undefined, n * n]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial roughness={0.5} />
    </instancedMesh>
  );
}

/** Cross-section of the solid at x = x0. */
function Slice({ f, x0, r }: { f: F2; x0: number; r: Region }) {
  // A hair in front of the solid's cut face so the two never flicker.
  const xs = x0 + 0.012;
  const path = useMemo(() => line([xs, r.c], [xs, r.d], 60), [xs, r.c, r.d]);
  const geo = useMemo(() => {
    const pos: number[] = [], idx: number[] = [];
    path.forEach(([x, y], k) => {
      pos.push(x, y, 0, x, y, f(x, y));
      if (k > 0) { const a = 2 * (k - 1); idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [f, path]);
  useDispose(geo);
  const outline = useMemo(
    () => [[xs, r.c, 0] as const, ...path.map(([x, y]) => [x, y, f(x, y)] as const), [xs, r.d, 0] as const, [xs, r.c, 0] as const].map((p) => [...p] as [number, number, number]),
    [f, path, xs, r.c, r.d],
  );
  return (
    <group>
      <mesh geometry={geo} renderOrder={4}>
        <meshStandardMaterial color={SLICE} transparent opacity={0.82} side={THREE.DoubleSide} emissive={SLICE} emissiveIntensity={0.25} />
      </mesh>
      <Line points={outline} color={SLICE} lineWidth={2.5} />
    </group>
  );
}

type V3 = [number, number, number];
interface SceneLabel { id: string; at: V3; text: string; strong?: boolean; color?: string }

/**
 * Keeps HTML labels glued to 3D points: projects each point every frame and
 * hides a label when the solid stands between it and the camera.
 */
function LabelProjector({ labels, els, body }: { labels: SceneLabel[]; els: RefObject<(HTMLSpanElement | null)[]>; body: RefObject<THREE.Group | null> }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    labels.forEach((l, i) => {
      const el = els.current?.[i];
      if (!el) return;
      v.set(...l.at);
      const dist = v.distanceTo(camera.position);
      dir.copy(v).sub(camera.position).normalize();
      ray.set(camera.position, dir);
      ray.camera = camera; // fat lines (drei <Line>) need it to raycast
      const hit = body.current ? ray.intersectObject(body.current, true)[0] : undefined;
      const hidden = !!hit && hit.distance < dist - 0.05;
      v.project(camera);
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`;
      el.style.opacity = hidden || v.z > 1 ? "0" : "1";
    });
  });
  return null;
}

/** Floor grid, axes and the region R. */
function Stage({ r, dark }: { r: Region; dark: boolean }) {
  const grid = useMemo(() => {
    const pts: number[] = [];
    for (let v = DOMAIN.min; v <= DOMAIN.max + 1e-9; v += 0.5) {
      pts.push(v, DOMAIN.min, 0, v, DOMAIN.max, 0, DOMAIN.min, v, 0, DOMAIN.max, v, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  useDispose(grid);
  const ink = dark ? "#e8e6e1" : "#1d1c1a";
  const regionColor = dark ? "#6aa8ff" : "#1f6fd1";
  const z = 0.003;
  return (
    <group>
      <lineSegments geometry={grid}>
        <lineBasicMaterial color={ink} transparent opacity={dark ? 0.12 : 0.1} />
      </lineSegments>

      {/* region R on the floor */}
      <mesh position={[(r.a + r.b) / 2, (r.c + r.d) / 2, z]}>
        <planeGeometry args={[r.b - r.a, r.d - r.c]} />
        <meshBasicMaterial color={regionColor} transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <Line points={[[r.a, r.c, z], [r.b, r.c, z], [r.b, r.d, z], [r.a, r.d, z], [r.a, r.c, z]]} color={regionColor} lineWidth={2} />

      {/* axes */}
      <Line points={[[DOMAIN.min - 0.3, 0, 0], [DOMAIN.max + 0.6, 0, 0]]} color={ink} lineWidth={1.2} transparent opacity={0.55} />
      <Line points={[[0, DOMAIN.min - 0.3, 0], [0, DOMAIN.max + 0.6, 0]]} color={ink} lineWidth={1.2} transparent opacity={0.55} />
      <Line points={[[0, 0, 0], [0, 0, 4.45]]} color={ink} lineWidth={1.2} transparent opacity={0.55} />
    </group>
  );
}

/** Exposes zoom/reset to the page's buttons. */
function CameraControls({ onReady, autoRotate, onUserStart }: { onReady: (api: CameraApi) => void; autoRotate: boolean; onUserStart: () => void }) {
  const controls = useRef<OrbitControlsImpl>(null);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    onReady({
      zoom: (k) => {
        const c = controls.current;
        if (!c) return;
        const off = camera.position.clone().sub(c.target);
        const len = THREE.MathUtils.clamp(off.length() * k, 5, 22);
        camera.position.copy(c.target).add(off.setLength(len));
        c.update();
      },
      reset: () => {
        const c = controls.current;
        if (!c) return;
        camera.position.set(...CAM);
        c.target.set(...TARGET);
        c.update();
      },
    });
  }, [onReady, camera]);
  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={TARGET}
      enablePan={false}
      enableZoom={false} /* the mouse wheel scrolls the page; zoom uses buttons */
      enableDamping
      autoRotate={autoRotate}
      autoRotateSpeed={0.9}
      maxPolarAngle={Math.PI / 2 - 0.04}
      minPolarAngle={0.15}
      onStart={onUserStart}
    />
  );
}

export default function Scene({
  f, r, mode, n, x0, height, autoRotate, onUserStart, onReady,
}: {
  f: F2; r: Region; mode: Mode; n: number; x0: number; height: number;
  autoRotate: boolean; onUserStart: () => void; onReady: (api: CameraApi) => void;
}) {
  const dark = useIsDark();
  const body = useRef<THREE.Group>(null);
  const labelEls = useRef<(HTMLSpanElement | null)[]>([]);
  const labels: SceneLabel[] = [
    { id: "x", at: [DOMAIN.max + 0.85, 0, 0], text: "x", strong: true },
    { id: "y", at: [0, DOMAIN.max + 0.85, 0], text: "y", strong: true },
    { id: "z", at: [0, 0, 4.7], text: "z", strong: true },
    { id: "a", at: [r.a, r.c - 0.35, 0], text: "a" },
    { id: "b", at: [r.b, r.c - 0.35, 0], text: "b" },
    { id: "c", at: [r.b + 0.35, r.c, 0], text: "c" },
    { id: "d", at: [r.b + 0.35, r.d, 0], text: "d" },
    { id: "R", at: [(r.a + r.b) / 2 - 0.25, r.c + 0.3, 0], text: "R", color: dark ? "#6aa8ff" : "#1f6fd1" },
  ];
  return (
    <div style={{ height }} className="relative w-full overflow-hidden">
      <div className="pointer-events-none absolute inset-0 z-10" aria-hidden>
        {labels.map((l, i) => (
          <span
            key={l.id}
            ref={(el) => { labelEls.current[i] = el; }}
            className={`absolute left-0 top-0 select-none whitespace-nowrap font-serif text-[15px] italic opacity-0 transition-opacity duration-150 ${l.strong ? "font-semibold text-on-surface" : "text-on-surface-variant"}`}
            style={l.color ? { color: l.color } : undefined}
          >
            {l.text}
          </span>
        ))}
      </div>
      <Canvas camera={{ position: CAM, fov: 36, up: [0, 0, 1], near: 0.1, far: 100 }} dpr={[1, 2]} gl={{ antialias: true }}>
        <ambientLight intensity={dark ? 0.75 : 0.85} />
        <directionalLight position={[4, -6, 10]} intensity={1.5} />
        <directionalLight position={[-6, 4, 3]} intensity={0.35} />

        <Stage r={r} dark={dark} />
        <group ref={body}>
          {mode === "surface" && <Solid f={f} x0={r.a} x1={r.b} y0={r.c} y1={r.d} />}
          {mode === "boxes" && <Boxes f={f} r={r} n={n} />}
          {mode === "slices" && (
            <>
              {x0 - r.a > 0.01 && <Solid f={f} x0={r.a} x1={x0} y0={r.c} y1={r.d} />}
              <Slice f={f} x0={x0} r={r} />
            </>
          )}
        </group>
        <Ghost f={f} dark={dark} opacity={mode === "surface" ? 0.22 : 0.3} />

        <LabelProjector labels={labels} els={labelEls} body={body} />
        <CameraControls onReady={onReady} autoRotate={autoRotate} onUserStart={onUserStart} />
      </Canvas>
    </div>
  );
}
