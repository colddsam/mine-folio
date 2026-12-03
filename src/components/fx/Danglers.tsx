"use client";
"use no memo";

import { useEffect, useRef } from "react";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { useRoomPower } from "../ui/Redstone";
import { drawSpider, line, roomObstacles } from "./Cobweb";

/*
 * Small spiders hanging from the ceiling of a room, each on its own thread. They hang only where the
 * space below them is measured empty, bob a little, and zip up out of reach when a cursor or a finger
 * comes near, then let themselves back down.
 */

const CELL = 2;
const ORDER = [0.62, 0.4, 0.78, 0.27, 0.52, 0.12, 0.88, 0.7]; // where to try hanging one, in turn

type Dangler = { x: number; rest: number; len: number; t: number; scared: number; ang: number; moving: number };

export function Danglers() {
  const powered = useRoomPower();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lit = useRef(powered);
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
    let spiders: Dangler[] = [];
    let glow = lit.current ? 1 : 0;

    const measure = () => {
      const sr = section.getBoundingClientRect();
      const obstacles = roomObstacles(section);
      const webs = Array.from(section.querySelectorAll("[data-cobweb]"), (w) => w.getBoundingClientRect()).filter((w) => w.width > 0);
      const count = sr.width < 640 ? 2 : sr.width < 1100 ? 3 : 4;
      const picked: Dangler[] = [];
      for (const f of ORDER) {
        if (picked.length >= count) break;
        const x = sr.width * f;
        const ax = sr.left + x;
        // never under a corner web, never right beside another spider
        if (webs.some((w) => ax > w.left - 28 && ax < w.right + 28)) continue;
        if (picked.some((p) => Math.abs(p.x - x) < 70)) continue;
        // down to the first text or content box in its column
        let floor = Math.min(300, sr.height * 0.4);
        for (const o of obstacles) if (o.right > ax - 16 && o.left < ax + 16 && o.top - sr.top > 30) floor = Math.min(floor, o.top - sr.top - 16);
        if (floor < 64) continue;
        const old = spiders.find((s) => Math.abs(s.x - x) < 1);
        const rest = Math.round(floor * (0.5 + ((f * 997) % 1) * 0.4));
        picked.push(old ? { ...old, rest } : { x, rest, len: rest, t: f * 40, scared: 0, ang: Math.PI / 2, moving: 0 });
      }
      spiders = picked;
      const h = Math.ceil((Math.max(0, ...spiders.map((s) => s.rest)) + 40) / CELL);
      cv.width = Math.ceil(sr.width / CELL);
      cv.height = h;
      // whole cells, so every pixel of thread is the same size
      cv.style.width = `${cv.width * CELL}px`;
      cv.style.height = el.style.height = `${h * CELL}px`;
      draw();
    };

    const draw = () => {
      ctx.clearRect(0, 0, cv.width, cv.height);
      const g = glow;
      ctx.fillStyle = `rgba(${Math.round(150 + 95 * g)},${Math.round(152 + 84 * g)},${Math.round(168 + 47 * g)},${0.35 + 0.4 * g})`;
      for (const s of spiders) {
        const sway = Math.sin(s.t * 1.3) * 2.5 * Math.min(1, s.len / 80);
        const x = (s.x + sway) / CELL,
          y = s.len / CELL;
        line(ctx, s.x / CELL, 0, x - Math.cos(s.ang) * 3, y - Math.sin(s.ang) * 3);
      }
      for (const s of spiders) {
        const sway = Math.sin(s.t * 1.3) * 2.5 * Math.min(1, s.len / 80);
        drawSpider(ctx, (s.x + sway) / CELL, s.len / CELL, s.ang, s.t * 14, s.moving, 1);
      }
    };

    /** a cursor or finger nearby sends them up their threads */
    const near = (e: PointerEvent, tapped: boolean) => {
      if (reduced) return;
      const sr = section.getBoundingClientRect();
      const px = e.clientX - sr.left,
        py = e.clientY - sr.top;
      for (const s of spiders) {
        if (Math.abs(px - s.x) > 46 || py < -10 || py > s.len + 40) continue;
        if (s.scared <= 0 && tapped && Math.hypot(px - s.x, py - s.len) < 34) {
          play("pop", { pitch: 2.2, intensity: 0.3, x: (e.clientX / innerWidth) * 2 - 1 });
          haptic("tick");
        }
        s.scared = 2.2 + Math.random() * 1.5;
        wake();
      }
    };
    const onMove = (e: PointerEvent) => e.pointerType === "mouse" && near(e, false);
    const onDown = (e: PointerEvent) => near(e, true);

    let raf = 0,
      last = 0,
      visible = false;
    const frame = (now: number) => {
      raf = 0;
      if (!visible) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      glow += ((lit.current ? 1 : 0) - glow) * Math.min(1, dt * 3);
      for (const s of spiders) {
        s.t += dt;
        let target: number, speed: number;
        if (s.scared > 0) {
          s.scared -= dt;
          target = 8;
          speed = 420; // up and away
        } else {
          target = s.rest + Math.sin(s.t * 0.8) * 4;
          speed = s.len < s.rest - 8 ? 40 : 12; // back down slowly, then a gentle bob
        }
        const d = target - s.len;
        s.len += Math.sign(d) * Math.min(Math.abs(d), speed * dt);
        s.moving = Math.abs(d) > 2 && speed > 20 ? 1 : 0;
        // climbing faces up its thread; hanging faces down
        s.ang += ((d < -2 && speed > 20 ? -Math.PI / 2 : Math.PI / 2) - s.ang) * Math.min(1, dt * 10);
      }
      draw();
      if (!reduced) raf = requestAnimationFrame(frame);
    };
    const wake = () => {
      if (!raf && visible) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) wake();
    });
    io.observe(el);
    // after the webs have measured themselves
    const first = requestAnimationFrame(measure);
    const ro = new ResizeObserver(() => measure());
    ro.observe(section);
    document.fonts?.ready.then(measure);
    section.addEventListener("pointermove", onMove, { passive: true });
    section.addEventListener("pointerdown", onDown, { passive: true });
    return () => {
      io.disconnect();
      ro.disconnect();
      cancelAnimationFrame(first);
      cancelAnimationFrame(raf);
      visible = false;
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerdown", onDown);
    };
  }, []);

  return (
    <div ref={wrap} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-[3] overflow-hidden">
      <canvas ref={canvas} className="absolute top-0 left-0 [image-rendering:pixelated]" />
    </div>
  );
}
