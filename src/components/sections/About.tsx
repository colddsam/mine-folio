"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import dynamic from "next/dynamic";
import { useRef } from "react";
import { about, profile, type BlockName } from "@/data/portfolio";
import { useWorld } from "@/lib/world";
import { Habitat } from "../three/Habitat";
import { CssBlock } from "../ui/CssBlock";
import { Section } from "../ui/Section";

const CharacterViewer = dynamic(() => import("../three/CharacterViewer"), { ssr: false });

const STAT_BLOCKS: BlockName[] = ["log_side", "planks", "glow"];

const SURFACE: Record<string, string> = { plains: "grass_side", desert: "sand", snowy: "snow_side", cherry: "grass_side" };

/** The surface: a row of top-soil blocks for the current biome, with that biome's animals walking on it. */
function SurfaceStrip() {
  const { biome } = useWorld();
  return (
    <>
      {/* sits on top of the section's edge: 56px of extra sky over a 150px (170px) strip */}
      <div className="absolute inset-x-0 -top-[206px] z-[1] sm:-top-[226px]">
        <Habitat mobs="surface" lift={56} label="Animals from the current biome wandering along the surface" className="h-[150px] sm:h-[170px]" />
      </div>
      <div
        aria-hidden
        className="absolute inset-x-0 -top-px h-16 bg-[length:64px_64px] [image-rendering:pixelated]"
        style={{ backgroundImage: `url(/textures/${SURFACE[biome]}.png)` }}
      >
        <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-b from-transparent to-[rgb(30_16_6/0.62)]" />
      </div>
    </>
  );
}

export function About() {
  const stats = useRef<HTMLDivElement>(null);
  useGSAP(
    () => {
      const els = gsap.utils.toArray<HTMLElement>("[data-count]");
      els.forEach((el) => {
        const end = Number(el.dataset.count);
        const o = { v: 0 };
        gsap.to(o, {
          v: end,
          duration: 1.2,
          ease: "power2.out",
          scrollTrigger: { trigger: el, start: "top 90%", once: true },
          onUpdate: () => (el.textContent = String(Math.round(o.v))),
        });
      });
    },
    { scope: stats },
  );

  return (
    <Section
      id="about"
      layer="dirt"
      depth={56}
      title="About me"
      lead="The short version: I like building things, one well-placed block at a time."
      topStrip={<SurfaceStrip />}
      className="!mt-0"
    >
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
        {/* player preview */}
        <div data-place className="mc-panel">
          <div className="mc-panel-inner">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-display text-[18px] text-ink">{profile.name}</p>
              <p className="text-[13px] text-ink/70">{profile.location}</p>
            </div>
            <div className="relative mt-3 h-[340px] bg-[#1d1d24] shadow-[inset_3px_3px_0_#373737,inset_-3px_-3px_0_#fff] sm:h-[380px]">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_70%,rgba(176,124,240,0.28),transparent_65%)]" />
              <CharacterViewer />
              <p className="pointer-events-none absolute bottom-2 left-1/2 hidden -translate-x-1/2 font-display text-[12px] whitespace-nowrap text-white/50 sm:block">
                Drag to turn
              </p>
            </div>
            <p className="mt-4 font-display text-[14px] text-ink/80">Status effects</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {about.traits.map((t) => (
                <li key={t} className="mc-slot px-2.5 py-1 text-[13px] font-medium text-white [text-shadow:1px_1px_0_#3a3a3a]">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* story + stats */}
        <div>
          <div className="space-y-5">
            {about.paragraphs.map((p, i) => (
              <p
                key={i}
                data-place
                className={i === 0 ? "font-display text-[clamp(1.25rem,2.4vw,1.7rem)] leading-snug text-white pixel-shadow" : "max-w-[62ch] text-[16px] leading-relaxed text-white/80 sm:text-[17px]"}
              >
                {p}
              </p>
            ))}
          </div>
          <div ref={stats} className="mt-10 grid grid-cols-3 gap-3 sm:gap-4">
            {about.stats.map((s, i) => (
              <div key={s.label} data-place className="group flex flex-col items-start gap-3">
                <div className="mc-slot relative grid aspect-square w-full max-w-[120px] place-items-center">
                  <span className="transition-transform duration-500 group-hover:rotate-[8deg]">
                    <CssBlock block={STAT_BLOCKS[i % STAT_BLOCKS.length]} size={44} />
                  </span>
                  <span
                    data-count={s.value}
                    className="absolute right-2 bottom-1 font-display text-[clamp(1.3rem,3vw,1.9rem)] text-white"
                    style={{ textShadow: "2px 2px 0 #3a3a3a" }}
                  >
                    {s.value}
                  </span>
                </div>
                <p className="text-[13px] leading-tight text-white/75 sm:text-[14px]">{s.label}</p>
              </div>
            ))}
          </div>
          <div data-place className="mt-10 flex flex-wrap gap-3">
            <a href={profile.resumeUrl} className="mc-btn">
              Download résumé
            </a>
            {profile.socials.slice(0, 2).map((s) => (
              <a key={s.label} href={s.href} target="_blank" rel="noreferrer" className="mc-btn">
                {s.label}
              </a>
            ))}
          </div>
        </div>
      </div>
    </Section>
  );
}
