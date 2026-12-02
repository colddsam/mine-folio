"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import dynamic from "next/dynamic";
import { useRef } from "react";
import { profile, type BlockName } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { toast } from "@/lib/game";
import { scrollToId } from "@/lib/scroll";
import { BIOMES, getWorld, nextBiome, nextTime, nextWeather, TIME_LABEL, useWorld, WEATHER_LABEL, type TimeOfDay, type Weather } from "@/lib/world";
import { CssBlock } from "../ui/CssBlock";

const HeroScene = dynamic(() => import("../three/HeroScene"), { ssr: false });

const SKY: Record<TimeOfDay, string> = {
  day: "linear-gradient(180deg,#2e6dcf 0%,#4f95e3 38%,#86c8f3 72%,#b9e3f9 100%)",
  sunset: "linear-gradient(180deg,#2b2f6b 0%,#7a4a8a 32%,#e0785a 66%,#ffc27a 100%)",
  night: "linear-gradient(180deg,#05081a 0%,#0d1638 45%,#1d2a5a 80%,#2a3a6a 100%)",
};
const STORMY = "linear-gradient(180deg,#3a4250 0%,#566070 45%,#7d8794 100%)";
const DUSTY = "linear-gradient(180deg,#b78a4a 0%,#d4a868 50%,#efd3a0 100%)";
const SNOWY = "linear-gradient(180deg,#8a9bb5 0%,#b5c3d6 50%,#e3ebf5 100%)";

// a pixel star field (deterministic so server and client agree)
const STARS = (() => {
  let seed = 7;
  const r = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  return Array.from({ length: 70 }, () => `${Math.round(r() * 100)}vw ${Math.round(r() * 60)}vh 0 ${r() > 0.85 ? 1 : 0}px rgba(255,255,255,${(0.4 + r() * 0.6).toFixed(2)})`).join(",");
})();

function skyOverlay(w: Weather) {
  if (w === "storm" || w === "rain") return { bg: STORMY, o: w === "storm" ? 0.85 : 0.55 };
  if (w === "dust") return { bg: DUSTY, o: 0.75 };
  if (w === "blizzard" || w === "snow") return { bg: SNOWY, o: w === "blizzard" ? 0.8 : 0.4 };
  return { bg: STORMY, o: 0 };
}

export function Hero() {
  const world = useWorld();
  const root = useRef<HTMLElement>(null);
  const night = world.time === "night";
  const darkText = world.time === "day" && world.weather !== "storm";

  // headline letters fall into place like blocks once the player enters the world
  useGSAP(
    () => {
      if (!world.entered) return;
      const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      gsap.set("[data-hero-in]", { autoAlpha: 1 });
      if (reduced) return;
      const tl = gsap.timeline({ delay: 0.35 });
      tl.from("[data-letter]", { y: -140, autoAlpha: 0, duration: 0.55, ease: "bounce.out", stagger: 0.045 })
        .from("[data-chat]", { x: -30, autoAlpha: 0, duration: 0.35, ease: "steps(5)" }, 0)
        .from("[data-hero-copy] > *", { y: 18, autoAlpha: 0, duration: 0.5, ease: "power3.out", stagger: 0.08 }, 0.5)
        .from("[data-hint]", { autoAlpha: 0, y: 10, duration: 0.6 }, 1.6);
    },
    { scope: root, dependencies: [world.entered] },
  );


  const [first, ...rest] = profile.name.split(" ");
  const ov = skyOverlay(world.weather);
  const biome = BIOMES.find((b) => b.id === world.biome)!;
  const ink = darkText ? "text-[#0c2547]" : "text-white";

  const cycle = (what: "biome" | "weather" | "time") => {
    if (what === "biome") {
      nextBiome();
      fx("whoosh", "impact");
      const b = BIOMES.find((x) => x.id === getWorld().biome)!;
      toast({ title: `Welcome to the ${b.label}`, body: b.blurb, icon: b.block, kind: "goal" });
    } else if (what === "weather") {
      nextWeather();
      fx("toggle", "select");
    } else {
      nextTime();
      fx("toggle", "select");
    }
  };

  return (
    <section id="spawn" ref={root} className="relative flex min-h-[100svh] flex-col overflow-hidden lg:block lg:h-[100svh] lg:min-h-[640px]">
      {/* sky: one layer per time of day, cross-faded, plus a weather tint */}
      {(Object.keys(SKY) as TimeOfDay[]).map((t) => (
        <div key={t} aria-hidden className="absolute inset-0 transition-opacity duration-[1600ms]" style={{ background: SKY[t], opacity: world.time === t ? 1 : 0 }} />
      ))}
      <div aria-hidden className="absolute inset-0 transition-opacity duration-[1600ms]" style={{ background: ov.bg, opacity: ov.o }} />
      <div aria-hidden className="absolute top-0 left-0 size-px transition-opacity duration-[1600ms]" style={{ boxShadow: STARS, opacity: night && world.weather === "clear" ? 1 : world.time === "sunset" ? 0.3 : 0 }} />

      {/* the sun or moon. It sits behind the 3D sky, so the dragon and the clouds pass in front of it;
          a clear button over the same spot keeps it tappable to change the time of day */}
      <button
        type="button"
        onClick={() => cycle("time")}
        aria-label={`Time of day: ${TIME_LABEL[world.time]}. Change time`}
        className="peer absolute top-[11%] right-[10%] grid size-16 place-items-center transition-transform duration-700 sm:size-20 lg:top-[8%] lg:right-auto lg:left-[40%] z-[3]"
        style={{ transform: `translateY(${world.time === "sunset" ? "40%" : "0"})` }}
      />
      <span
        aria-hidden
        className="absolute top-[11%] right-[10%] grid size-16 place-items-center transition-transform duration-700 sm:size-20 lg:top-[8%] lg:right-auto lg:left-[40%] z-0 peer-hover:scale-110 peer-focus-visible:scale-110"
        style={{ transform: `translateY(${world.time === "sunset" ? "40%" : "0"})` }}
      >
        <span
          className="block size-full transition-[background,box-shadow] duration-1000"
          style={
            night
              ? { background: "#dfe6ff", boxShadow: "inset -10px -6px 0 #b8c3e8, 0 0 0 10px rgba(200,215,255,0.12), 0 0 70px 20px rgba(160,180,255,0.25)" }
              : world.time === "sunset"
                ? { background: "#ffb45a", boxShadow: "0 0 0 10px rgba(255,170,90,0.3), 0 0 0 22px rgba(255,150,80,0.12), 0 0 90px 30px rgba(255,140,60,0.4)" }
                : { background: "#fff6c4", boxShadow: "0 0 0 10px rgba(255,246,196,0.35), 0 0 0 22px rgba(255,246,196,0.15), 0 0 90px 30px rgba(255,240,180,0.35)" }
          }
        />
      </span>


      {/* the world: beside the copy on desktop, below it on phones and tablets */}
      <div id="island-stage" className="relative z-[1] order-3 mt-2 h-[62svh] min-h-[420px] w-full lg:absolute lg:inset-0 lg:mt-0 lg:h-auto">
        <HeroScene />
      </div>

      {/* world controls: below the copy on phones and tablets (never over the island), beside the island on desktop */}
      <div data-hero-in data-hint className="invisible relative z-10 order-2 mt-7 flex flex-col items-start gap-2 px-5 sm:px-8 lg:absolute lg:right-[6%] lg:bottom-[178px] lg:mt-0 lg:items-end lg:px-0">
        <div className="flex flex-wrap gap-1.5 lg:justify-end">
          <button type="button" onClick={() => cycle("biome")} className="flex h-10 items-center gap-2 bg-black/55 px-3 font-display text-[13px] text-white backdrop-blur-sm transition-colors hover:bg-black/75" aria-label={`Biome: ${biome.label}. Change biome`}>
            <CssBlock block={biome.block as BlockName} size={20} />
            {biome.label}
          </button>
          <button type="button" onClick={() => cycle("weather")} className="flex h-10 items-center gap-2 bg-black/55 px-3 font-display text-[13px] text-white backdrop-blur-sm transition-colors hover:bg-black/75" aria-label={`Weather: ${WEATHER_LABEL[world.weather]}. Change weather`}>
            <WeatherIcon w={world.weather} />
            {WEATHER_LABEL[world.weather]}
          </button>
        </div>
        <p className="hidden bg-black/40 px-3 py-1.5 font-display text-[12px] text-white/90 lg:block">Drag to look around. Click blocks and animals.</p>
      </div>


      {/* copy */}
      <div className="pointer-events-none relative z-10 order-1 mx-auto flex w-full max-w-[1400px] flex-col justify-start px-5 pt-24 sm:px-8 lg:h-full lg:justify-center lg:px-14 lg:pt-0">
        <div className="hero-scale pointer-events-auto max-w-[600px]">
          <p data-hero-in data-chat className="invisible mb-4 inline-block bg-black/45 px-2.5 py-1 font-display text-[14px] text-[#ffff55] sm:text-[16px]">
            {first} joined the game
          </p>
          <h1 data-hero-in className="invisible font-display text-[clamp(3.25rem,10vw,6.4rem)] leading-[0.9] font-bold tracking-tight text-white pixel-shadow-lg">
            <span className="sr-only">{profile.name}</span>
            <span aria-hidden className="block">
              {first.split("").map((c, i) => (
                <span key={i} data-letter className="inline-block">
                  {c}
                </span>
              ))}
            </span>
            <span aria-hidden className="block text-[#ffe066]">
              {/* letters drop in one by one, but a word never breaks across lines */}
              {rest.map((word, w) => (
                <span key={w}>
                  {w > 0 && " "}
                  <span className="inline-block whitespace-nowrap">
                    {word.split("").map((c, i) => (
                      <span key={i} data-letter className="inline-block">
                        {c}
                      </span>
                    ))}
                  </span>
                </span>
              ))}
            </span>
          </h1>
          <div data-hero-in data-hero-copy className="invisible">
            <p className={`mt-5 font-display text-[clamp(1.05rem,2.2vw,1.45rem)] leading-snug transition-colors duration-1000 ${ink} ${darkText ? "" : "pixel-shadow"}`}>{profile.role}</p>
            <p className={`mt-3 max-w-[46ch] text-[15px] leading-relaxed transition-colors duration-1000 sm:text-[17px] ${darkText ? "text-[#0c2547]/85" : "text-white/85"}`}>{profile.intro}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button
                type="button"
                className="mc-btn mc-btn-grass"
                onClick={() => {
                  fx("click", "tap");
                  scrollToId("about");
                }}
              >
                Explore the world
              </button>
              <button
                type="button"
                className="mc-btn"
                onClick={() => {
                  fx("click", "tap");
                  scrollToId("projects");
                }}
              >
                See projects
              </button>
            </div>
            {profile.available && (
              <p className={`mt-5 flex items-center gap-2.5 text-[14px] font-medium transition-colors duration-1000 ${ink}`}>
                <span className="relative grid size-3 place-items-center">
                  <span className="absolute inset-0 animate-ping bg-emerald/70" />
                  <span className="relative size-3 bg-emerald shadow-[inset_-2px_-2px_0_rgba(0,0,0,0.25)]" />
                </span>
                {profile.availabilityNote}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export function WeatherIcon({ w }: { w: Weather }) {
  const color = w === "clear" ? "#ffe066" : w === "petals" ? "#ffb3d6" : w === "dust" ? "#e0c58f" : w.includes("snow") || w === "blizzard" ? "#ffffff" : "#a9c8ff";
  return (
    <svg width="16" height="16" viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden fill={color}>
      {w === "clear" ? (
        <>
          <rect x="2" y="2" width="4" height="4" />
          <rect x="3" y="0" width="2" height="1" />
          <rect x="3" y="7" width="2" height="1" />
          <rect x="0" y="3" width="1" height="2" />
          <rect x="7" y="3" width="1" height="2" />
        </>
      ) : (
        <>
          <rect x="1" y="1" width="6" height="3" fill="#d0d6e0" />
          <rect x="2" y="0" width="3" height="1" fill="#d0d6e0" />
          <rect x="1" y="5" width="1" height="2" />
          <rect x="4" y="5" width="1" height="2" />
          <rect x="6" y="6" width="1" height="2" />
          {w === "storm" && <rect x="3" y="4" width="1" height="3" fill="#ffe066" />}
        </>
      )}
    </svg>
  );
}
