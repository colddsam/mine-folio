"use client";

import gsap from "gsap";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { haptic } from "@/lib/haptics";
import { getLenis } from "@/lib/scroll";
import { play, startAudioEngine } from "@/lib/sound";
import { enterWorld, hydrateWorld, startWeatherCycle, useWorld } from "@/lib/world";
import { TitleLogo } from "./TitleLogo";

const SPLASHES = [
  "Now with 100% more blocks!",
  "Click the animals!",
  "Press 1–0 to travel!",
  "Mined with React!",
  "Biomes included!",
  "Try the thunderstorm!",
  "Hand-placed pixels!",
  "Esc opens options!",
  "Pet the sheep. Twice.",
];
const TIPS = [
  "Tip: click blocks on the island to mine them.",
  "Tip: the number keys 1–9 and 0 jump between sections.",
  "Tip: mining enough blocks changes the weather — and the biome.",
  "Tip: poke a sheep to dye its wool.",
  "Tip: press Esc any time for options.",
  "Tip: tap the sun to change the time of day.",
];
const STEPS = ["Preparing spawn area", "Building terrain", "Growing trees", "Spawning mobs", "Lighting the sky"];

/* ───────── loading the world ─────────
   The loading-world map: a square of chunks around the spawn point. Every chunk starts black.
   Each generation stage then spreads out from the centre as its own square, the first one fast
   and the later ones following behind, so the map is a set of growing coloured squares with the
   finished (white) area growing last. The outer rings only need early stages, so they stay coloured. */
const R = 15; // chunks from the centre to the edge
const N = R * 2 + 1;
/** generation stages, first to last (an original palette in the spirit of the game's) */
const STAGES = [
  "#0c0c0c", // not started
  "#a8a8a8", // structures
  "#5d5f94", // structure links
  "#7aaf52", // biomes
  "#d4d4d4", // terrain noise
  "#78701a", // surface
  "#6a6470", // caves
  "#34397a", // underwater caves
  "#2cc21a", // trees and plants
  "#cfcfcf", // light
  "#ef6a6a", // mobs
  "#ffffff", // done
];
const LAST = STAGES.length - 1;
const CHUNKS = Array.from({ length: N * N }, (_, i) => {
  const ring = Math.max(Math.abs((i % N) - R), Math.abs(Math.floor(i / N) - R));
  // a hair of unevenness at each front, the same every time
  const edge = ring + (Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1) * 0.35;
  // the spawn area finishes; the border rings only get as far as their neighbours need
  const target = ring <= R - 6 ? LAST : ring === R - 5 ? 8 : ring === R - 4 ? 6 : ring === R - 3 ? 3 : 1;
  return { edge, target };
});
const LAG = 0.55; // how far each stage trails the one before it
/** how far out (in rings) stage k has reached at time t; the first stage runs ahead */
const reach = (k: number, t: number) => (k === 1 ? t * 2.2 : t - k * LAG);
const SPAN = R - 6 + LAST * LAG + 0.6; // the whole load, in the same units

/** drawn one pixel per chunk on a tiny canvas and scaled up crisp, so it never shows seams */
function ChunkMap({ progress }: { progress: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const t = (progress / 100) * SPAN;
    CHUNKS.forEach((c, i) => {
      let stage = 0;
      for (let k = 1; k <= c.target; k++) if (c.edge <= reach(k, t)) stage = k;
      ctx.fillStyle = STAGES[stage];
      ctx.fillRect(i % N, Math.floor(i / N), 1, 1);
    });
  }, [progress]);
  return <canvas ref={canvas} aria-hidden width={N} height={N} className="chunk-map block size-[calc(var(--cs)*31)] [image-rendering:pixelated]" />;
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const noop = () => () => {};
let splashPick: string | null = null;
const clientSplash = () => (splashPick ??= SPLASHES[Math.floor(Math.random() * SPLASHES.length)]);

export function TitleScreen() {
  const { ready, entered } = useWorld();
  const [progress, setProgress] = useState(0);
  const [fontsOk, setFontsOk] = useState(false);
  const [bail, setBail] = useState(false);
  const [gone, setGone] = useState(false);
  // picked on the client only, so the prerendered HTML stays stable
  const splash = useSyncExternalStore(noop, clientSplash, () => SPLASHES[0]);
  const [tip, setTip] = useState(0);
  const [grid, setGrid] = useState<{ cols: number; rows: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const fit = useRef<HTMLDivElement>(null);
  const note = useRef<HTMLParagraphElement>(null);

  // the whole screen always fits: measure the content at full size, then scale it down if the
  // window is too short (or narrow) for it, so nothing is ever cut off at any size
  useLayoutEffect(() => {
    const el = fit.current,
      outer = box.current;
    if (!el || !outer) return;
    const apply = () => {
      const h = el.offsetHeight,
        w = el.offsetWidth;
      const room = innerHeight - (note.current?.offsetHeight ?? 0) - 56;
      const k = Math.min(1, room / h, (innerWidth - 24) / w);
      el.style.transform = k < 1 ? `scale(${k})` : "";
      outer.style.height = `${h * k}px`;
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    addEventListener("resize", apply);
    return () => {
      ro.disconnect();
      removeEventListener("resize", apply);
    };
  }, []);
  const done = ready || bail;

  useEffect(() => {
    hydrateWorld();
    document.fonts?.ready.then(() => setFontsOk(true));
    // never trap anyone: if WebGL is slow or unavailable, let them in anyway
    const b = setTimeout(() => setBail(true), 9000);
    const tipTimer = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 3200);
    const size = () => setGrid({ cols: Math.ceil(innerWidth / 96), rows: Math.ceil(innerHeight / 96) });
    size();
    addEventListener("resize", size);
    return () => {
      clearTimeout(b);
      clearInterval(tipTimer);
      removeEventListener("resize", size);
    };
  }, []);

  // progress: creeps while loading, real milestones snap it forward
  useEffect(() => {
    const id = setInterval(() => {
      setProgress((p) => {
        const cap = done ? 100 : fontsOk ? 88 : 60;
        // never faster than ~4 s end to end, so the world always visibly loads
        const next = p + Math.min(1.5, Math.max(0.5, (cap - p) * (done ? 0.12 : 0.06)));
        return Math.min(cap, next);
      });
    }, 60);
    return () => clearInterval(id);
  }, [done, fontsOk]);
  const loaded = progress >= 99.5;

  // lock scrolling while the title screen is up
  useEffect(() => {
    if (gone) return;
    const html = document.documentElement;
    html.style.overflow = "hidden";
    const stop = setInterval(() => getLenis()?.stop(), 200);
    return () => {
      clearInterval(stop);
      html.style.overflow = "";
      getLenis()?.start();
    };
  }, [gone]);

  useEffect(() => {
    if (loaded) primary.current?.focus({ preventScroll: true });
  }, [loaded]);

  const enter = (withSound: boolean) => {
    if (entered) return;
    enterWorld(withSound);
    startAudioEngine();
    startWeatherCycle();
    if (withSound) play("enter");
    haptic("success");
    const still = reduced();
    const tiles = root.current?.querySelectorAll("[data-tile]");
    const tl = gsap.timeline({ onComplete: () => setGone(true) });
    tl.to(content.current, { autoAlpha: 0, scale: 1.08, filter: "blur(6px)", duration: still ? 0.01 : 0.35, ease: "power2.in" });
    if (tiles?.length && !still)
      tl.set(root.current, { background: "transparent" }).to(tiles, { scale: 0, duration: 0.32, ease: "steps(4)", stagger: { each: 0.006, from: "center" } }, "-=0.05");
    else tl.to(root.current, { autoAlpha: 0, duration: 0.3 });
  };

  if (gone) return null;
  const step = STEPS[Math.min(STEPS.length - 1, Math.floor((progress / 100) * (STEPS.length - 1) + 0.0001))];

  return (
    <div
      ref={root}
      // a solid dirt ground from the first server-rendered paint, so the site never shows through
      // before the dissolving tiles exist
      className="title-ground fixed inset-0 z-[100] overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="title-name"
      aria-describedby="title-status"
    >
      {/* the background is a grid of dirt tiles so it can dissolve block by block */}
      <div aria-hidden className="absolute inset-0 grid" style={grid ? { gridTemplateColumns: `repeat(${grid.cols}, 1fr)`, gridTemplateRows: `repeat(${grid.rows}, 1fr)` } : undefined}>
        {grid &&
          Array.from({ length: grid.cols * grid.rows }, (_, i) => (
            <div key={i} data-tile className="bg-[#2b1a0e] bg-[url(/textures/dirt.png)] bg-[length:48px_48px] [image-rendering:pixelated] [box-shadow:inset_0_0_0_9999px_rgb(20_10_4/0.58)]" />
          ))}
      </div>

      <div ref={content} className="absolute inset-0 overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_25%,rgb(0_0_0/0.7)_100%)]" />

        <div className="relative flex h-full flex-col items-center justify-center px-3 pt-[env(safe-area-inset-top)] pb-3 text-center">
          <div ref={box} className="flex w-full items-start justify-center">
          {/* pt-8 keeps the tilted splash inside the measured box */}
          <div ref={fit} className="title-fit flex origin-top flex-col items-center px-2 pt-8 sm:pt-16">
          <div className="ta-logo relative">
            <h1 id="title-name" className="leading-none">
              <span className="sr-only">MineFolio</span>
              <TitleLogo className="w-[min(clamp(17rem,62vw,36rem),70svh)]" />
            </h1>
            <p
              aria-hidden
              className="absolute top-[70%] left-[86%] -translate-x-1/2 -translate-y-1/2 origin-center animate-[splash_0.9s_ease-in-out_infinite_alternate] font-display text-[10px] whitespace-nowrap text-[#ffff3a] sm:text-[clamp(0.8rem,1.8vw,1rem)]"
              style={{ textShadow: "2px 2px 0 #3f3f00" } as CSSProperties}
            >
              {splash}
            </p>
          </div>
          <p className="ta-sub mt-9 font-display text-[clamp(0.9rem,1.8vw,1.05rem)] text-white/70 pixel-shadow">A portfolio you can play</p>

          <div className="ta-block mt-[clamp(20px,5vh,48px)] flex flex-col items-center">
            <p
              className="font-display text-[clamp(1.1rem,2.4vw,1.4rem)] text-white tabular-nums pixel-shadow"
              role="progressbar"
              aria-valuenow={Math.floor(progress)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Loading the world"
            >
              {Math.floor(progress)}%
            </p>
            <div className="mt-3">
              <ChunkMap progress={progress} />
            </div>
            <p className="mt-3 font-display text-[14px] text-[#c8c8c8] pixel-shadow">{loaded ? "World ready" : `${step}…`}</p>
          </div>

          <div className="ta-status mt-[clamp(18px,3.5vh,36px)] w-[min(400px,86vw)]" id="title-status" aria-live="polite">
            {loaded && (
              <div className="flex flex-col gap-3">
                <button ref={primary} type="button" className="mc-btn mc-btn-grass w-full !min-h-14 !text-[18px]" onClick={() => enter(true)}>
                  Enter with sound
                </button>
                <button type="button" className="mc-btn w-full" onClick={() => enter(false)}>
                  Enter muted
                </button>
              </div>
            )}
            <p className="ta-tip mt-3 min-h-[2.6em] text-[13px] text-white/55">{TIPS[tip]}</p>
          </div>
          </div>
          </div>
          <p ref={note} className="mt-4 text-[12px] text-white/40">Original voxel art made in code. Not affiliated with Mojang or Microsoft.</p>
        </div>

      </div>
    </div>
  );
}
