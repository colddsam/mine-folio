"use client";

import { useEffect, useRef, useState } from "react";
import { unlock } from "@/lib/game";
import { haptic } from "@/lib/haptics";
import { panAt, play, type Material } from "@/lib/sound";

/**
 * The layer between the dirt (About) and the stone (Skills): three rows of real blocks you can
 * mine. Hold a block and it cracks at the speed its hardness allows. Gravel and sand obey
 * gravity: take away what holds them up and the column above falls and lands with a thud.
 * Ores drop items that pop out, bounce and settle, and your cursor picks them up as it passes.
 * Mobs live here too, under the same physics. A slime hops after your cursor (high enough to get
 * out of a one-block hole, never out of the box); tap it and it splits, tap a small one and it
 * leaves a slimeball. Silverfish scuttle along the floor, run from your cursor and burrow into
 * stone; some stone already hides one, and mining it lets it out, as in the game.
 * Everything you dig stays dug for the visit.
 */

type Kind = "dirt" | "coarse_dirt" | "gravel" | "sand" | "stone" | "andesite" | "granite" | "coal_ore" | "copper_ore" | "iron_ore" | "diamond_ore";
type Drop = { name: string; color: string; light: string };
const INFO: Record<Kind, { hard: number; mat: Material; fall?: boolean; drop?: Drop }> = {
  dirt: { hard: 0.4, mat: "soft" },
  coarse_dirt: { hard: 0.45, mat: "soft" },
  gravel: { hard: 0.45, mat: "soft", fall: true },
  sand: { hard: 0.4, mat: "soft", fall: true },
  stone: { hard: 0.9, mat: "stone" },
  andesite: { hard: 0.9, mat: "stone" },
  granite: { hard: 0.9, mat: "stone" },
  coal_ore: { hard: 1.1, mat: "stone", drop: { name: "Coal", color: "#2a2a2e", light: "#5a5a62" } },
  copper_ore: { hard: 1.1, mat: "stone", drop: { name: "Raw copper", color: "#c56a3e", light: "#f0a070" } },
  iron_ore: { hard: 1.3, mat: "stone", drop: { name: "Raw iron", color: "#c49a7c", light: "#ecd2bc" } },
  diamond_ore: { hard: 1.6, mat: "stone", drop: { name: "Diamond", color: "#2ccfc4", light: "#b8fff8" } },
};
const KINDS = Object.keys(INFO) as Kind[];
type Loot = Kind | "slimeball";
const SLIMEBALL: Drop = { name: "Slimeball", color: "#5fae3e", light: "#b6ee8a" };
const dropOf = (k: Loot) => (k === "slimeball" ? SLIMEBALL : (INFO[k].drop as Drop));
const HOSTS: Kind[] = ["stone", "andesite", "granite"]; // what silverfish can hide in
const COLS = 96;
const ROWS = 3;
const TOP = 56; // transparent sky above the band, so popped items can fly up out of it
const G_BLOCK = 20; // blocks/s² for falling gravel and sand
const G_ITEM = 1500; // px/s² for dropped items
const G_MOB = 37; // blocks/s² for mobs (the same pull as items, at 40 px a block)

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// the same layer every visit: dirt and gravel on top, stone and ores below, a diamond every 29 columns
function makeGrid(): (Kind | null)[][] {
  const r = rng(56);
  const pick = (t: [Kind, number][]) => {
    let v = r();
    for (const [k, w] of t) if ((v -= w) < 0) return k;
    return t[t.length - 1][0];
  };
  return Array.from({ length: COLS }, (_, c) => [
    pick([["dirt", 0.55], ["coarse_dirt", 0.15], ["gravel", 0.22], ["sand", 0.08]]),
    pick([["gravel", 0.22], ["dirt", 0.14], ["stone", 0.42], ["andesite", 0.08], ["coal_ore", 0.1], ["copper_ore", 0.04]]),
    c % 29 === 9 ? "diamond_ore" : pick([["stone", 0.5], ["andesite", 0.12], ["granite", 0.08], ["coal_ore", 0.12], ["iron_ore", 0.12], ["gravel", 0.06]]),
  ]);
}

function makeInfested(grid: (Kind | null)[][]) {
  const r = rng(40);
  return grid.map((col) => col.map((k, row) => row > 0 && !!k && HOSTS.includes(k) && r() < 0.12));
}

// cracks spread out from the middle of the block, one pixel at a time
const CRACK = (() => {
  const r = rng(7);
  const out: [number, number][] = [];
  const seen = new Set<string>();
  const walkers: [number, number][] = [[8, 8]];
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  while (out.length < 90) {
    const w = walkers[Math.floor(r() * walkers.length)];
    const d = steps[Math.floor(r() * 8)];
    w[0] = Math.max(0, Math.min(15, w[0] + d[0]));
    w[1] = Math.max(0, Math.min(15, w[1] + d[1]));
    const key = `${w[0]},${w[1]}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push([w[0], w[1]]);
    }
    if (r() < 0.06 && walkers.length < 6) walkers.push([w[0], w[1]]);
  }
  return out;
})();

// a 6×6 pixel lump for a dropped item (1 = body, 2 = highlight)
const LUMP = ["001100", "012210", "122111", "111111", "011110", "001100"];

type Fall = { c: number; k: Kind; y: number; vy: number };
type Item = { k: Loot; x: number; y: number; vx: number; vy: number; born: number; pull: boolean };
// mobs live in block units (x across the band, y = feet, 0 = the band's top surface), so they
// keep their place when the band is resized
type Mob = { kind: "slime" | "silverfish"; size: number; x: number; y: number; vx: number; vy: number; ground: boolean; next: number; squash: number; dir: number };
const SLIME = (x: number, y: number, size = 0.6): Mob => ({ kind: "slime", size, x, y, vx: 0, vy: 0, ground: false, next: 0, squash: 0, dir: 1 });
const FISH = (x: number, y: number): Mob => ({ kind: "silverfish", size: 0.55, x, y, vx: 0, vy: 0, ground: false, next: 0, squash: 0, dir: Math.random() < 0.5 ? -1 : 1 });
type Part = { x: number; y: number; vx: number; vy: number; life: number; color: string; s: number };
type Txt = { s: string; x: number; y: number; t: number };
type Sim = { grid: (Kind | null)[][]; inf: boolean[][]; falling: Fall[]; items: Item[]; parts: Part[]; texts: Txt[]; mobs: Mob[]; noSlime: number };

export function Strata() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  const [inv, setInv] = useState<Partial<Record<Loot, number>>>({});

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext("2d");
    if (!cv || !ctx) return;
    const sim = (simRef.current ??= (() => {
      const grid = makeGrid();
      return { grid, inf: makeInfested(grid), falling: [], items: [], parts: [], texts: [], mobs: [SLIME(5.5, 0), FISH(9.5, 0), FISH(15.5, 0)], noSlime: 0 };
    })());
    const { grid, inf } = sim;
    const font = getComputedStyle(cv).fontFamily;

    // textures, plus a few sampled colours of each for break particles
    const tex = {} as Record<Kind, HTMLImageElement>;
    const palette = {} as Record<Kind, string[]>;
    const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    for (const k of KINDS) {
      const img = new Image();
      img.src = `/textures/${k}.png`;
      img.onload = () => {
        if (!probe) return;
        probe.canvas.width = img.width;
        probe.canvas.height = img.height;
        probe.drawImage(img, 0, 0);
        const d = probe.getImageData(0, 0, img.width, img.height).data;
        palette[k] = Array.from({ length: 8 }, (_, i) => {
          const p = (((i * 37) % (img.width * img.height)) * 4) | 0;
          return `rgb(${d[p]},${d[p + 1]},${d[p + 2]})`;
        });
      };
      tex[k] = img;
    }

    let W = 0,
      H = 0,
      S = 40,
      cols = 0,
      ox = 0;
    const resize = () => {
      W = cv.clientWidth;
      H = cv.clientHeight;
      S = (H - TOP) / ROWS;
      cols = Math.min(COLS, Math.ceil(W / S) + 1);
      ox = Math.floor((W - cols * S) / 2);
      const dpr = Math.min(2, devicePixelRatio || 1);
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(cv);

    const cellAt = (x: number, y: number) => {
      const c = Math.floor((x - ox) / S),
        r = Math.floor((y - TOP) / S);
      return c >= 0 && c < cols && r >= 0 && r < ROWS ? { c, r } : null;
    };
    // solid for items: blocks, the stone below the band and the edges of the screen
    const solidAt = (x: number, y: number) => {
      if (y >= TOP + ROWS * S) return true;
      if (y < TOP) return false;
      const hit = cellAt(x, y);
      return hit ? !!grid[hit.c][hit.r] : true;
    };
    const clientPan = (x: number) => panAt(cv.getBoundingClientRect().left + x);
    const burst = (k: Kind | string[], x: number, y: number, n: number, spread: number) => {
      const cols8 = Array.isArray(k) ? k : (palette[k] ?? ["#6b5a4a"]);
      for (let i = 0; i < n; i++)
        sim.parts.push({
          x: x + (Math.random() - 0.5) * spread,
          y: y + (Math.random() - 0.5) * spread,
          vx: (Math.random() - 0.5) * 220,
          vy: -Math.random() * 260,
          life: 0.5 + Math.random() * 0.4,
          color: cols8[i % cols8.length],
          s: 2 + Math.random() * 3,
        });
    };

    // pointer, mining and selection (the keyboard moves the selection too)
    const ptr = { x: 0, y: 0, down: false, inside: false, keys: false };
    let mine: { c: number; r: number; p: number; hitAt: number } | null = null;
    let sel = { c: Math.floor(cols / 2), r: 0 };
    const startMining = (c: number, r: number) => {
      if (mine && mine.c === c && mine.r === r) return;
      mine = grid[c][r] ? { c, r, p: 0, hitAt: 0 } : null;
    };
    // gravel and sand above a gap lose their support and fall, the whole column at once
    const settle = (c: number, r: number) => {
      for (let rr = r - 1; rr >= 0; rr--) {
        const k = grid[c][rr];
        if (!k || !INFO[k].fall) break;
        grid[c][rr] = null;
        sim.falling.push({ c, k, y: rr, vy: 0 });
      }
    };
    const breakCell = (c: number, r: number) => {
      const k = grid[c][r];
      if (!k) return;
      grid[c][r] = null;
      mine = null;
      const x = ox + (c + 0.5) * S,
        y = TOP + (r + 0.5) * S;
      if (inf[c][r]) {
        inf[c][r] = false;
        const f = FISH(c + 0.5, r + 1);
        f.vy = -5;
        sim.mobs.push(f);
      }
      play("break", { material: INFO[k].mat, x: clientPan(x) });
      haptic("tap");
      burst(k, x, y, 16, S * 0.6);
      if (INFO[k].drop) sim.items.push({ k, x, y, vx: (Math.random() - 0.5) * 180, vy: -300 - Math.random() * 120, born: performance.now() / 1000, pull: false });
      settle(c, r);
    };
    const collect = (it: Item) => {
      sim.items.splice(sim.items.indexOf(it), 1);
      const d = dropOf(it.k);
      play("pop", { x: clientPan(it.x), pitch: 0.9 + Math.random() * 0.3 });
      haptic("select");
      sim.texts.push({ s: `+1 ${d.name}`, x: it.x, y: it.y - 10, t: 0 });
      setInv((v) => ({ ...v, [it.k]: (v[it.k] ?? 0) + 1 }));
      if (it.k === "diamond_ore") unlock("strata-diamond", { title: "Diamonds!", body: "Dig one out between the dirt and the stone", icon: "diamond_ore", kind: "goal" });
    };

    // a mob's box in page pixels: centre x, centre y, half width, half height
    const box = (m: Mob) => {
      const w = m.kind === "slime" ? m.size : 0.55,
        h = m.kind === "slime" ? m.size : 0.22;
      return { cx: ox + m.x * S, cy: TOP + (m.y - h / 2) * S, hw: (w / 2) * S, hh: (h / 2) * S, w, h };
    };
    const poke = (m: Mob) => {
      const b = box(m);
      sim.mobs.splice(sim.mobs.indexOf(m), 1);
      if (m.kind === "silverfish") {
        play("hurt", { x: clientPan(b.cx), pitch: 2.2, intensity: 0.3 });
        haptic("tap");
        burst(["#8d939b", "#b4bac2", "#5f646b"], b.cx, b.cy, 10, b.hw);
      } else if (m.size > 0.5) {
        // a big slime splits in two, and the halves are thrown apart
        play("slime", { x: clientPan(b.cx), pitch: 0.75, intensity: 0.5 });
        haptic("impact");
        burst(["#6fcf52", "#9be07a", "#3f8f30"], b.cx, b.cy, 14, b.hw);
        for (const d of [-1, 1]) {
          const kid = SLIME(m.x + d * 0.2, m.y - 0.1, 0.32);
          Object.assign(kid, { vx: d * 2.6, vy: -6, dir: d, next: performance.now() / 1000 + 1 });
          sim.mobs.push(kid);
        }
      } else {
        play("slime", { x: clientPan(b.cx), pitch: 1.3, intensity: 0.35 });
        haptic("tap");
        burst(["#6fcf52", "#9be07a"], b.cx, b.cy, 8, b.hw);
        sim.items.push({ k: "slimeball", x: b.cx, y: b.cy, vx: (Math.random() - 0.5) * 120, vy: -220, born: performance.now() / 1000, pull: false });
      }
    };

    const local = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.inside = true;
      ptr.keys = false;
    };
    const onDown = (e: PointerEvent) => {
      local(e);
      // a tap on a mob pokes it; near a dropped item picks it up; otherwise start digging
      const mob = sim.mobs.find((m) => {
        const b = box(m);
        return Math.abs(ptr.x - b.cx) < b.hw + 8 && Math.abs(ptr.y - b.cy) < b.hh + 8;
      });
      if (mob) {
        poke(mob);
        return;
      }
      const near = sim.items.find((it) => Math.hypot(it.x - ptr.x, it.y - ptr.y) < S * 0.8);
      if (near) {
        near.pull = true;
        return;
      }
      const hit = cellAt(ptr.x, ptr.y);
      if (!hit) return;
      ptr.down = true;
      try {
        cv.setPointerCapture(e.pointerId); // keep digging even if the finger drifts off the canvas
      } catch {}
      sel = hit;
      startMining(hit.c, hit.r);
    };
    const onMove = (e: PointerEvent) => {
      local(e);
      const hit = cellAt(ptr.x, ptr.y);
      if (hit) sel = hit;
      if (ptr.down && hit) startMining(hit.c, hit.r); // sliding to another block starts over on it
    };
    const onUp = () => {
      ptr.down = false;
      mine = null;
    };
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") ptr.inside = false;
    };
    const onKey = (e: KeyboardEvent) => {
      const mv: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (mv[e.key]) {
        e.preventDefault();
        sel = { c: Math.max(0, Math.min(cols - 1, sel.c + mv[e.key][0])), r: Math.max(0, Math.min(ROWS - 1, sel.r + mv[e.key][1])) };
        mine = null;
      } else if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!e.repeat) startMining(sel.c, sel.r);
      } else return;
      // dropped items come to the selection, as they would to a player standing there
      Object.assign(ptr, { x: ox + (sel.c + 0.5) * S, y: TOP + (sel.r + 0.5) * S, inside: true, keys: true });
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") mine = null;
    };
    const onBlur = () => {
      if (ptr.keys) ptr.inside = false;
      mine = null;
    };
    cv.addEventListener("pointerdown", onDown);
    cv.addEventListener("pointermove", onMove);
    cv.addEventListener("pointerup", onUp);
    cv.addEventListener("pointercancel", onUp);
    cv.addEventListener("pointerleave", onLeave);
    cv.addEventListener("keydown", onKey);
    cv.addEventListener("keyup", onKeyUp);
    cv.addEventListener("blur", onBlur);

    const step = (dt: number, now: number) => {
      // digging
      if (mine) {
        const k = grid[mine.c][mine.r];
        if (!k) mine = null;
        else {
          // infested stone gives way quicker, as in the game
          mine.p += dt / (inf[mine.c][mine.r] ? 0.45 : INFO[k].hard);
          if (now - mine.hitAt > 0.22) {
            mine.hitAt = now;
            const x = ox + (mine.c + 0.5) * S;
            play("break", { material: INFO[k].mat, intensity: 0.16, pitch: 1.5, x: clientPan(x) });
            haptic("tick");
            burst(k, x, TOP + (mine.r + 0.5) * S, 2, S * 0.8);
          }
          if (mine.p >= 1) breakCell(mine.c, mine.r);
        }
      }
      // falling gravel and sand, lowest first so a column lands from the bottom up
      sim.falling.sort((a, b) => b.y - a.y);
      for (let i = sim.falling.length - 1; i >= 0; i--) {
        const f = sim.falling[i];
        f.vy += G_BLOCK * dt;
        f.y += f.vy * dt;
        let land = Math.max(0, Math.floor(f.y));
        while (land + 1 < ROWS && !grid[f.c][land + 1]) land++;
        if (f.y >= land) {
          grid[f.c][land] = f.k;
          sim.falling.splice(i, 1);
          const x = ox + (f.c + 0.5) * S;
          play("land", { x: clientPan(x), intensity: Math.min(0.6, 0.25 + f.vy * 0.05), pitch: 0.8 });
          haptic("tick");
          burst(f.k, x, TOP + (land + 1) * S, 6, S);
          if (mine && mine.c === f.c && mine.r === land) mine = null;
          for (const m of sim.mobs) if (Math.floor(m.x) === f.c && m.y > land && m.y - box(m).h < land + 1) Object.assign(m, { y: land, vy: 0 });
        }
      }
      // mobs: the same solid blocks, the band's floor, and the top of the canvas as a ceiling
      const solidB = (bx: number, by: number) => {
        if (by >= ROWS) return true;
        if (by < 0) return false;
        const c = Math.floor(bx);
        return c < 0 || c >= cols || !!grid[c][Math.floor(by)];
      };
      const sky = -TOP / S; // the highest a mob's head may reach (the top of the canvas)
      const pbx = (ptr.x - ox) / S,
        pby = (ptr.y - TOP) / S;
      for (const m of [...sim.mobs]) {
        const { w, h } = box(m);
        if (m.kind === "slime") {
          if (m.ground) {
            m.vx *= Math.pow(0.001, dt);
            if (now > m.next) {
              // hop: toward your cursor when it is around, as high as the space above allows
              const d = ptr.inside ? Math.sign(pbx - m.x) || 1 : Math.random() < 0.5 ? -1 : 1;
              const rise = Math.min(m.size > 0.5 ? 1.25 : 1.1, Math.max(0.25, m.y - h - sky - 0.08));
              Object.assign(m, { dir: d, vx: d * (m.size > 0.5 ? 1.6 : 2.2), vy: -Math.sqrt(2 * G_MOB * rise), ground: false, squash: -0.6, next: now + 0.9 + Math.random() * 1.4 });
            }
          }
          m.squash += (0 - m.squash) * Math.min(1, dt * 7);
        } else if (m.ground) {
          // silverfish: run from a nearby cursor, otherwise wander and stop now and then
          const scared = ptr.inside && Math.abs(pbx - m.x) < 1.6 && Math.abs(pby - m.y) < 1.4;
          if (scared) m.dir = Math.sign(m.x - pbx) || 1;
          else if (now > m.next) {
            m.dir = Math.random() < 0.2 ? 0 : Math.random() < 0.5 ? -1 : 1;
            m.next = now + 1 + Math.random() * 2.5;
          }
          m.vx = m.dir * (scared ? 3.2 : 1.5);
        }
        m.vy += G_MOB * dt;
        // sideways: a wall (a block at body height, or the edge of the band) stops it
        const nx = m.x + m.vx * dt;
        const lead = nx + Math.sign(m.vx) * (w / 2);
        if (m.vx && (solidB(lead, m.y - 0.05) || solidB(lead, m.y - h + 0.02) || lead < 0.05 || lead > cols - 0.05)) {
          const c = Math.floor(lead),
            r = Math.floor(m.y - 0.05);
          if (m.kind === "slime") m.vx = -m.vx * 0.4;
          else if (r >= 0 && r < ROWS && c >= 0 && c < cols && grid[c][r] && HOSTS.includes(grid[c][r] as Kind) && !inf[c][r] && Math.random() < 0.35) {
            // it burrows into the stone and hides there
            inf[c][r] = true;
            sim.mobs.splice(sim.mobs.indexOf(m), 1);
            burst(grid[c][r] as Kind, ox + (c + 0.5) * S, TOP + (r + 0.5) * S, 5, S * 0.5);
            play("break", { material: "stone", intensity: 0.12, pitch: 1.6, x: clientPan(ox + lead * S) });
            continue;
          } else {
            m.dir = -m.dir;
            m.vx = -m.vx;
          }
        } else m.x = nx;
        // up and down: land on what is under its feet, bump its head on what is above
        const ny = m.y + m.vy * dt;
        if (m.vy >= 0 && (solidB(m.x - w * 0.3, ny) || solidB(m.x + w * 0.3, ny))) {
          if (!m.ground && m.vy > 3) {
            if (m.kind === "slime") {
              m.squash = 1;
              play("slime", { x: clientPan(ox + m.x * S), intensity: m.size > 0.5 ? 0.22 : 0.14, pitch: m.size > 0.5 ? 1 : 1.4 });
            } else play("land", { x: clientPan(ox + m.x * S), intensity: 0.12, pitch: 1.9 });
          }
          m.y = Math.floor(ny);
          m.vy = 0;
          m.ground = true;
        } else if (m.vy < 0 && (solidB(m.x, ny - h) || ny - h < sky)) {
          m.vy = 0;
        } else {
          m.y = ny;
          m.ground = false;
        }
      }
      // when the last slime is gone, another drops in after a while
      if (sim.mobs.some((m) => m.kind === "slime")) sim.noSlime = now;
      else if (now - sim.noSlime > 18) {
        sim.mobs.push(SLIME(1 + Math.random() * Math.max(1, cols - 2), sky + 0.62));
        sim.noSlime = now;
      }

      // dropped items: gravity, bounces that lose energy, friction; then the pickup pull
      const R = S * 0.2;
      for (const it of [...sim.items]) {
        const age = now - it.born;
        const near = ptr.inside && Math.hypot(ptr.x - it.x, ptr.y - it.y) < S * 1.6;
        if (it.pull || (age > 0.5 && near)) {
          it.pull = true;
          const k = Math.min(1, dt * 14);
          it.x += (ptr.x - it.x) * k;
          it.y += (ptr.y - it.y) * k;
          if (Math.hypot(ptr.x - it.x, ptr.y - it.y) < R + 4) collect(it);
          continue;
        }
        it.vy += G_ITEM * dt;
        const nx = it.x + it.vx * dt;
        if (solidAt(nx + Math.sign(it.vx) * R, it.y) || nx < R || nx > W - R) it.vx *= -0.4;
        else it.x = nx;
        const ny = it.y + it.vy * dt;
        if (it.vy > 0 && solidAt(it.x, ny + R)) {
          const floor = Math.min(TOP + ROWS * S, TOP + Math.floor((ny + R - TOP) / S) * S);
          it.y = floor - R;
          if (it.vy > 140) play("land", { x: clientPan(it.x), intensity: 0.12, pitch: 1.8 });
          it.vy = it.vy > 140 ? -it.vy * 0.35 : 0;
          it.vx *= Math.pow(0.02, dt * 4);
        } else if (it.vy < 0 && (ny - R < 2 || solidAt(it.x, ny - R))) {
          it.vy = 0; // bumps the underside of the block above (or the top of the sky)
        } else it.y = ny;
      }
      for (const p of sim.parts) {
        p.vy += 900 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      sim.parts = sim.parts.filter((p) => p.life > 0);
      for (const t of sim.texts) t.t += dt;
      sim.texts = sim.texts.filter((t) => t.t < 1.2);
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, W, H);
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < ROWS; r++) {
          const x = ox + c * S,
            y = TOP + r * S,
            k = grid[c][r];
          if (k && tex[k].complete) ctx.drawImage(tex[k], x, y, S + 0.5, S + 0.5);
          else if (!k) {
            // dug out: cave air, darker under the block above it
            ctx.fillStyle = "#100d0f";
            ctx.fillRect(x, y, S + 0.5, S + 0.5);
            if (r > 0 && grid[c][r - 1]) {
              ctx.fillStyle = "rgba(0,0,0,0.45)";
              ctx.fillRect(x, y, S + 0.5, S * 0.18);
            }
          }
        }
      if (mine) {
        const n = Math.floor(Math.min(1, mine.p) * CRACK.length);
        const u = S / 16;
        ctx.fillStyle = "rgba(0,0,0,0.62)";
        for (let i = 0; i < n; i++) ctx.fillRect(ox + mine.c * S + CRACK[i][0] * u, TOP + mine.r * S + CRACK[i][1] * u, u + 0.3, u + 0.3);
      }
      for (const f of sim.falling) if (tex[f.k].complete) ctx.drawImage(tex[f.k], ox + f.c * S, TOP + f.y * S, S + 0.5, S + 0.5);
      // the block outline, as in the game
      if (ptr.inside && grid[sel.c]?.[sel.r]) {
        ctx.strokeStyle = ptr.keys ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.75)";
        ctx.lineWidth = 2;
        ctx.strokeRect(ox + sel.c * S + 1, TOP + sel.r * S + 1, S - 2, S - 2);
      }
      for (const m of sim.mobs) {
        const px = ox + m.x * S,
          feet = TOP + m.y * S;
        if (m.kind === "slime") {
          // a see-through cube of jelly with a darker core and a face; it squashes as it lands
          // and stretches as it leaves the ground
          const sz = m.size * S;
          const wd = sz * (1 + 0.25 * m.squash),
            ht = sz * (1 - 0.25 * m.squash);
          const x0 = px - wd / 2,
            y0 = feet - ht,
            fx = m.dir * wd * 0.1;
          ctx.fillStyle = "rgba(96,190,76,0.6)";
          ctx.fillRect(x0, y0, wd, ht);
          ctx.fillStyle = "rgba(52,128,40,0.92)";
          ctx.fillRect(x0 + wd * 0.22 + fx * 0.5, y0 + ht * 0.28, wd * 0.56, ht * 0.52);
          ctx.fillStyle = "#0e1a0c";
          const e = Math.max(2, wd * 0.14);
          ctx.fillRect(x0 + wd * 0.24 + fx, y0 + ht * 0.3, e, e);
          ctx.fillRect(x0 + wd * 0.62 + fx, y0 + ht * 0.3, e, e);
          ctx.fillRect(x0 + wd * 0.46 + fx, y0 + ht * 0.62, Math.max(2, wd * 0.08), Math.max(2, wd * 0.08));
          ctx.strokeStyle = "rgba(30,72,24,0.9)";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(x0 + 0.75, y0 + 0.75, wd - 1.5, ht - 1.5);
        } else {
          // four grey segments, head first, rippling as it runs
          const L = 0.55 * S,
            H = 0.22 * S,
            seg = L / 4,
            d = m.dir || 1;
          const run = m.vx ? now * 22 : 0;
          [0.75, 1, 0.9, 0.6].forEach((k, i) => {
            const sx = px + d * (L / 2 - (i + 1) * seg),
              sh = H * k,
              bob = Math.sin(run + i * 1.3) * 1.2;
            ctx.fillStyle = "#5f646b";
            ctx.fillRect(sx, feet - sh + bob, seg + 0.5, sh);
            ctx.fillStyle = "#8d939b";
            ctx.fillRect(sx, feet - sh + bob, seg + 0.5, sh * 0.7);
            ctx.fillStyle = "#b4bac2";
            ctx.fillRect(sx, feet - sh + bob, seg + 0.5, Math.max(1, sh * 0.25));
          });
          ctx.fillStyle = "#111";
          ctx.fillRect(px + d * (L / 2 - seg * 0.55) - 1, feet - H * 0.55, 2, 2);
        }
      }
      const R = S * 0.2;
      for (const it of sim.items) {
        const d = dropOf(it.k);
        const u = (R * 2) / 6;
        const bob = it.vy === 0 && !it.pull ? Math.sin(now * 3 + it.x) * 2 - 2 : 0;
        ctx.fillStyle = "rgba(0,0,0,0.6)";
        ctx.fillRect(it.x - R - 1, it.y - R - 1 + bob, R * 2 + 2, R * 2 + 2);
        LUMP.forEach((row, j) =>
          [...row].forEach((ch, i) => {
            if (ch === "0") return;
            ctx.fillStyle = ch === "2" ? d.light : d.color;
            ctx.fillRect(it.x - R + i * u, it.y - R + j * u + bob, u + 0.3, u + 0.3);
          }),
        );
      }
      for (const p of sim.parts) {
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.s, p.s);
      }
      ctx.globalAlpha = 1;
      ctx.font = `14px ${font}`;
      ctx.textAlign = "center";
      for (const t of sim.texts) {
        ctx.globalAlpha = Math.max(0, 1 - t.t / 1.2);
        const y = t.y - t.t * 30;
        ctx.fillStyle = "#3f3f00";
        ctx.fillText(t.s, t.x + 1.5, y + 1.5);
        ctx.fillStyle = "#ffff6a";
        ctx.fillText(t.s, t.x, y);
      }
      ctx.globalAlpha = 1;
    };

    // only runs while on screen
    let raf = 0,
      last = 0,
      visible = false;
    const loop = (ms: number) => {
      const now = ms / 1000;
      step(Math.min(0.05, now - (last || now)), now);
      last = now;
      draw(now);
      raf = visible ? requestAnimationFrame(loop) : 0;
    };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !raf) {
        last = 0;
        raf = requestAnimationFrame(loop);
      }
    });
    io.observe(cv);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      cv.removeEventListener("pointerdown", onDown);
      cv.removeEventListener("pointermove", onMove);
      cv.removeEventListener("pointerup", onUp);
      cv.removeEventListener("pointercancel", onUp);
      cv.removeEventListener("pointerleave", onLeave);
      cv.removeEventListener("keydown", onKey);
      cv.removeEventListener("keyup", onKeyUp);
      cv.removeEventListener("blur", onBlur);
    };
  }, []);

  const got = (Object.keys(inv) as Loot[]).filter((k) => inv[k]);
  return (
    // the sky above the band overlaps the bottom of About, so popped items can fly up out of it
    <div className="relative z-[3] -mt-[56px] h-[152px] sm:h-[176px]">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-roledescription="mining layer"
        aria-label="A layer of dirt, gravel, stone and ores between About and Skills, with a slime and silverfish living in it. Hold a block, or press Space on it, to mine it; arrow keys move between blocks."
        className="block h-full w-full cursor-pointer touch-pan-y font-display outline-none focus-visible:ring-2 focus-visible:ring-white/70"
      />
      <div className="pointer-events-none absolute top-2 right-4 flex max-w-[70%] flex-wrap items-center justify-end gap-x-4 gap-y-1 font-display text-[12px] text-white/60 sm:right-6 sm:text-[13px]">
        {got.length ? (
          got.map((k) => (
            <span key={k} className="flex items-center gap-1.5 text-white/85">
              <span className="inline-block h-3 w-3 shadow-[0_0_0_1px_#000]" style={{ background: dropOf(k).color }} />
              {dropOf(k).name} ×{inv[k]}
            </span>
          ))
        ) : (
          <span>Hold a block to mine it. Tap the mobs.</span>
        )}
      </div>
    </div>
  );
}
