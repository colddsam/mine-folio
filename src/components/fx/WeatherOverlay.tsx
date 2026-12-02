"use client";

import { useEffect, useRef } from "react";
import { getWorld, strikeLightning, subscribeWorld, useWorld, type Weather } from "@/lib/world";

type P = { x: number; y: number; vx: number; vy: number; s: number; r: number; c: string; a: number };

const CONF: Record<Exclude<Weather, "clear">, { density: number; colors: string[] }> = {
  rain: { density: 1 / 9000, colors: ["#a9c8ff", "#c7dbff"] },
  storm: { density: 1 / 5200, colors: ["#9fbfff", "#c7dbff"] },
  snow: { density: 1 / 9000, colors: ["#ffffff", "#eaf2ff"] },
  blizzard: { density: 1 / 3600, colors: ["#ffffff", "#eaf2ff"] },
  petals: { density: 1 / 16000, colors: ["#ffb3d6", "#ff8fc4", "#ffd6ea"] },
  dust: { density: 1 / 5000, colors: ["#e0c58f", "#cfae72", "#f0dcae"] },
};

/**
 * Page-wide weather: pixel rain, snow, sandstorm grit and cherry petals drawn on one 2D canvas,
 * plus lightning flashes during storms. It never takes pointer events and pauses in background tabs.
 */
export function WeatherOverlay() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const gloomEl = useRef<HTMLDivElement>(null);
  const { weather, settings, lightning } = useWorld();
  const active = settings.weatherFx && weather !== "clear";

  // lightning schedule during storms
  useEffect(() => {
    if (weather !== "storm") return;
    let id: ReturnType<typeof setTimeout>;
    const next = () => {
      id = setTimeout(() => {
        if (document.visibilityState === "visible") strikeLightning();
        next();
      }, 5000 + Math.random() * 9000);
    };
    id = setTimeout(() => {
      strikeLightning();
      next();
    }, 1500);
    return () => clearTimeout(id);
  }, [weather]);

  // white flash on every strike
  useEffect(() => {
    if (!lightning || !flash.current || !getWorld().settings.weatherFx) return;
    const el = flash.current;
    el.animate(
      // a single soft flash (well under the 3-flashes-per-second photosensitivity limit)
      [{ opacity: 0 }, { opacity: 0.32 }, { opacity: 0 }],
      { duration: 600, easing: "ease-out" },
    );
  }, [lightning]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !active) return;
    const ctx = cv.getContext("2d")!;
    let w = 0,
      h = 0,
      raf = 0,
      parts: P[] = [];
    let kind = getWorld().weather as Exclude<Weather, "clear">;
    const spawn = (p: P, top: boolean) => {
      const c = CONF[kind];
      p.c = c.colors[Math.floor(Math.random() * c.colors.length)];
      p.x = Math.random() * (w + 200) - 100;
      p.y = top ? -20 - Math.random() * h * 0.3 : Math.random() * h;
      p.r = Math.random() * Math.PI;
      switch (kind) {
        case "rain":
        case "storm":
          p.vx = kind === "storm" ? -180 : -60;
          p.vy = 900 + Math.random() * 400;
          p.s = 14 + Math.random() * 10;
          p.a = 0.35 + Math.random() * 0.25;
          break;
        case "snow":
        case "blizzard":
          p.vx = kind === "blizzard" ? -260 - Math.random() * 120 : -20 + Math.random() * 40;
          p.vy = (kind === "blizzard" ? 140 : 50) + Math.random() * 60;
          p.s = 2 + Math.floor(Math.random() * 3) * 1.5;
          p.a = 0.55 + Math.random() * 0.35;
          break;
        case "petals":
          p.vx = 40 + Math.random() * 50;
          p.vy = 40 + Math.random() * 40;
          p.s = 4 + Math.random() * 2;
          p.a = 0.75;
          break;
        case "dust":
          p.vx = -520 - Math.random() * 300;
          p.vy = 20 + Math.random() * 40;
          p.s = 2 + Math.random() * 2;
          p.a = 0.45 + Math.random() * 0.3;
          if (top) {
            p.x = w + Math.random() * 100;
            p.y = Math.random() * h;
          }
          break;
      }
      return p;
    };
    const resize = () => {
      w = cv.width = innerWidth;
      h = cv.height = innerHeight;
      const n = Math.min(420, Math.round(w * h * CONF[kind].density));
      parts = Array.from({ length: n }, () => spawn({} as P, false));
    };
    resize();
    addEventListener("resize", resize);
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      ctx.clearRect(0, 0, w, h);
      if (kind === "dust") {
        ctx.fillStyle = "rgba(214,178,110,0.10)";
        ctx.fillRect(0, 0, w, h);
      }
      for (const p of parts) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (kind === "snow" || kind === "petals") p.x += Math.sin(now / 700 + p.r * 5) * 0.4;
        if (p.y > h + 30 || p.x < -120 || p.x > w + 120) spawn(p, true);
        ctx.globalAlpha = p.a;
        ctx.fillStyle = p.c;
        if (kind === "rain" || kind === "storm") {
          // pixel streak: a column of 2px squares, slanted by wind
          const steps = 4;
          for (let k = 0; k < steps; k++) ctx.fillRect(Math.round(p.x - (p.vx / p.vy) * k * (p.s / steps)), Math.round(p.y - k * (p.s / steps)), 2, p.s / steps - 1);
        } else {
          ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
        }
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const unsub = subscribeWorld(() => {
      const wNow = getWorld().weather;
      if (wNow !== "clear" && wNow !== kind) {
        kind = wNow;
        resize();
      }
    });
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (document.visibilityState === "visible") {
        last = performance.now();
        raf = requestAnimationFrame(loop);
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
      unsub();
    };
  }, [active]);

  // weather is a surface thing: full strength in the sky, a faint echo underground.
  // The fade is set on the two overlay layers only: a variable on <html> would make the browser
  // restyle the whole page on every scroll frame (that made the About section stutter).
  useEffect(() => {
    let raf = 0;
    let prev = "";
    const update = () => {
      raf = 0;
      const k = Math.min(1, Math.max(0.12, 1 - (scrollY - innerHeight * 1.1) / (innerHeight * 1.4))).toFixed(2);
      if (k === prev) return;
      prev = k;
      gloomEl.current?.style.setProperty("--wx", k);
      canvas.current?.style.setProperty("--wx", k);
    };
    const on = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);

  const gloom = weather === "storm" ? 0.16 : weather === "blizzard" ? 0.1 : weather === "rain" ? 0.07 : 0;
  return (
    <>
      <div
        ref={gloomEl}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[44] transition-opacity duration-[1500ms]"
        style={{ background: "linear-gradient(180deg, rgb(10 16 32), rgb(10 16 32 / 0.4))", opacity: settings.weatherFx ? `calc(${gloom} * var(--wx, 1))` : 0 }}
      />
      <canvas
        ref={canvas}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-[45] transition-opacity duration-700 [image-rendering:pixelated]"
        style={{ opacity: active ? "var(--wx, 1)" : 0 }}
      />
      <div ref={flash} aria-hidden className="pointer-events-none fixed inset-0 z-[46] bg-white opacity-0" />
    </>
  );
}
