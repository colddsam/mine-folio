"use client";
"use no memo";

import { useEffect, useRef, useState } from "react";
import { unlock } from "@/lib/game";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { useRoomPower } from "../ui/Redstone";
import { drawSpider, line, spin, type Side, type Web } from "./Cobweb";

/*
 * The bottom corners of a room, where the wall meets the floor: a web in each, with its spider,
 * and fireflies drifting about the floor in lamp amber.
 *
 * Fireflies are drawn to a cursor or finger, like moths to light, so you can lead one into a web
 * or away from it. One that touches a web sticks and struggles (the web shakes), and the spider
 * feels it and runs out along the threads to wrap it in silk. Tap a stuck firefly before the
 * spider gets there to free it: a thread snaps, and the spider later goes back and spins it again.
 *
 * The floor line is worked out from the room's mob strip (its camera puts the top of the ground
 * blocks about 1.2 blocks above the strip's bottom edge), and each web is sized to the empty space
 * in its corner, so nothing covers text on any screen.
 */

const CELL = 2;
const STEP = 1 / 120;

type Corner = {
  side: Side;
  web: Web;
  broken: Set<number>; // links snapped by a rescue
  mending: { link: number; t: number } | null;
  spider: { x: number; y: number; ang: number; phase: number; moving: number; mode: "hub" | "walk" | "wrap"; path: number[]; then: "wrap" | "mend" | null; timer: number; idle: number };
  cocoons: number[]; // nodes with a wrapped firefly hanging from them
  box: { l: number; t: number; r: number; b: number };
};
type Fly = { x: number; y: number; vx: number; vy: number; tx: number; ty: number; t: number; mode: "fly" | "stuck" | "flee" | "wrapped"; corner: number; node: number; safe: number; wrap: number };

export function Fireflies() {
  const powered = useRoomPower();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lit = useRef(powered);
  const keyAct = useRef<() => void>(() => {});
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    lit.current = powered;
  }, [powered]);

  useEffect(() => {
    const el = wrap.current,
      cv = canvas.current;
    const section = el?.closest("section");
    if (!el || !cv || !section) return;
    const ctx = cv.getContext("2d")!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0,
      floorY = 0, // the top of the floor blocks, in room px
      top = 0, // the canvas starts here (room px)
      regionTop = 0, // fireflies keep below this
      text: { l: number; t: number; r: number; b: number }[] = [];
    let corners: Corner[] = [];
    const flies: Fly[] = [];
    let spawnIn = 0,
      wasStuck = false;
    const pointer = { x: 0, y: 0, on: false, mouse: true, lastNote: 0 };

    /* ---------- measuring the room ---------- */
    const measure = () => {
      const sr = section.getBoundingClientRect();
      const habitat = section.querySelector('[role="img"]') as HTMLElement | null;
      const column = section.querySelector("[data-heading]")?.parentElement;
      if (!habitat || !column) return;
      W = sr.width;
      const hr = habitat.getBoundingClientRect();
      const lift = parseFloat(getComputedStyle(habitat).paddingTop) || 0;
      const zoom = Math.max(26, Math.min(58, (hr.height - lift) / 3.4));
      floorY = Math.round(hr.bottom - sr.top - 1.2 * zoom);

      // what must stay clear: the content above the floor (text exactly, the gallery as a block)
      const range = document.createRange();
      const boxes: { l: number; t: number; r: number; b: number }[] = [];
      text = [];
      for (const c of Array.from(column.children)) {
        if (c.matches("[data-heading]")) continue;
        let b: DOMRect;
        if (c.tagName === "P") {
          range.selectNodeContents(c);
          b = range.getBoundingClientRect();
          text.push({ l: b.left - sr.left, t: b.top - sr.top, r: b.right - sr.left, b: b.bottom - sr.top });
        } else b = c.getBoundingClientRect();
        if (b.width) boxes.push({ l: b.left - sr.left, t: b.top - sr.top, r: b.right - sr.left, b: b.bottom - sr.top });
      }
      // fireflies roam below the gallery (around the note under it, never over its text)
      const contentBottom = Math.max(0, ...Array.from(column.children, (c) => (c.matches("[data-heading]") || c.tagName === "P" ? 0 : c.getBoundingClientRect().bottom - sr.top)));
      regionTop = Math.min(contentBottom + 8, floorY - 110);

      // a web in each bottom corner, as big as its corner allows
      const maxR = Math.round(Math.max(100, Math.min(240, W * 0.2)));
      const next: Corner[] = [];
      (["left", "right"] as Side[]).forEach((side, k) => {
        let R = maxR;
        for (let pass = 0; pass < 2; pass++) {
          const l = side === "left" ? 0 : W - R,
            r = side === "left" ? R : W;
          for (const b of boxes) if (b.r > l && b.l < r && b.b > floorY - R) R = Math.min(R, floorY - b.b - 12);
        }
        R = Math.round(R);
        if (R < 70) return;
        const old = corners.find((c) => c.side === side);
        if (old && Math.abs(old.box.r - old.box.l - R) < 2 && Math.abs(old.box.b - floorY) < 2) {
          next.push(old);
          return;
        }
        const web = spin(R, W, side, 37 + k * 11, [], floorY);
        const hub = web.hub;
        next.push({
          side,
          web,
          broken: new Set(),
          mending: null,
          spider: { x: web.x[hub], y: web.y[hub], ang: -Math.PI / 2, phase: 0, moving: 0, mode: "hub", path: [], then: null, timer: 0, idle: 6 + k * 3 },
          cocoons: [],
          box: { l: side === "left" ? 0 : W - R, t: floorY - R, r: side === "left" ? R : W, b: floorY },
        });
      });
      corners = next;
      for (const f of flies) if ((f.mode === "stuck" || f.mode === "wrapped") && !corners[f.corner]) f.mode = "fly";

      top = Math.max(0, Math.min(regionTop, ...corners.map((c) => c.box.t)) - 16);
      const h = floorY + 6 - top;
      el.style.top = `${top}px`;
      cv.width = Math.ceil(W / CELL);
      cv.height = Math.max(1, Math.ceil(h / CELL));
      cv.style.width = `${cv.width * CELL}px`;
      cv.style.height = `${cv.height * CELL}px`;
      el.style.height = `${cv.height * CELL}px`;

      // fireflies: 3 on phones, 4 on tablets, 6 on wide screens
      const want = W < 640 ? 3 : W < 1100 ? 4 : 6;
      while (flies.length < want) flies.push(newFly(flies.length));
      flies.length = want;
      for (const f of flies) if (f.mode === "fly") clampFly(f);
      draw();
    };

    const randomSpot = () => {
      for (let k = 0; k < 30; k++) {
        const x = 16 + Math.random() * (W - 32),
          y = regionTop + 10 + Math.random() * Math.max(10, floorY - regionTop - 30);
        if (!text.some((b) => x > b.l - 16 && x < b.r + 16 && y > b.t - 16 && y < b.b + 16)) return [x, y] as const;
      }
      return [W / 2, floorY - 40] as const;
    };
    function newFly(i: number): Fly {
      const [x, y] = randomSpot();
      return { x, y, vx: 0, vy: 0, tx: x, ty: y, t: i * 1.7, mode: "fly", corner: -1, node: -1, safe: 1.5, wrap: 0 };
    }
    function clampFly(f: Fly) {
      f.x = Math.max(8, Math.min(W - 8, f.x));
      f.y = Math.max(regionTop, Math.min(floorY - 6, f.y));
    }

    /* ---------- the spider walks its threads ---------- */
    const pathTo = (c: Corner, node: number) => {
      const w = c.web;
      const ri = w.radial.findIndex((l) => l.includes(node));
      if (ri < 0) return null;
      const upto = Math.min(w.radial[ri].indexOf(node), w.reach[ri] - 1);
      if (upto < 0) return null;
      const out = w.radial[ri].slice(0, upto + 1);
      return c.spider.mode === "hub" ? out : [w.hub, ...out];
    };
    const sendSpider = (c: Corner, node: number, then: "wrap" | "mend" | null) => {
      const p = pathTo(c, node);
      if (!p) return;
      c.spider.path = p;
      c.spider.mode = "walk";
      c.spider.then = then;
    };
    const home = (c: Corner) => {
      const s = c.spider;
      const last = s.path[s.path.length - 1] ?? nearestNode(c, s.x, s.y);
      const ri = c.web.radial.findIndex((l) => l.includes(last));
      s.path = ri < 0 ? [c.web.hub] : [...c.web.radial[ri].slice(0, c.web.radial[ri].indexOf(last)).reverse(), c.web.hub];
      s.mode = "walk";
      s.then = null;
    };
    /** the closest point of the web the spider can walk to (along a radial, before any cut) */
    const nearestReachable = (c: Corner, x: number, y: number) => {
      const w = c.web;
      let best = w.hub,
        bd = Infinity;
      w.radial.forEach((l, ri) => {
        for (let k = 0; k < w.reach[ri]; k++) {
          const d = Math.hypot(w.x[l[k]] - x, w.y[l[k]] - y);
          if (d < bd) {
            bd = d;
            best = l[k];
          }
        }
      });
      return best;
    };
    const nearestNode = (c: Corner, x: number, y: number) => {
      const w = c.web;
      let best = w.hub,
        bd = Infinity;
      for (let i = 0; i < w.x.length; i++) {
        if (w.pin[i]) continue;
        const d = Math.hypot(w.x[i] - x, w.y[i] - y);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    };

    /* ---------- a firefly touching a thread ---------- */
    const touching = (c: Corner, x: number, y: number) => {
      const w = c.web;
      if (x < c.box.l || x > c.box.r || y < c.box.t - 4 || y > c.box.b) return false;
      for (let j = 0; j < w.la.length; j++) {
        if (c.broken.has(j)) continue;
        const ax = w.x[w.la[j]],
          ay = w.y[w.la[j]],
          bx = w.x[w.lb[j]],
          by = w.y[w.lb[j]];
        const dx = bx - ax,
          dy = by - ay,
          L = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L));
        if (Math.hypot(ax + dx * t - x, ay + dy * t - y) < 2.5) return true;
      }
      return false;
    };

    const free = (f: Fly, byHand: boolean) => {
      const c = corners[f.corner];
      if (c) {
        // the thread it was caught on snaps
        const w = c.web;
        for (let j = 0; j < w.la.length; j++)
          if ((w.la[j] === f.node || w.lb[j] === f.node) && w.spiral[j]) {
            c.broken.add(j);
            break;
          }
        // the spider gives up and goes back to the middle
        if ((c.spider.then === "wrap" && c.spider.path.at(-1) === f.node) || c.spider.mode === "wrap") {
          c.spider.mode = "walk";
          c.spider.then = null;
          c.spider.path = [c.web.hub];
        }
      }
      f.mode = "flee";
      f.safe = 2.5;
      f.vy = -160;
      f.vx = (Math.random() - 0.5) * 120;
      f.corner = -1;
      f.node = -1;
      if (byHand) {
        play("pop", { pitch: 1.4, intensity: 0.4 });
        haptic("tap");
        unlock("firefly", { title: "Firefly rescuer", body: "Free a firefly from a web before the spider gets it", icon: "glow", kind: "goal" });
      }
    };

    /* ---------- the simulation ---------- */
    const stepWebs = (dt: number) => {
      const g = 40 * dt * dt;
      for (const c of corners) {
        const { x, y, ox, oy, pin, la, lb, rest } = c.web;
        for (let i = 0; i < x.length; i++) {
          if (pin[i]) continue;
          const vx = (x[i] - ox[i]) * 0.985,
            vy = (y[i] - oy[i]) * 0.985;
          ox[i] = x[i];
          oy[i] = y[i];
          x[i] += vx;
          y[i] += vy + g;
          if (pointer.on && pointer.mouse) {
            const dx = x[i] - pointer.x,
              dy = y[i] - pointer.y,
              d = Math.hypot(dx, dy);
            if (d < 9 && d > 0.01) {
              x[i] = pointer.x + (dx / d) * 9;
              y[i] = pointer.y + (dy / d) * 9;
              const now = performance.now();
              if (now - pointer.lastNote > 110 && c.web.ring[i] >= 0) {
                pointer.lastNote = now;
                play("note", { pitch: [2, 5 / 3, 3 / 2, 5 / 4, 9 / 8, 1, 5 / 6][Math.min(6, c.web.ring[i])] * 1.5, intensity: 0.2 });
              }
            }
          }
        }
        for (let it = 0; it < 8; it++)
          for (let j = 0; j < la.length; j++) {
            if (c.broken.has(j) && c.mending?.link !== j) continue;
            const a = la[j],
              b = lb[j];
            const dx = x[b] - x[a],
              dy = y[b] - y[a];
            const d = Math.hypot(dx, dy) || 0.0001;
            const diff = ((d - rest[j]) / d) * 0.5;
            if (!pin[a]) {
              x[a] += dx * diff * (pin[b] ? 2 : 1);
              y[a] += dy * diff * (pin[b] ? 2 : 1);
            }
            if (!pin[b]) {
              x[b] -= dx * diff * (pin[a] ? 2 : 1);
              y[b] -= dy * diff * (pin[a] ? 2 : 1);
            }
          }
      }
    };

    const stepSpiders = (dt: number) => {
      for (const c of corners) {
        const s = c.spider,
          w = c.web;
        s.moving = 0;
        if (s.mode === "hub") {
          s.x = w.x[w.hub];
          s.y = w.y[w.hub];
          s.ang += (-Math.PI / 2 - s.ang) * Math.min(1, dt * 6); // waits head up, watching
          const waiting = flies.find((f) => f.mode === "stuck" && corners[f.corner] === c);
          if (waiting) sendSpider(c, waiting.node, "wrap");
          else if (c.broken.size && !c.mending) {
            const j = c.broken.values().next().value as number;
            sendSpider(c, w.la[j] === w.hub ? w.lb[j] : w.la[j], "mend");
          } else if ((s.idle -= dt) <= 0) {
            // a look around now and then
            s.idle = 8 + Math.random() * 8;
            const l = w.radial[Math.floor(Math.random() * w.radial.length)];
            sendSpider(c, l[Math.min(l.length - 1, 2)], null);
          }
        } else if (s.mode === "walk") {
          const t = s.path[0];
          const dx = w.x[t] - s.x,
            dy = w.y[t] - s.y,
            d = Math.hypot(dx, dy);
          const sp = Math.max(80, (c.box.r - c.box.l) * 0.9) * dt * (s.then === "wrap" ? 1.5 : 1);
          s.moving = 1;
          if (d > 0.5) s.ang = Math.atan2(dy, dx);
          if (d <= sp) {
            s.x = w.x[t];
            s.y = w.y[t];
            s.path.shift();
            if (!s.path.length) {
              if (t === w.hub) s.mode = "hub";
              else if (s.then === "wrap") {
                s.mode = "wrap";
                s.timer = 1.1;
                s.path = [t];
              } else if (s.then === "mend") {
                const j = [...c.broken].find((k) => w.la[k] === t || w.lb[k] === t);
                if (j !== undefined) c.mending = { link: j, t: 0 };
                s.mode = "wrap"; // stands there spinning while the thread is laid
                s.timer = 0.6;
                s.path = [t];
              } else {
                s.path = [t];
                home(c);
              }
            }
          } else {
            s.x += (dx / d) * sp;
            s.y += (dy / d) * sp;
          }
        } else if (s.mode === "wrap") {
          const t = s.path[0];
          s.timer -= dt;
          const k = Math.sin(s.timer * 30) * 0.7;
          s.x = w.x[t] + Math.cos(s.ang) * k;
          s.y = w.y[t] + Math.sin(s.ang) * k;
          s.moving = 0.7;
          if (c.mending) c.mending.t = Math.min(1, c.mending.t + dt / 0.6);
          const prey = flies.find((f) => f.mode === "stuck" && corners[f.corner] === c && f.node === t);
          if (prey) prey.wrap = Math.min(1, 1 - s.timer / 1.1);
          if (s.timer <= 0) {
            if (c.mending) {
              c.broken.delete(c.mending.link);
              c.mending = null;
            }
            if (prey) {
              // wrapped: it stays hung in the web, and another firefly comes along later
              prey.mode = "wrapped";
              c.cocoons.push(t);
              if (c.cocoons.length > 3) c.cocoons.shift();
              play("page", { pitch: 1.6, intensity: 0.3 });
              spawnIn = 3 + Math.random() * 3;
            }
            home(c);
          }
        }
        s.phase += dt * 16 * s.moving;
      }
    };

    const stepFlies = (dt: number) => {
      for (const f of flies) {
        f.t += dt;
        f.safe = Math.max(0, f.safe - dt);
        if (f.mode === "wrapped") continue;
        if (f.mode === "stuck") {
          const c = corners[f.corner];
          if (!c) {
            f.mode = "fly";
            continue;
          }
          f.x = c.web.x[f.node];
          f.y = c.web.y[f.node];
          // it struggles, and the web shakes with it
          if (Math.random() < dt * 9) {
            c.web.ox[f.node] = c.web.x[f.node] + (Math.random() - 0.5) * 3;
            c.web.oy[f.node] = c.web.y[f.node] + (Math.random() - 0.5) * 3;
          }
          continue;
        }
        // drawn to the pointer like a moth to a light; otherwise drifting from spot to spot
        if (pointer.on && pointer.y > regionTop - 60 && Math.hypot(pointer.x - f.x, pointer.y - f.y) < 280 && f.mode !== "flee") {
          const a = f.t * 2.4 + flies.indexOf(f) * 2;
          f.tx = pointer.x + Math.cos(a) * 16;
          f.ty = pointer.y + Math.sin(a) * 10;
        } else if (Math.hypot(f.tx - f.x, f.ty - f.y) < 10) {
          [f.tx, f.ty] = randomSpot();
        }
        const max = f.mode === "flee" ? 170 : 62;
        const dx = f.tx - f.x,
          dy = f.ty - f.y,
          d = Math.hypot(dx, dy) || 1;
        f.vx += ((dx / d) * 140 + (Math.random() - 0.5) * 260) * dt;
        f.vy += ((dy / d) * 140 + (Math.random() - 0.5) * 260) * dt;
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > max) {
          f.vx *= max / sp;
          f.vy *= max / sp;
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        if (f.mode === "flee" && f.safe < 1.5) f.mode = "fly";
        // never over text: slide out of it
        for (const b of text)
          if (f.x > b.l - 8 && f.x < b.r + 8 && f.y > b.t - 8 && f.y < b.b + 8) {
            const out = [f.x - (b.l - 8), b.r + 8 - f.x, f.y - (b.t - 8), b.b + 8 - f.y];
            const k = out.indexOf(Math.min(...out));
            if (k === 0) f.x = b.l - 8;
            else if (k === 1) f.x = b.r + 8;
            else if (k === 2) f.y = b.t - 8;
            else f.y = b.b + 8;
          }
        clampFly(f);
        // caught?
        if (f.safe > 0) continue;
        corners.forEach((c, ci) => {
          if (f.mode !== "fly" || !touching(c, f.x, f.y)) return;
          f.mode = "stuck";
          f.corner = ci;
          f.node = nearestReachable(c, f.x, f.y);
          f.wrap = 0;
          c.web.ox[f.node] = c.web.x[f.node] - f.vx * 0.02;
          c.web.oy[f.node] = c.web.y[f.node] - f.vy * 0.02;
          play("note", { pitch: 0.75, intensity: 0.35 });
          if (c.spider.mode !== "wrap" && c.spider.then !== "wrap") sendSpider(c, f.node, "wrap");
        });
      }
      // a new firefly drifts in to replace a wrapped one
      if (spawnIn > 0 && (spawnIn -= dt) <= 0) {
        const i = flies.findIndex((f) => f.mode === "wrapped");
        if (i >= 0) {
          const f = newFly(i);
          f.x = Math.random() < 0.5 ? -6 : W + 6;
          flies[i] = f;
          if (flies.some((x) => x.mode === "wrapped")) spawnIn = 4;
        }
      }
      const now = flies.some((f) => f.mode === "stuck");
      if (now !== wasStuck) setStuck((wasStuck = now));
    };

    /* ---------- drawing ---------- */
    const draw = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const g = lit.current ? 1 : 0.4;
      const Y = (y: number) => (y - top) / CELL;
      for (const c of corners) {
        const w = c.web;
        for (const pass of [0, 1]) {
          ctx.fillStyle = `rgba(${Math.round(150 + 95 * g)},${Math.round(152 + 84 * g)},${Math.round(168 + 47 * g)},${pass ? 0.28 + 0.42 * g : 0.36 + 0.5 * g})`;
          for (let j = 0; j < w.la.length; j++) {
            if (w.spiral[j] !== pass) continue;
            const a = w.la[j],
              b = w.lb[j];
            if (c.broken.has(j)) {
              if (c.mending?.link !== j) continue;
              const t = c.mending.t;
              line(ctx, w.x[a] / CELL, Y(w.y[a]), (w.x[a] + (w.x[b] - w.x[a]) * t) / CELL, Y(w.y[a] + (w.y[b] - w.y[a]) * t));
              continue;
            }
            line(ctx, w.x[a] / CELL, Y(w.y[a]), w.x[b] / CELL, Y(w.y[b]));
          }
        }
        // wrapped fireflies, each in a little silk bundle
        for (const n of c.cocoons) {
          const x = Math.round(w.x[n] / CELL),
            y = Math.round(Y(w.y[n]));
          ctx.fillStyle = "#e9e4d8";
          ctx.fillRect(x - 1, y, 2, 3);
          ctx.fillStyle = "#bdb6a6";
          ctx.fillRect(x, y + 1, 1, 2);
        }
        drawSpider(ctx, c.spider.x / CELL, Y(c.spider.y), c.spider.ang, c.spider.phase, c.spider.moving, 1.3);
      }
      // fireflies: a bright core in a soft amber halo, pulsing
      for (const f of flies) {
        if (f.mode === "wrapped") continue;
        const x = Math.round(f.x / CELL),
          y = Math.round(Y(f.y));
        const pulse = f.mode === "stuck" ? (Math.sin(f.t * 20) > 0 ? 1 : 0.4) : 0.55 + 0.45 * Math.sin(f.t * 2.2);
        const a = pulse * (1 - f.wrap * 0.8);
        ctx.fillStyle = `rgba(255,200,106,${0.22 * a})`;
        ctx.fillRect(x - 2, y - 1, 5, 3);
        ctx.fillRect(x - 1, y - 2, 3, 5);
        ctx.fillStyle = `rgba(255,214,120,${0.55 * a})`;
        ctx.fillRect(x - 1, y, 3, 1);
        ctx.fillRect(x, y - 1, 1, 3);
        ctx.fillStyle = `rgba(255,246,200,${Math.max(0.35, a)})`;
        ctx.fillRect(x, y, 1, 1);
        if (f.wrap > 0) {
          ctx.fillStyle = `rgba(233,228,216,${f.wrap})`;
          ctx.fillRect(x - 1, y - 1, 2, 3);
        }
      }
    };

    /* ---------- input, on the room, never blocking it ---------- */
    const at = (e: PointerEvent) => {
      const sr = section.getBoundingClientRect();
      return [e.clientX - sr.left, e.clientY - sr.top] as const;
    };
    const onMove = (e: PointerEvent) => {
      [pointer.x, pointer.y] = at(e);
      pointer.on = true;
      pointer.mouse = e.pointerType === "mouse";
    };
    const onDown = (e: PointerEvent) => {
      const [x, y] = at(e);
      pointer.x = x;
      pointer.y = y;
      pointer.on = true;
      pointer.mouse = e.pointerType === "mouse";
      if (y < regionTop - 30) return;
      const caught = flies.find((f) => f.mode === "stuck" && Math.hypot(f.x - x, f.y - y) < 26);
      if (caught) return free(caught, true);
      // a tap on a spider startles it off for a quick look around
      for (const c of corners)
        if (c.spider.mode === "hub" && Math.hypot(c.spider.x - x, c.spider.y - y) < 22) {
          const l = c.web.radial[Math.floor(Math.random() * c.web.radial.length)];
          sendSpider(c, l[l.length - 1], null);
          haptic("tick");
        }
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") pointer.on = false;
    };
    const onLeave = () => (pointer.on = false);

    keyAct.current = () => {
      const caught = flies.find((f) => f.mode === "stuck");
      if (caught) return free(caught, true);
      // send a firefly toward a web
      const c = corners[Math.floor(Math.random() * corners.length)];
      const f = flies.find((x) => x.mode === "fly");
      if (c && f) {
        f.tx = c.web.x[c.web.hub];
        f.ty = c.web.y[c.web.hub];
        f.safe = 0;
      }
    };

    /* ---------- the loop ---------- */
    let raf = 0,
      last = 0,
      acc = 0,
      visible = false;
    const frame = (now: number) => {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      acc += dt;
      let n = 0;
      while (acc >= STEP && n < 6) {
        stepWebs(STEP);
        acc -= STEP;
        n++;
      }
      if (n === 6) acc = 0;
      stepSpiders(dt);
      stepFlies(dt);
      draw();
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf && !reduced) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
      if (reduced) draw();
    });
    io.observe(el);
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
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerdown", onDown);
      section.removeEventListener("pointerup", onUp);
      section.removeEventListener("pointercancel", onUp);
      section.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div ref={wrap} className="pointer-events-none absolute inset-x-0 z-[3] overflow-hidden" style={{ top: 0, height: 0 }}>
      <canvas ref={canvas} aria-hidden className="absolute top-0 left-0 [image-rendering:pixelated]" />
      {/* for keyboards: shows itself only when focused */}
      <button
        type="button"
        onClick={() => keyAct.current()}
        className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 bg-black/80 px-3 py-1.5 font-display text-[13px] text-white opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#ffc86a]"
      >
        {stuck ? "Free the firefly caught in a web" : "Send a firefly toward a web"}
      </button>
    </div>
  );
}
