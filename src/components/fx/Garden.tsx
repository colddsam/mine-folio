"use client";
"use no memo";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { fx } from "@/lib/feedback";
import { unlock } from "@/lib/game";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { useRoomPower } from "../ui/Redstone";
import { line, roomObstacles } from "./Cobweb";

/*
 * A garden grown into the darkroom.
 *
 * Flowering vines hang from the ceiling (and, where the screen is wide, down the empty margins).
 * They are chains of springs: brush through them and the leaves swing and rustle. Buds open when
 * the safelight comes on, when you hover them, or when you tap them; tap an open flower and it
 * drops its petals and closes again.
 *
 * Butterflies flutter between empty spots in the room, never over text, and settle on open
 * flowers. Hold the pointer (or a finger) still in an empty spot and one comes to land on it.
 * The room is about photography, so a tap on a butterfly photographs it: a viewfinder flash, the
 * shutter, and it is logged. Five species from around Kolkata.
 *
 * Every placement is measured from the room on resize, so nothing covers text on any screen.
 */

export const SPECIES = [
  { id: "plain-tiger", name: "Plain tiger", A: "#f08a24", B: "#1d1410", C: "#ffffff", D: "#f3a64a", E: "#1d1410" },
  { id: "blue-tiger", name: "Blue tiger", A: "#1e2636", B: "#0e121a", C: "#9fd8ff", D: "#2a3448", E: "#8fc8f0" },
  { id: "jezebel", name: "Common jezebel", A: "#f5f2e6", B: "#2a2a2a", C: "#2a2a2a", D: "#ffd84a", E: "#e8382a" },
  { id: "lime", name: "Lime butterfly", A: "#1b1b15", B: "#d8ef7a", C: "#d8ef7a", D: "#1b1b15", E: "#e8582a" },
  { id: "grass-yellow", name: "Common grass yellow", A: "#ffe23a", B: "#2a2010", C: "#ffe23a", D: "#ffd21a", E: "#ffe23a" },
] as const;

/* ---------- the photo log, shared with the notes beside the darkroom controls ---------- */
const logged = new Set<string>();
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const record = (id: string) => {
  if (logged.has(id)) return;
  logged.add(id);
  listeners.forEach((l) => l());
  if (logged.size === SPECIES.length) unlock("lepidopterist", { title: "Wildlife photographer", body: "Photograph every kind of butterfly in the darkroom", icon: "camera", kind: "challenge" });
};
let snapFromKeys: (() => boolean) | null = null;

/** the log and a keyboard way to take a photo, for the room's controls */
export function ButterflyNotes() {
  const count = useSyncExternalStore(subscribe, () => logged.size, () => 0);
  const [note, setNote] = useState("");
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(""), 2600);
    return () => clearTimeout(t);
  }, [note]);
  return (
    <>
      <button type="button" className="mc-btn !min-h-10 !text-[14px]" onClick={() => !snapFromKeys?.() && setNote("No butterfly in view, scroll up a little")}>
        Photograph a butterfly
      </button>
      <span className="text-[14px] text-[#bdb8b0]" aria-live="polite">
        {count} of {SPECIES.length} butterflies photographed{note ? `. ${note}` : ""}
      </span>
    </>
  );
}

/* ---------- butterfly art: one wing, mirrored for the other ---------- */
// A fore wing, B fore edge, C spots, D hind wing, E hind edge; columns run outward from the body
const WING = ["AAAB.", "AACAB", "AAACB", ".AAB.", "DDDE.", "DDDDE", ".DE.."];
function Wing({ s, flip }: { s: (typeof SPECIES)[number]; flip?: boolean }) {
  return (
    <svg viewBox="0 0 5 7" width="15" height="21" shapeRendering="crispEdges" aria-hidden style={flip ? { transform: "scaleX(-1)" } : undefined}>
      {WING.flatMap((row, y) =>
        row.split("").map((k, x) => (k === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={s[k as "A" | "B" | "C" | "D" | "E"]} />)),
      )}
    </svg>
  );
}

const LEAF = ["#2f6a22", "#4f9a35", "#74c14a"];
const BLOOMS = [
  { petal: "#ff4a4a", shade: "#c22a2a", eye: "#ffd84a" }, // hibiscus red
  { petal: "#ff8fc8", shade: "#d0609a", eye: "#ffe9a0" },
  { petal: "#f4f0ff", shade: "#c9c2e0", eye: "#ffd84a" },
  { petal: "#ffd84a", shade: "#d9a820", eye: "#8a4a10" },
  { petal: "#b98cff", shade: "#8a5ad0", eye: "#fff3b0" },
];

type Vine = {
  x: Float32Array;
  y: Float32Array;
  ox: Float32Array;
  oy: Float32Array;
  seg: number;
  ax: number; // anchor on the ceiling
  leaves: { i: number; side: number; size: number }[];
  flowers: Flower[];
};
type Flower = { i: number; color: number; bloom: number; target: number; hang: number; px: number; py: number };
type Petal = { x: number; y: number; vx: number; vy: number; life: number; color: string };
type Fly = {
  el: HTMLButtonElement;
  s: number; // species
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  ang: number;
  mode: "fly" | "rest" | "flee";
  timer: number;
  perch: Flower | "pointer" | null;
  flap: string;
};
type Box = { l: number; t: number; r: number; b: number };

function rng(seed: number) {
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

export function Garden() {
  const powered = useRoomPower();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flyEls = useRef<(HTMLButtonElement | null)[]>([]);
  const snapEl = useRef<HTMLSpanElement>(null);
  const lit = useRef(powered);
  const onPower = useRef<(on: boolean) => void>(() => {});
  const shoot = useRef<(i: number) => void>(() => {});

  useEffect(() => {
    lit.current = powered;
    onPower.current(powered);
  }, [powered]);

  useEffect(() => {
    const el = wrap.current,
      cv = canvas.current;
    const section = el?.closest("section");
    if (!el || !cv || !section) return;
    const ctx = cv.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0,
      floorY = 0, // butterflies stay above the room's floor strip
      cell = 2,
      vines: Vine[] = [],
      text: Box[] = [], // never flown over
      pics: Box[] = [], // flown across, never chosen as a spot
      petals: Petal[] = [],
      flies: Fly[] = [],
      dirty = true,
      gust = 0,
      gustIn = 4;
    const pointer = { x: -999, y: -999, on: false, still: 0, mouse: true, lastNote: 0 };

    const flowers = () => vines.flatMap((v) => v.flowers);
    const inside = (b: Box, x: number, y: number, pad: number) => x > b.l - pad && x < b.r + pad && y > b.t - pad && y < b.b + pad;
    const free = (x: number, y: number) => !text.some((b) => inside(b, x, y, 18)) && !pics.some((b) => inside(b, x, y, 10));
    const spot = (r = Math.random) => {
      for (let k = 0; k < 40; k++) {
        const x = 20 + r() * (W - 40),
          y = 20 + r() * (floorY - 40);
        if (free(x, y)) return [x, y] as const;
      }
      return [W * 0.5, 40] as const;
    };

    /* ---------- measuring the room ---------- */
    /** where the text and pictures are (again after the room's content has risen into place) */
    const measureBoxes = () => {
      const sr = section.getBoundingClientRect();
      const toBox = (b: DOMRect): Box => ({ l: b.left - sr.left, t: b.top - sr.top, r: b.right - sr.left, b: b.bottom - sr.top });
      W = sr.width;
      const habitat = section.querySelector('[role="img"]');
      floorY = habitat ? habitat.getBoundingClientRect().top - sr.top : sr.height - 40;

      // every run of text in the room (heading, lead, captions, buttons), one box per line
      text = [];
      const column = section.querySelector("[data-heading]")?.parentElement;
      if (column) {
        const walk = document.createTreeWalker(column, NodeFilter.SHOW_TEXT);
        const range = document.createRange();
        for (let n = walk.nextNode(); n; n = walk.nextNode()) {
          if (!n.textContent?.trim() || (n.parentElement && n.parentElement.closest("dialog"))) continue;
          range.selectNodeContents(n);
          for (const b of Array.from(range.getClientRects())) if (b.width && b.height) text.push(toBox(b));
        }
        column.querySelectorAll("button, a, [data-heading] > div > *").forEach((b) => {
          const r = b.getBoundingClientRect();
          // controls without images (levers, buttons) count as text; prints are images
          if (r.width && !b.querySelector("img")) text.push(toBox(r));
        });
        pics = Array.from(column.querySelectorAll("img"), (i) => toBox(i.getBoundingClientRect())).filter((b) => b.r > b.l);
      }
      section.querySelectorAll("[data-depth]").forEach((d) => text.push(toBox(d.getBoundingClientRect())));
      return { sr, toBox };
    };

    const measure = () => {
      const { sr, toBox } = measureBoxes();
      cell = W >= 1024 ? 3 : 2;

      // vines: down to the first text or content in their column (roomObstacles is the coarse version)
      const coarse = roomObstacles(section).map(toBox);
      const heading = section.querySelector("[data-heading]")?.getBoundingClientRect();
      const freeL = heading ? heading.left - sr.left : 0,
        freeR = heading ? sr.right - heading.right : 0;
      const anchors: { x: number; len: number }[] = [];
      const depthAt = (x: number, cap: number) => {
        let f = cap;
        for (const b of coarse) if (b.r > x - 14 && b.l < x + 14 && b.b > 0) f = Math.min(f, b.t - 16);
        return f;
      };
      const r = rng(W | 0);
      // long vines down the empty margins on wide screens
      for (const [freeW, x] of [
        [freeL, freeL / 2],
        [freeR, W - freeR / 2],
      ]) {
        if (freeW < 90) continue;
        const len = depthAt(x, Math.min(floorY * 0.62, 820));
        if (len > 80) anchors.push({ x, len: len * (0.85 + r() * 0.1) });
      }
      // shorter ones from the ceiling, in the gaps above and around the heading
      const want = W < 640 ? 3 : W < 1100 ? 4 : 5;
      let top = 0;
      for (const f of [0.5, 0.3, 0.7, 0.14, 0.86, 0.4, 0.6, 0.22, 0.78]) {
        if (top >= want) break;
        const x = W * f;
        if (anchors.some((a) => Math.abs(a.x - x) < 64)) continue;
        const len = depthAt(x, Math.min(floorY * 0.4, 320));
        if (len < 56) continue;
        anchors.push({ x, len: len * (0.6 + r() * 0.35) });
        top++;
      }

      // grow them (the same way every time for this screen size)
      const g = rng(7);
      const seg = cell === 3 ? 12 : 9;
      vines = anchors.map((a, vi) => {
        const n = Math.max(3, Math.floor(a.len / seg));
        const x = new Float32Array(n),
          y = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          x[i] = a.x;
          y[i] = i * seg;
        }
        const leaves: Vine["leaves"] = [];
        const fl: Flower[] = [];
        for (let i = 1; i < n; i++) {
          if (g() < 0.8) leaves.push({ i, side: i % 2 ? 1 : -1, size: 2 + Math.round(g()) });
          if ((i % 4 === 2 && g() < 0.7) || i === n - 1) fl.push({ i, color: (vi + i) % BLOOMS.length, bloom: 0, target: 0, hang: g() < 0.5 ? 1 : 2, px: a.x, py: i * seg });
        }
        return { x, y, ox: x.slice(), oy: y.slice(), seg, ax: a.x, leaves, flowers: fl };
      });
      const tall = Math.max(60, ...anchors.map((a) => a.len + 40));
      cv.width = Math.ceil(W / cell);
      cv.height = Math.ceil(tall / cell);
      cv.style.width = `${cv.width * cell}px`;
      cv.style.height = `${cv.height * cell}px`;
      if (lit.current) for (const f of flowers()) if ((f.i * 7) % 5 < 3) f.bloom = f.target = 1;

      // butterflies: start each in an empty spot
      const want2 = W < 640 ? 3 : W < 1100 ? 4 : 6;
      const s0 = rng(3);
      flies = [];
      flyEls.current.forEach((b, i) => {
        if (!b) return;
        b.style.display = i < want2 ? "" : "none";
        if (i >= want2) return;
        const [x, y] = spot(s0);
        flies.push({ el: b, s: i % SPECIES.length, x, y, vx: 0, vy: 0, tx: x, ty: y, ang: 0, mode: "fly", timer: 1 + i * 0.7, perch: null, flap: "" });
      });
      dirty = true;
      place();
      wake();
    };

    /* ---------- the vines ---------- */
    const stepVines = (dt: number) => {
      const g = 700 * dt * dt;
      const wind = gust > 0 ? Math.sin(gust * 2.4) * 26 * dt * dt * Math.min(1, gust) : 0;
      let moving = 0;
      for (const v of vines) {
        const { x, y, ox, oy } = v;
        for (let i = 1; i < x.length; i++) {
          const vx = (x[i] - ox[i]) * 0.97,
            vy = (y[i] - oy[i]) * 0.97;
          ox[i] = x[i];
          oy[i] = y[i];
          x[i] += vx + wind * (i / x.length);
          y[i] += vy + g;
          moving = Math.max(moving, Math.abs(vx) + Math.abs(vy));
          // brushing through them
          if (pointer.on && pointer.mouse) {
            const dx = x[i] - pointer.x,
              dy = y[i] - pointer.y,
              d = Math.hypot(dx, dy),
              rad = 16;
            if (d < rad && d > 0.01) {
              x[i] = pointer.x + (dx / d) * rad;
              y[i] = pointer.y + (dy / d) * rad;
              const now = performance.now();
              if (now - pointer.lastNote > 170) {
                pointer.lastNote = now;
                play("break", { material: "leaves", intensity: 0.12, pitch: 1.4, x: (pointer.x / W) * 2 - 1 });
              }
            }
          }
        }
        x[0] = v.ax;
        y[0] = 0;
        for (let it = 0; it < 6; it++)
          for (let i = 1; i < x.length; i++) {
            const dx = x[i] - x[i - 1],
              dy = y[i] - y[i - 1],
              d = Math.hypot(dx, dy) || 0.001;
            const diff = (d - v.seg) / d;
            if (i === 1) {
              x[i] -= dx * diff;
              y[i] -= dy * diff;
            } else {
              x[i] -= dx * diff * 0.5;
              y[i] -= dy * diff * 0.5;
              x[i - 1] += dx * diff * 0.5;
              y[i - 1] += dy * diff * 0.5;
            }
          }
        for (const f of v.flowers) {
          f.px = x[f.i];
          f.py = y[f.i] + f.hang * cell;
          if (f.bloom !== f.target) {
            // stepped, like the game: bud, half open, open
            f.bloom += Math.sign(f.target - f.bloom) * Math.min(Math.abs(f.target - f.bloom), dt * 2.6);
            moving = 1;
          }
        }
      }
      return moving;
    };

    const bloomNear = (px: number, py: number, reach: number, tap: boolean) => {
      for (const f of flowers()) {
        if (Math.hypot(f.px - px, f.py - py) > reach) continue;
        if (f.target === 0) {
          f.target = 1;
          play("pop", { pitch: 1.6 + f.color * 0.1, intensity: 0.25, x: (px / W) * 2 - 1 });
          if (reduced) f.bloom = 1;
        } else if (tap && f.bloom >= 1) {
          // an open flower drops its petals and closes up
          const c = BLOOMS[f.color];
          for (let k = 0; k < 5; k++) petals.push({ x: f.px, y: f.py, vx: (Math.random() - 0.5) * 50, vy: -20 - Math.random() * 30, life: 1.6 + Math.random() * 0.8, color: k % 2 ? c.petal : c.shade });
          f.target = 0;
          if (reduced) f.bloom = 0;
          haptic("tick");
          for (const fl of flies) if (fl.perch === f) takeOff(fl, false);
        }
        dirty = true;
      }
      wake();
    };

    const draw = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const c = cell;
      for (const v of vines) {
        const { x, y } = v;
        ctx.fillStyle = "#2c5a1e";
        for (let i = 1; i < x.length; i++) line(ctx, x[i - 1] / c, y[i - 1] / c, x[i] / c, y[i] / c);
        for (const lf of v.leaves) {
          const i = lf.i;
          const dx = x[i] - x[i - 1],
            dy = y[i] - y[i - 1],
            d = Math.hypot(dx, dy) || 1;
          const nx = (-dy / d) * lf.side,
            ny = (dx / d) * lf.side;
          const bx = x[i] / c,
            by = y[i] / c;
          // a pointed leaf: wide in the middle, a lighter top edge, droops a little at the tip
          for (let k = 1; k <= lf.size + 1; k++) {
            const w = k === 1 || k === lf.size + 1 ? 0 : 1;
            for (let j = -w; j <= w; j++) {
              ctx.fillStyle = j < 0 ? LEAF[2] : j > 0 ? LEAF[0] : LEAF[1];
              ctx.fillRect(Math.round(bx + nx * k + (dx / d) * (j + k * 0.35)), Math.round(by + ny * k + (dy / d) * (j + k * 0.35)), 1, 1);
            }
          }
        }
        for (const f of v.flowers) {
          const cx = Math.round(f.px / c),
            cy = Math.round(f.py / c);
          const b = BLOOMS[f.color];
          ctx.fillStyle = "#2c5a1e";
          ctx.fillRect(cx, cy - f.hang, 1, f.hang);
          const stage = f.bloom < 0.34 ? 0 : f.bloom < 0.67 ? 1 : 2;
          if (stage === 0) {
            ctx.fillStyle = "#4f9a35";
            ctx.fillRect(cx, cy, 1, 1);
            ctx.fillStyle = b.shade;
            ctx.fillRect(cx, cy + 1, 1, 1);
          } else {
            const R = stage;
            for (let dy = -R; dy <= R; dy++)
              for (let dx = -R; dx <= R; dx++) {
                const m = Math.abs(dx) + Math.abs(dy);
                if (m > R || (R === 2 && Math.abs(dx) === 2 && Math.abs(dy) === 2)) continue;
                ctx.fillStyle = m === 0 ? b.eye : m === R ? b.shade : b.petal;
                ctx.fillRect(cx + dx, cy + dy + R, 1, 1);
              }
          }
        }
      }
      for (const p of petals) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.fillRect(Math.round(p.x / c), Math.round(p.y / c), 1, 1);
      }
      ctx.globalAlpha = 1;
    };

    /* ---------- the butterflies ---------- */
    const takeOff = (f: Fly, scared: boolean) => {
      f.perch = null;
      f.mode = scared ? "flee" : "fly";
      f.timer = scared ? 1.1 : 0;
      const [x, y] = spot();
      f.tx = x;
      f.ty = y;
    };
    const choose = (f: Fly) => {
      const open = flowers().filter((x) => x.bloom >= 1 && !flies.some((o) => o !== f && o.perch === x) && x.py < floorY - 10);
      if (open.length && Math.random() < 0.55) {
        const fl = open[Math.floor(Math.random() * open.length)];
        f.perch = fl;
        f.tx = fl.px;
        f.ty = fl.py;
      } else {
        f.perch = null;
        const [x, y] = spot();
        f.tx = x;
        f.ty = y;
      }
    };
    const stepFlies = (dt: number, t: number) => {
      for (const f of flies) {
        if (f.perch && f.perch !== "pointer") {
          f.tx = f.perch.px;
          f.ty = f.perch.py - 6;
        } else if (f.perch === "pointer") {
          f.tx = pointer.x;
          f.ty = pointer.y - 10;
          // the pointer moved on before it got there
          if (f.mode !== "rest" && (!pointer.on || pointer.still < 0.4)) choose(f);
        }
        if (f.mode === "rest") {
          f.x += (f.tx - f.x) * Math.min(1, dt * 12);
          f.y += (f.ty - f.y) * Math.min(1, dt * 12);
          f.ang += (0 - f.ang) * Math.min(1, dt * 6);
          f.timer -= dt;
          if (f.perch === "pointer" ? !pointer.on || pointer.still < 0.8 : f.timer <= 0) takeOff(f, false);
          continue;
        }
        const max = (f.mode === "flee" ? 230 : W < 640 ? 70 : 90) * (f.perch === "pointer" ? 0.8 : 1);
        const dx = f.tx - f.x,
          dy = f.ty - f.y,
          d = Math.hypot(dx, dy);
        f.vx += (dx / (d || 1)) * 260 * dt + (Math.random() - 0.5) * 900 * dt;
        f.vy += (dy / (d || 1)) * 260 * dt + (Math.random() - 0.5) * 900 * dt + Math.sin(t * 9 + f.s) * 300 * dt;
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > max) {
          f.vx *= max / sp;
          f.vy *= max / sp;
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        // never over text: slide out of any line it drifts into
        for (const b of text)
          if (inside(b, f.x, f.y, 10)) {
            const out = [f.x - (b.l - 10), b.r + 10 - f.x, f.y - (b.t - 10), b.b + 10 - f.y];
            const k = out.indexOf(Math.min(...out));
            if (k === 0) f.x = b.l - 10;
            else if (k === 1) f.x = b.r + 10;
            else if (k === 2) f.y = b.t - 10;
            else f.y = b.b + 10;
          }
        f.x = Math.max(12, Math.min(W - 12, f.x));
        f.y = Math.max(12, Math.min(floorY - 12, f.y));
        f.ang += (Math.atan2(f.vy, f.vx) + Math.PI / 2 - f.ang) * Math.min(1, dt * 5) * 0.25;
        f.ang = Math.max(-0.7, Math.min(0.7, f.ang));
        f.timer -= dt;
        if (f.mode === "flee" && f.timer <= 0) f.mode = "fly";
        if (d < 8) {
          if (f.perch) {
            f.mode = "rest";
            f.timer = 2.5 + Math.random() * 3;
            if (f.perch !== "pointer") {
              // landing nudges the vine
              const v = vines.find((vv) => vv.flowers.includes(f.perch as Flower));
              if (v) v.x[(f.perch as Flower).i] += 1.5;
            }
          } else if (f.timer <= 0) {
            choose(f);
            f.timer = 0.5 + Math.random() * 1.5;
          }
        }
      }
      // hold still in an empty spot, and one comes to you
      if (pointer.on && pointer.still > 1.1 && free(pointer.x, pointer.y) && pointer.y < floorY && !flies.some((f) => f.perch === "pointer")) {
        let best: Fly | null = null,
          bd = Infinity;
        for (const f of flies) {
          const d = Math.hypot(f.x - pointer.x, f.y - pointer.y);
          if (f.mode !== "rest" && d < bd && d < 600) {
            bd = d;
            best = f;
          }
        }
        if (best) {
          best.perch = "pointer";
          best.mode = "fly";
        }
      }
    };

    const place = () => {
      for (const f of flies) {
        f.el.style.transform = `translate3d(${(f.x - 20).toFixed(1)}px, ${(f.y - 20).toFixed(1)}px, 0) rotate(${f.ang.toFixed(2)}rad)`;
        const flap = f.mode === "rest" ? "rest" : "fly";
        if (flap !== f.flap) {
          f.flap = flap;
          f.el.dataset.flap = flap;
        }
      }
    };

    /** a photo: the viewfinder snaps onto it, the shutter fires, and off it goes */
    shoot.current = (i: number) => {
      const f = flies[i];
      const s = snapEl.current;
      if (!f) return;
      fx("shutter", "impact");
      if (s) {
        s.style.transform = `translate3d(${f.x - 30}px, ${f.y - 30}px, 0)`;
        s.classList.remove("garden-snap-on");
        void s.offsetWidth;
        s.classList.add("garden-snap-on");
      }
      record(SPECIES[f.s].id);
      if (!reduced) takeOff(f, true);
      wake();
    };
    snapFromKeys = () => {
      const sr = section.getBoundingClientRect();
      const mid = innerHeight / 2 - sr.top;
      let best = -1,
        bd = Infinity;
      flies.forEach((f, i) => {
        const vis = f.y + sr.top > 60 && f.y + sr.top < innerHeight - 60;
        const d = Math.abs(f.y - mid);
        if (vis && d < bd) {
          bd = d;
          best = i;
        }
      });
      if (best < 0) return false;
      shoot.current(best);
      return true;
    };

    /* ---------- input: listened to on the room, never blocking it ---------- */
    let lastX = 0,
      lastY = 0;
    const at = (e: PointerEvent) => {
      const sr = section.getBoundingClientRect();
      return [e.clientX - sr.left, e.clientY - sr.top] as const;
    };
    const onMove = (e: PointerEvent) => {
      const [x, y] = at(e);
      if (Math.hypot(x - lastX, y - lastY) > 6) {
        pointer.still = 0;
        lastX = x;
        lastY = y;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.on = true;
      pointer.mouse = e.pointerType === "mouse";
      if (pointer.mouse) bloomNear(x, y, 14, false);
      // a fast pass close by startles them
      for (const f of flies) if (f.perch !== "pointer" && Math.hypot(f.x - x, f.y - y) < 34 && Math.abs(e.movementX) + Math.abs(e.movementY) > 14) takeOff(f, true);
      wake();
    };
    const onDown = (e: PointerEvent) => {
      const [x, y] = at(e);
      pointer.x = lastX = x;
      pointer.y = lastY = y;
      pointer.on = true;
      pointer.still = 0;
      pointer.mouse = e.pointerType === "mouse";
      bloomNear(x, y, 22, true);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") pointer.on = false;
    };
    const onLeave = () => {
      pointer.on = false;
    };

    /* ---------- the loop ---------- */
    let raf = 0,
      last = 0,
      visible = false;
    const frame = (now: number) => {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      if (pointer.on) pointer.still += dt;
      gustIn -= dt;
      if (gustIn <= 0) {
        gust = 2.2;
        gustIn = 6 + Math.random() * 5;
      }
      if (gust > 0) gust -= dt;
      let moving = 0;
      for (let k = 0; k < 2; k++) moving = Math.max(moving, stepVines(dt / 2));
      for (const p of petals) {
        p.vy += 120 * dt;
        p.vx *= 0.98;
        p.x += (p.vx + Math.sin(p.life * 6) * 20) * dt;
        p.y += Math.min(p.vy, 60) * dt;
        p.life -= dt;
      }
      petals = petals.filter((p) => p.life > 0 && p.y < cv.height * cell);
      if (moving > 0.02 || petals.length || dirty || gust > 0) {
        draw();
        dirty = false;
      }
      stepFlies(dt, now / 1000);
      place();
      raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (reduced) {
        draw();
        place();
        return;
      }
      if (!raf && visible) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    onPower.current = (on) => {
      if (!on) return;
      // the content has risen into place by then
      setTimeout(measureBoxes, 1600);
      // the light comes on and the buds open, one after another
      flowers().forEach((f, k) => {
        if ((f.i * 7) % 5 >= 3) return;
        if (reduced) f.bloom = f.target = 1;
        else setTimeout(() => ((f.target = 1), wake()), 500 + k * 140);
      });
      dirty = true;
      wake();
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) {
        measureBoxes();
        wake();
      }
    });
    io.observe(section);
    const ro = new ResizeObserver(() => measure());
    ro.observe(section);
    document.fonts?.ready.then(measure);
    section.addEventListener("pointermove", onMove, { passive: true });
    section.addEventListener("pointerdown", onDown, { passive: true });
    section.addEventListener("pointerup", onUp, { passive: true });
    section.addEventListener("pointercancel", onUp, { passive: true });
    section.addEventListener("pointerleave", onLeave, { passive: true });
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(raf);
      visible = false;
      snapFromKeys = null;
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerdown", onDown);
      section.removeEventListener("pointerup", onUp);
      section.removeEventListener("pointercancel", onUp);
      section.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={wrap} className="pointer-events-none absolute inset-0 z-[3] overflow-hidden">
      <canvas ref={canvas} aria-hidden className="absolute top-0 left-0 [image-rendering:pixelated]" />
      <span ref={snapEl} aria-hidden className="garden-snap" />
      {Array.from({ length: 6 }, (_, i) => {
        const s = SPECIES[i % SPECIES.length];
        return (
          <button
            key={i}
            ref={(b) => void (flyEls.current[i] = b)}
            type="button"
            tabIndex={-1}
            aria-label={`Photograph the ${s.name}`}
            data-lenis-prevent-touch
            className="garden-fly pointer-events-auto"
            onClick={() => shoot.current(i)}
          >
            <span className="garden-wing garden-wing-l">
              <Wing s={s} flip />
            </span>
            <svg viewBox="0 0 1 8" width="3" height="24" shapeRendering="crispEdges" aria-hidden className="relative -mx-px">
              <rect x="0" y="1" width="1" height="6" fill="#2a2018" />
            </svg>
            <span className="garden-wing garden-wing-r">
              <Wing s={s} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
