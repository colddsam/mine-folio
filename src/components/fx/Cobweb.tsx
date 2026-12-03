"use client";
"use no memo";

import { useEffect, useRef } from "react";
import { unlock } from "@/lib/game";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { useRoomPower } from "../ui/Redstone";

/*
 * A cobweb spun across a top corner of a room, with its spider.
 *
 * The web is a real net of springs drawn as pixel threads. Brush through it and the threads give
 * way and spring back, each ring sounding its own note, so sweeping across it strums it like a harp.
 * Pluck a thread and the spider feels the vibration and runs out along the web to see what it caught.
 * Tap the spider and it drops on its silk; drag it and it swings, then climbs back up.
 *
 * It only ever uses the room's empty corner: its size and how far the spider may drop are measured
 * from the heading and content on every resize, so it never covers text, on any screen.
 */

const N = 12; // radials
const NOTES = [2, 5 / 3, 3 / 2, 5 / 4, 9 / 8, 1, 5 / 6, 3 / 4, 2 / 3]; // pentatonic, inner rings higher
const GRAVITY_WEB = 60;
const GRAVITY_SPIDER = 1400;
const STEP = 1 / 120;
const SWING = 12; // how far the hanging spider may swing sideways, in px

export type Web = {
  x: Float32Array;
  y: Float32Array;
  ox: Float32Array;
  oy: Float32Array;
  pin: Uint8Array;
  ring: Int8Array; // -1: hub, frame or anchor
  dew: Uint8Array;
  la: Uint16Array;
  lb: Uint16Array;
  rest: Float32Array;
  spiral: Uint8Array;
  /** the free nodes of each radial, from the hub outward */
  radial: number[][];
  /** how many nodes of each radial the spider can reach from the hub (threads cut by a keep-out stop it) */
  reach: number[];
  hub: number;
};
export type Side = "left" | "right";
type Rect = { l: number; t: number; r: number; b: number };

type Mode = "hub" | "walk" | "bite" | "drop" | "drag" | "climb";

/** a small seeded random, so the web is spun the same way on every visit */
function rng(seed: number) {
  return () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
}

/**
 * Spin a web in the corner: R is the length of each wall it is fixed to. Threads that would cross a
 * keep-out rect (local px) are left out, so the web is spun around it, as a spider spins around a sign.
 * With `floor`, the corner is a bottom one: v is measured up from that line instead of down from 0.
 */
export function spin(R: number, W: number, side: Side, seed: number, keep: Rect[], floor?: number): Web {
  const r = rng(seed);
  const K = R < 140 ? 5 : R < 220 ? 7 : 9; // spiral turns
  const F = 0.97 * R; // the frame thread runs from (u = F, v = 0) to (u = 0, v = F)
  const hu = 0.3 * R,
    hv = 0.3 * R;
  // corner coordinates: u away from the wall, v down from the ceiling
  const pts: { u: number; v: number; pin: boolean; ring: number }[] = [];
  const links: [number, number, boolean][] = [];
  const add = (u: number, v: number, pin = false, ring = -1) => pts.push({ u, v, pin, ring }) - 1;

  const hub = add(hu, hv);
  const radial: number[][] = [];
  const frameEnds: { i: number; u: number }[] = [];
  const off = 0.13;
  for (let i = 0; i < N; i++) {
    const a = off + (i / N) * Math.PI * 2 + (r() - 0.5) * 0.16;
    const du = Math.cos(a),
      dv = Math.sin(a);
    let t = Infinity,
      onFrame = false;
    if (du < 0) t = Math.min(t, -hu / du);
    if (dv < 0) t = Math.min(t, -hv / dv);
    if (du + dv > 0) {
      const tf = (F - hu - hv) / (du + dv);
      if (tf < t) {
        t = tf;
        onFrame = true;
      }
    }
    const line: number[] = [];
    for (let k = 0; k < K; k++) {
      const f = 0.18 + (0.74 * (k + i / N)) / K;
      line.push(add(hu + du * t * f, hv + dv * t * f, false, k));
    }
    const end = add(hu + du * t, hv + dv * t, !onFrame);
    if (onFrame) frameEnds.push({ i: end, u: hu + du * t });
    links.push([hub, line[0], false]);
    for (let k = 1; k < K; k++) links.push([line[k - 1], line[k], false]);
    links.push([line[K - 1], end, false]);
    radial.push(line);
  }
  // the spiral: one continuous thread winding outward, with a few broken pieces
  for (let k = 0; k < K; k++)
    for (let i = 0; i < N; i++) {
      const next = i < N - 1 ? radial[i + 1][k] : k < K - 1 ? radial[0][k + 1] : -1;
      if (next < 0 || r() < 0.06) continue;
      links.push([radial[i][k], next, true]);
    }
  // the frame thread, fixed to both walls
  const A = add(F, 0, true),
    B = add(0, F, true);
  frameEnds.sort((p, q) => q.u - p.u);
  const chain = [A, ...frameEnds.map((f) => f.i), B];
  for (let j = 1; j < chain.length; j++) links.push([chain[j - 1], chain[j], false]);

  const n = pts.length;
  const lx = pts.map((p) => (side === "right" ? W - p.u : p.u)),
    ly = pts.map((p) => (floor === undefined ? p.v : floor - p.v));
  const crosses = (a: number, b: number) =>
    keep.some((k) => {
      for (let t = 0; t <= 1; t += 0.05) {
        const x = lx[a] + (lx[b] - lx[a]) * t,
          y = ly[a] + (ly[b] - ly[a]) * t;
        if (x > k.l && x < k.r && y > k.t && y < k.b) return true;
      }
      return false;
    });
  const kept = links.filter(([a, b]) => !crosses(a, b));
  const degree = new Uint16Array(n);
  const has = new Set<string>();
  for (const [a, b] of kept) {
    degree[a]++;
    degree[b]++;
    has.add(`${a}-${b}`);
  }
  const reach = radial.map((l) => {
    let k = 0;
    while (k < l.length && has.has(`${k ? l[k - 1] : hub}-${l[k]}`)) k++;
    return k;
  });
  const m = kept.length;
  const web: Web = {
    x: new Float32Array(n),
    y: new Float32Array(n),
    ox: new Float32Array(n),
    oy: new Float32Array(n),
    pin: new Uint8Array(n),
    ring: new Int8Array(n),
    dew: new Uint8Array(n),
    la: new Uint16Array(m),
    lb: new Uint16Array(m),
    rest: new Float32Array(m),
    spiral: new Uint8Array(m),
    radial,
    reach,
    hub,
  };
  pts.forEach((p, i) => {
    web.x[i] = web.ox[i] = lx[i];
    web.y[i] = web.oy[i] = ly[i];
    // a point with no threads left (inside a keep-out) just stays where it is
    web.pin[i] = p.pin || !degree[i] ? 1 : 0;
    web.ring[i] = p.ring;
    web.dew[i] = p.ring >= 1 && degree[i] && r() < 0.14 ? 1 : 0;
  });
  kept.forEach(([a, b, s], j) => {
    web.la[j] = a;
    web.lb[j] = b;
    web.spiral[j] = s ? 1 : 0;
    web.rest[j] = Math.hypot(web.x[a] - web.x[b], web.y[a] - web.y[b]) * 0.97; // spun taut
  });
  return web;
}

/** Bresenham, one cell at a time, so threads stay crisp pixel lines */
export function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number) {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0),
    dy = -Math.abs(y1 - y0),
    sx = x0 < x1 ? 1 : -1,
    sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 2000; guard++) {
    ctx.fillRect(x0, y0, 1, 1);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

/** the spider, in canvas cells: a round abdomen, a small head with two red eyes, eight jointed legs */
export function drawSpider(ctx: CanvasRenderingContext2D, cx: number, cy: number, ang: number, phase: number, moving: number, k: number) {
  const fx = Math.cos(ang),
    fy = Math.sin(ang);
  const sx = -fy,
    sy = fx;
  // legs first, so the body sits on top
  ctx.fillStyle = "#4e4037";
  const bases = [1.1, 0.4, -0.3, -1.0];
  const spread = [0.75, 1.3, 1.85, 2.4];
  for (let side = -1; side <= 1; side += 2)
    for (let j = 0; j < 4; j++) {
      const wob = Math.sin(phase + j * 1.6 + (side > 0 ? Math.PI : 0)) * 0.3 * moving;
      const a = ang + side * (spread[j] + wob);
      const bx = cx + (fx * bases[j] + sx * side * 1.1) * k,
        by = cy + (fy * bases[j] + sy * side * 1.1) * k;
      // up to the knee, then bent back toward the body's line
      const kx = bx + Math.cos(a) * 2.6 * k,
        ky = by + Math.sin(a) * 2.6 * k;
      const a2 = a + side * (j < 2 ? -0.75 : 0.75);
      const tx = kx + Math.cos(a2) * 2.6 * k,
        ty = ky + Math.sin(a2) * 2.6 * k;
      line(ctx, bx, by, kx, ky);
      line(ctx, kx, ky, tx, ty);
    }
  // abdomen and head
  const ab = { x: cx - fx * 1.7 * k, y: cy - fy * 1.7 * k, r: 2.5 * k };
  const hd = { x: cx + fx * 1.5 * k, y: cy + fy * 1.5 * k, r: 1.6 * k };
  const box = Math.ceil(5 * k);
  for (let y = Math.floor(cy - box); y <= Math.ceil(cy + box); y++)
    for (let x = Math.floor(cx - box); x <= Math.ceil(cx + box); x++) {
      const px = x + 0.5,
        py = y + 0.5;
      const da = Math.hypot(px - ab.x, py - ab.y);
      const dh = Math.hypot(px - hd.x, py - hd.y);
      if (da <= ab.r) {
        // a faint pale mark on the back, lit from the upper left
        const along = (px - ab.x) * fx + (py - ab.y) * fy;
        const across = (px - ab.x) * sx + (py - ab.y) * sy;
        ctx.fillStyle = Math.abs(across) < 0.7 * k && along < 0.6 * k && along > -1.8 * k ? "#6e5c4e" : da > ab.r - 0.9 ? "#221c18" : "#3a302a";
        ctx.fillRect(x, y, 1, 1);
      } else if (dh <= hd.r) {
        ctx.fillStyle = "#28211d";
        ctx.fillRect(x, y, 1, 1);
      }
    }
  ctx.fillStyle = "#ff3b2f";
  for (const s of [-1, 1]) ctx.fillRect(Math.round(cx + (fx * 2.3 + sx * s * 0.75) * k - 0.5), Math.round(cy + (fy * 2.3 + sy * s * 0.75) * k - 0.5), 1, 1);
}

/** the room's text and content boxes: the parts no web or spider may cover */
export function roomObstacles(section: Element) {
  const textRect = (node: Element) => {
    const range = document.createRange();
    range.selectNodeContents(node);
    return range.getBoundingClientRect();
  };
  const out: DOMRect[] = [];
  const heading = section.querySelector("[data-heading]");
  if (heading) {
    heading.querySelectorAll(":scope > div > *").forEach((c) => out.push(c.tagName === "H2" ? textRect(c) : c.getBoundingClientRect()));
    heading.querySelectorAll(":scope > p").forEach((c) => out.push(textRect(c)));
    const column = heading.parentElement;
    if (column) for (const c of Array.from(column.children)) if (c !== heading) out.push(c.getBoundingClientRect());
  }
  section.querySelectorAll("[data-depth]").forEach((c) => out.push(c.getBoundingClientRect()));
  return out.filter((o) => o.width > 0 && o.height > 0);
}

/**
 * side: which top corner. The right one always shows (it shrinks into the room's top padding on
 * narrow screens); the left one only hangs where there is a wide empty margin beside the content.
 */
export function Cobweb({ side = "right", seed = 11 }: { side?: Side; seed?: number }) {
  const right = side === "right";
  const powered = useRoomPower();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const webBtn = useRef<HTMLButtonElement>(null);
  const spiderBtn = useRef<HTMLButtonElement>(null);
  const lit = useRef(powered);
  const wake = useRef<() => void>(() => {});
  const api = useRef<{ pluck: (lx: number, ly: number, hard: boolean) => void; tapSpider: () => void; grab: (lx: number, ly: number) => void; drag: (lx: number, ly: number) => void; release: () => void; brush: (lx: number, ly: number) => void; leave: () => void; pluckAny: () => void } | null>(null);

  useEffect(() => {
    lit.current = powered;
    wake.current();
  }, [powered]);

  useEffect(() => {
    const el = wrap.current,
      cv = canvas.current,
      wb = webBtn.current,
      sb = spiderBtn.current;
    const section = el?.closest("section");
    if (!el || !cv || !wb || !sb || !section) return;
    const ctx = cv.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    // layout, measured from the room
    let R = 0,
      W = 0,
      H = 0,
      cell = 2,
      maxDrop = 0,
      freeTop = 0,
      hubX = 0,
      wide = false, // the whole corner sits in an empty margin beside the content
      lastKeep = "";
    let web: Web | null = null;

    // the spider
    const sp = { x: 0, y: 0, ox: 0, oy: 0, ang: Math.PI / 2, phase: 0, moving: 0, len: 0, target: 0, mode: "hub" as Mode, timer: 0, path: [] as number[], idle: 8 };
    const pointer = { x: 0, y: 0, on: false, inside: new Set<number>(), lastNote: 0 };
    let glow = lit.current ? 1 : 0;
    let caught = 0;

    const measure = () => {
      const sr = section.getBoundingClientRect();
      const heading = section.querySelector("[data-heading]");
      if (!heading) return;
      const hr = heading.getBoundingClientRect();
      freeTop = hr.top - sr.top;
      const free = right ? sr.right - hr.right : hr.left - sr.left;
      wide = free >= 150;
      if (!right && !wide) {
        // no room for a second web here
        el.style.display = "none";
        web = null;
        R = 0;
        return;
      }
      el.style.display = "";
      const nextR = Math.round(wide ? Math.min(free - 14, 300) : Math.min(freeTop - 8, 150));
      // how far the spider may drop: down to the first piece of content in its column
      const hubAbs = right ? sr.right - nextR * 0.3 : sr.left + nextR * 0.3;
      const obstacles = roomObstacles(section);
      const bandL = wide ? (right ? sr.right - nextR : sr.left) : hubAbs - SWING - 16;
      const bandR = wide ? (right ? sr.right : sr.left + nextR) : hubAbs + SWING + 16;
      let floor = Math.min(nextR + 360, sr.height * 0.45);
      for (const o of obstacles) if (o.right > bandL && o.left < bandR && o.bottom > sr.top && o.top - sr.top > freeTop * 0.5) floor = Math.min(floor, o.top - sr.top - 18);
      maxDrop = Math.max(nextR * 0.5, floor);
      const nextCell = nextR >= 190 ? 3 : 2;
      // whole cells, so every thread pixel is the same size
      const cols = Math.ceil(nextR / nextCell),
        rows = Math.ceil(Math.max(nextR, maxDrop + 24) / nextCell);
      // the depth readout (and anything else small up there) is spun around, not covered
      const left0 = right ? sr.right - cols * nextCell : sr.left;
      const keep = Array.from(section.querySelectorAll("[data-depth]"), (d) => {
        const b = d.getBoundingClientRect();
        return { l: b.left - left0 - 8, t: b.top - sr.top - 8, r: b.right - left0 + 8, b: b.bottom - sr.top + 8 };
      }).filter((k) => k.r > 0 && k.l < cols * nextCell && k.t < nextR);
      const keepKey = keep.map((k) => `${Math.round(k.l)},${Math.round(k.t)},${Math.round(k.r)},${Math.round(k.b)}`).join("|");
      if (nextR !== R || rows * nextCell !== H || nextCell !== cell || keepKey !== lastKeep) {
        const rebuild = nextR !== R || nextCell !== cell || keepKey !== lastKeep;
        lastKeep = keepKey;
        R = nextR;
        cell = nextCell;
        W = cols * cell;
        H = rows * cell;
        el.style.width = `${W}px`;
        el.style.height = `${H}px`;
        wb.style.width = wb.style.height = `${W}px`;
        cv.width = cols;
        cv.height = rows;
        if (rebuild) {
          web = spin(R, W, side, seed, keep);
          hubX = web.x[web.hub];
          sp.mode = "hub";
          sp.len = 0;
          sp.path = [];
          sp.x = sp.ox = hubX;
          sp.y = sp.oy = web.y[web.hub];
        }
      }
      wake.current();
    };

    /** below the top of the heading it keeps to the column measured free of content */
    const clampX = (x: number, y: number) => (y > freeTop - 12 && !wide ? Math.max(hubX - SWING, Math.min(hubX + SWING, W - 10, x)) : Math.max(10, Math.min(W - 10, x)));

    const nearest = (lx: number, ly: number, reach: number) => {
      if (!web) return -1;
      let best = -1,
        bd = reach;
      for (let i = 0; i < web.x.length; i++) {
        if (web.pin[i] || i === web.hub) continue;
        const d = Math.hypot(web.x[i] - lx, web.y[i] - ly);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    };

    const note = (i: number, intensity: number) => {
      if (!web) return;
      const k = Math.max(0, web.ring[i]);
      const pan = ((el.getBoundingClientRect().left + web.x[i]) / innerWidth) * 2 - 1;
      play("note", { pitch: NOTES[Math.min(k, NOTES.length - 1)] * 1.5, intensity, x: pan });
    };

    /** the spider runs out along the web to node i: back to the hub, then out along that radial */
    const sendTo = (i: number, stroll = false) => {
      if (!web || (sp.mode !== "hub" && sp.mode !== "walk")) return;
      sp.timer = stroll ? -1 : 0;
      const ri = web.radial.findIndex((l) => l.includes(i));
      if (ri < 0) return;
      // it can only run along threads that are there
      const upto = Math.min(web.radial[ri].indexOf(i), web.reach[ri] - 1);
      if (upto < 0) return;
      const out = web.radial[ri].slice(0, upto + 1);
      sp.path = sp.mode === "hub" ? out : [web.hub, ...out];
      sp.mode = "walk";
    };

    const pluck = (lx: number, ly: number, hard: boolean) => {
      if (!web) return;
      const i = nearest(lx, ly, hard ? R * 0.45 : Math.max(26, R * 0.16));
      if (i < 0) return;
      note(i, hard ? 0.9 : 0.35);
      if (reduced) return;
      const a = Math.random() * Math.PI * 2,
        f = hard ? 7 : 3;
      web.ox[i] = web.x[i] - Math.cos(a) * f;
      web.oy[i] = web.y[i] - Math.sin(a) * f;
      if (hard) {
        haptic("tick");
        sendTo(i);
      }
      wake.current();
    };

    const startDrop = (len: number, target: number) => {
      if (!web) return;
      sp.mode = "drop";
      sp.len = len;
      sp.target = target;
      sp.timer = 2.4 + Math.random() * 1.6;
      if (target > len + 10) play("whoosh", { intensity: 0.25, pitch: 1.8 });
    };

    const tapSpider = () => {
      if (!web) return;
      haptic("tap");
      if (reduced) {
        // no motion: it simply hangs, or is back on its web
        const hy = web.y[web.hub];
        if (sp.mode === "hub") {
          sp.mode = "drop";
          sp.len = sp.target = Math.max(0, maxDrop * 0.7 - hy);
          sp.timer = Infinity;
          sp.x = sp.ox = hubX;
          sp.y = sp.oy = hy + sp.len;
        } else {
          sp.mode = "hub";
          sp.len = 0;
        }
        draw();
        return;
      }
      if (sp.mode === "hub" || sp.mode === "walk" || sp.mode === "bite") startDrop(Math.hypot(sp.x - web.x[web.hub], sp.y - web.y[web.hub]), Math.max(24, (maxDrop - web.y[web.hub]) * (0.7 + Math.random() * 0.3)));
      else if (sp.mode === "drop") sp.mode = "climb";
      wake.current();
    };

    const grab = (lx: number, ly: number) => {
      if (!web || reduced) return;
      sp.mode = "drag";
      drag(lx, ly);
    };
    const drag = (lx: number, ly: number) => {
      if (!web || sp.mode !== "drag") return;
      const y = Math.max(web.y[web.hub] + 2, Math.min(maxDrop, ly));
      const x = clampX(lx, y);
      // remember how it was moving, so letting go throws it into a swing
      sp.ox = sp.x - (x - sp.x) * 0.5;
      sp.oy = sp.y - (y - sp.y) * 0.5;
      sp.x = x;
      sp.y = y;
      sp.len = Math.hypot(sp.x - web.x[web.hub], sp.y - web.y[web.hub]);
      wake.current();
    };
    const release = () => {
      if (sp.mode !== "drag") return;
      startDrop(sp.len, sp.len);
    };

    const brush = (lx: number, ly: number) => {
      pointer.x = lx;
      pointer.y = ly;
      pointer.on = true;
      wake.current();
    };
    const leave = () => {
      pointer.on = false;
      pointer.inside.clear();
    };
    const pluckAny = () => {
      if (!web) return;
      const line = web.radial[Math.floor(Math.random() * N)];
      const i = line[1 + Math.floor(Math.random() * (line.length - 1))];
      pluck(web.x[i], web.y[i], true);
    };
    api.current = { pluck, tapSpider, grab, drag, release, brush, leave, pluckAny };

    /* ---------- physics ---------- */
    const stepWeb = (dt: number) => {
      if (!web) return;
      const { x, y, ox, oy, pin } = web;
      const g = GRAVITY_WEB * dt * dt;
      for (let i = 0; i < x.length; i++) {
        if (pin[i]) continue;
        const vx = (x[i] - ox[i]) * 0.985,
          vy = (y[i] - oy[i]) * 0.985;
        ox[i] = x[i];
        oy[i] = y[i];
        x[i] += vx;
        y[i] += vy + g;
      }
      // a hanging spider tugs the hub down
      if (sp.mode === "drop" || sp.mode === "drag" || sp.mode === "climb") {
        const h = web.hub;
        const dx = sp.x - x[h],
          dy = sp.y - y[h],
          d = Math.hypot(dx, dy) || 1;
        const pull = Math.min(0.5, Math.max(0, d - sp.len) * 0.04 + 0.12);
        x[h] += (dx / d) * pull;
        y[h] += (dy / d) * pull;
      }
      // the cursor is a little round thing the threads have to go around
      if (pointer.on) {
        const rad = Math.max(8, R * 0.06);
        for (let i = 0; i < x.length; i++) {
          if (pin[i]) continue;
          const dx = x[i] - pointer.x,
            dy = y[i] - pointer.y,
            d = Math.hypot(dx, dy);
          if (d < rad && d > 0.001) {
            x[i] = pointer.x + (dx / d) * rad;
            y[i] = pointer.y + (dy / d) * rad;
            if (!pointer.inside.has(i) && web.ring[i] >= 0) {
              pointer.inside.add(i);
              const now = performance.now();
              if (now - pointer.lastNote > 90) {
                pointer.lastNote = now;
                note(i, 0.22);
              }
            }
          } else if (d > rad * 1.6) pointer.inside.delete(i);
        }
      }
      const { la, lb, rest } = web;
      for (let it = 0; it < 8; it++)
        for (let j = 0; j < la.length; j++) {
          const a = la[j],
            b = lb[j];
          const dx = x[b] - x[a],
            dy = y[b] - y[a];
          const d = Math.hypot(dx, dy) || 0.0001;
          const diff = ((d - rest[j]) / d) * 0.5;
          const pa = pin[a],
            pb = pin[b];
          if (!pa && !pb) {
            x[a] += dx * diff;
            y[a] += dy * diff;
            x[b] -= dx * diff;
            y[b] -= dy * diff;
          } else if (!pa) {
            x[a] += dx * diff * 2;
            y[a] += dy * diff * 2;
          } else if (!pb) {
            x[b] -= dx * diff * 2;
            y[b] -= dy * diff * 2;
          }
        }
    };

    const stepSpider = (dt: number) => {
      if (!web) return;
      const hx = web.x[web.hub],
        hy = web.y[web.hub];
      sp.moving = 0;
      if (sp.mode === "hub") {
        sp.x = hx;
        sp.y = hy;
        sp.ang += (Math.PI / 2 - sp.ang) * 0.1;
        // now and then it goes for a look around on its own
        sp.idle -= dt;
        if (sp.idle <= 0 && !reduced) {
          sp.idle = 9 + Math.random() * 7;
          if (Math.random() < 0.45) startDrop(0, Math.max(20, (maxDrop - hy) * (0.35 + Math.random() * 0.25)));
          else {
            // a stroll: out along a thread and back, nothing to bite at the end
            const line = web.radial[Math.floor(Math.random() * N)];
            sendTo(line[Math.min(line.length - 1, 2 + Math.floor(Math.random() * 3))], true);
          }
        }
      } else if (sp.mode === "walk") {
        const t = sp.path[0];
        const tx = web.x[t],
          ty = web.y[t];
        const dx = tx - sp.x,
          dy = ty - sp.y,
          d = Math.hypot(dx, dy);
        const speed = Math.max(70, R * 0.9) * dt;
        sp.moving = 1;
        if (d > 0.5) sp.ang = Math.atan2(dy, dx);
        if (d <= speed) {
          sp.x = tx;
          sp.y = ty;
          sp.path.shift();
          if (!sp.path.length) {
            if (t === web.hub) {
              sp.mode = "hub";
            } else if (sp.timer === -1) {
              sp.timer = 0;
              const line = web.radial.find((l) => l.includes(t))!;
              sp.path = [...line.slice(0, line.indexOf(t)).reverse(), web.hub];
            } else {
              sp.mode = "bite";
              sp.timer = 0.55;
              sp.path = [t];
              play("bat", { pitch: 0.45, intensity: 0.45 });
              caught++;
              if (caught === 1) unlock("web-designer", { title: "Web designer", body: "Pluck the cobweb and the spider comes running", icon: "deepslate", kind: "goal" });
            }
          }
        } else {
          sp.x += (dx / d) * speed;
          sp.y += (dy / d) * speed;
        }
        // its weight dents the thread it is on
        web.y[t] += 0.04;
      } else if (sp.mode === "bite") {
        const t = sp.path[0];
        sp.timer -= dt;
        const k = Math.sin((0.55 - sp.timer) * 28) * 0.8;
        sp.x = web.x[t] + Math.cos(sp.ang) * k;
        sp.y = web.y[t] + Math.sin(sp.ang) * k;
        sp.moving = 0.6;
        if (sp.timer <= 0) {
          const line = web.radial.find((l) => l.includes(t))!;
          sp.path = [...line.slice(0, line.indexOf(t)).reverse(), web.hub];
          sp.mode = "walk";
          sp.timer = 0;
        }
      } else if (sp.mode === "drop" || sp.mode === "climb") {
        if (sp.mode === "drop") {
          // paying out silk until it reaches its depth, then dangling a while
          if (sp.len < sp.target) sp.len = Math.min(sp.target, sp.len + 320 * dt);
          else {
            sp.timer -= dt;
            if (sp.timer <= 0) sp.mode = "climb";
          }
          sp.ang += (Math.PI / 2 - sp.ang) * 0.15;
        } else {
          sp.len -= Math.max(90, R * 0.7) * dt;
          sp.moving = 1;
          sp.ang += (-Math.PI / 2 - sp.ang) * 0.15;
          if (sp.len <= 2) {
            sp.mode = "hub";
            sp.ang = Math.PI / 2;
            return;
          }
        }
        // a weight on a slightly stretchy thread: verlet, so it swings and bobs
        const vx = (sp.x - sp.ox) * 0.992,
          vy = (sp.y - sp.oy) * 0.992;
        sp.ox = sp.x;
        sp.oy = sp.y;
        sp.x += vx;
        sp.y += vy + GRAVITY_SPIDER * dt * dt;
        const dx = sp.x - hx,
          dy = sp.y - hy,
          d = Math.hypot(dx, dy) || 1;
        if (d > sp.len) {
          const k = sp.mode === "climb" ? 1 : 0.35; // climbing pulls it in firmly
          sp.x -= (dx / d) * (d - sp.len) * k;
          sp.y -= (dy / d) * (d - sp.len) * k;
        }
        if (sp.y > maxDrop) sp.y = maxDrop;
        sp.x = clampX(sp.x, sp.y);
        return;
      } else if (sp.mode === "drag") {
        sp.moving = 0.5;
        sp.ang += (Math.PI / 2 - sp.ang) * 0.15;
        // the throw fades if the pointer holds still
        sp.ox += (sp.x - sp.ox) * 0.15;
        sp.oy += (sp.y - sp.oy) * 0.15;
        return;
      }
      sp.ox = sp.x;
      sp.oy = sp.y;
    };

    /* ---------- drawing ---------- */
    const draw = () => {
      if (!web) return;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const c = cell;
      const g = glow;
      // the spider is drawn about 40 px across on any screen
      const sk = c === 2 ? 1.5 : 1.15;
      // silk: barely there in the dark, catching the lamp light once the room is powered
      const rr = Math.round(150 + 95 * g),
        gg = Math.round(152 + 84 * g),
        bb = Math.round(168 + 47 * g);
      const { x, y, la, lb, spiral } = web;
      for (const pass of [0, 1]) {
        ctx.fillStyle = `rgba(${rr},${gg},${bb},${pass ? 0.28 + 0.42 * g : 0.36 + 0.5 * g})`;
        for (let j = 0; j < la.length; j++) if (spiral[j] === pass) line(ctx, x[la[j]] / c, y[la[j]] / c, x[lb[j]] / c, y[lb[j]] / c);
      }
      // dew on the spiral, glinting amber when the lamp is on
      for (let i = 0; i < x.length; i++)
        if (web.dew[i]) {
          ctx.fillStyle = g > 0.5 && (i + Math.floor(performance.now() / 700)) % 5 === 0 ? "#ffc86a" : `rgba(235,240,255,${0.35 + 0.5 * g})`;
          ctx.fillRect(Math.round(x[i] / c), Math.round(y[i] / c), 1, 1);
        }
      // its dragline
      const h = web.hub;
      if (sp.mode === "drop" || sp.mode === "drag" || sp.mode === "climb") {
        ctx.fillStyle = `rgba(${rr},${gg},${bb},${0.45 + 0.4 * g})`;
        line(ctx, x[h] / c, y[h] / c, sp.x / c - Math.cos(sp.ang) * 3.2 * sk, sp.y / c - Math.sin(sp.ang) * 3.2 * sk);
      }
      drawSpider(ctx, sp.x / c, sp.y / c, sp.ang, sp.phase, sp.moving, sk);
      // a faint glow around its eyes in the dark
      if (g < 0.9) {
        ctx.fillStyle = `rgba(255,59,47,${0.22 * (1 - g)})`;
        const ex = sp.x / c + Math.cos(sp.ang) * 2.3 * sk,
          ey = sp.y / c + Math.sin(sp.ang) * 2.3 * sk;
        ctx.fillRect(Math.round(ex - 2), Math.round(ey - 1.5), 4, 3);
      }
      sb.style.transform = `translate(${sp.x - 22}px, ${sp.y - 22}px)`;
    };

    /* ---------- loop: only on screen, and asleep once everything is still ---------- */
    let raf = 0,
      last = 0,
      acc = 0,
      visible = false,
      still = 0;
    const frame = (now: number) => {
      raf = 0;
      if (!visible || !web) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      glow += ((lit.current ? 1 : 0) - glow) * Math.min(1, dt * 3);
      if (!reduced) {
        acc += dt;
        let steps = 0;
        while (acc >= STEP && steps < 6) {
          stepWeb(STEP);
          stepSpider(STEP);
          acc -= STEP;
          steps++;
        }
        if (steps === 6) acc = 0;
        sp.phase += dt * 14 * sp.moving;
      } else stepSpider(0);
      draw();
      // sleep when the web has settled and the spider is resting (the idle timer wakes it)
      let energy = 0;
      for (let i = 0; i < web.x.length; i++) energy = Math.max(energy, Math.abs(web.x[i] - web.ox[i]) + Math.abs(web.y[i] - web.oy[i]));
      const quiet = energy < 0.01 && sp.mode === "hub" && !pointer.on && Math.abs(glow - (lit.current ? 1 : 0)) < 0.01;
      still = quiet ? still + dt : 0;
      if (reduced && Math.abs(glow - (lit.current ? 1 : 0)) < 0.01) return;
      if (still > 0.6 && !reduced && sp.idle > 0) {
        // wake for its next look around, and to twinkle the dew now and then
        setTimeout(() => wake.current(), Math.min(sp.idle * 1000, 700));
        sp.idle -= 0.7;
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    wake.current = () => {
      if (!raf && visible) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) wake.current();
    });
    io.observe(el);
    measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(section);
    addEventListener("resize", measure);
    // fonts change the heading's size
    document.fonts?.ready.then(measure);
    draw();

    return () => {
      io.disconnect();
      ro.disconnect();
      removeEventListener("resize", measure);
      cancelAnimationFrame(raf);
      raf = 0;
      visible = false;
      api.current = null;
      wake.current = () => {};
    };
  }, [side, seed, right]);

  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const dragging = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  return (
    <div ref={wrap} data-cobweb={side} className={`pointer-events-none absolute top-0 z-[3] overflow-hidden ${right ? "right-0" : "left-0"}`} style={{ width: 0, height: 0 }}>
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full [image-rendering:pixelated]" />
      <button
        ref={webBtn}
        type="button"
        aria-label={right ? "Pluck the cobweb" : "Pluck the cobweb on the left"}
        className={`pointer-events-auto absolute top-0 ${right ? "right-0" : "left-0"} cursor-pointer touch-pan-y outline-none focus-visible:shadow-[inset_0_0_0_2px_#ffc86a]`}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return;
          const [x, y] = local(e);
          api.current?.brush(x, y);
        }}
        onPointerLeave={() => api.current?.leave()}
        onPointerDown={(e) => {
          const [x, y] = local(e);
          api.current?.pluck(x, y, true);
        }}
        onClick={(e) => e.detail === 0 && api.current?.pluckAny()}
      />
      <button
        ref={spiderBtn}
        type="button"
        aria-label={`${right ? "Spider" : "Spider on the left"}: drop it on its thread, or drag it to swing`}
        data-lenis-prevent-touch
        className="pointer-events-auto absolute top-0 left-0 size-11 cursor-grab touch-none rounded-full outline-none focus-visible:shadow-[0_0_0_2px_#ffc86a] active:cursor-grabbing"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = { x: e.clientX, y: e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          const d = dragging.current;
          if (!d) return;
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
          const [x, y] = local(e);
          if (!d.moved) api.current?.grab(x, y);
          d.moved = true;
          api.current?.drag(x, y);
        }}
        onPointerUp={() => {
          const d = dragging.current;
          dragging.current = null;
          if (!d) return;
          if (d.moved) api.current?.release();
          else api.current?.tapSpider();
        }}
        onPointerCancel={() => {
          dragging.current = null;
          api.current?.release();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            api.current?.tapSpider();
          }
        }}
      />
    </div>
  );
}
