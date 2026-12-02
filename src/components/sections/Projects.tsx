"use client";

import gsap from "gsap";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { projects, type BlockName, type Project } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { play } from "@/lib/sound";
import { unlock } from "@/lib/game";
import { CssBlock } from "../ui/CssBlock";
import { Habitat } from "../three/Habitat";
import { useRoomPower } from "../ui/Redstone";
import { Section } from "../ui/Section";

const RARITY: Record<Project["rarity"], { color: string; label: string }> = {
  common: { color: "#ffffff", label: "Common" },
  rare: { color: "#5ee8e0", label: "Rare" },
  epic: { color: "#d6a6ff", label: "Epic" },
  legendary: { color: "#ffd84a", label: "Legendary" },
};

/** each technology becomes an ingredient: a block picked from its name, so it's stable */
const INGREDIENTS: BlockName[] = ["iron_ore", "gold_ore", "redstone_ore", "lapis_ore", "emerald_ore", "amethyst_ore", "coal_ore", "diamond_ore", "planks", "glow"];
const ingredientFor = (tag: string) => INGREDIENTS[[...tag].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % INGREDIENTS.length];
/** where n ingredients sit in the 3 × 3 grid */
const PATTERN: Record<number, number[]> = { 1: [4], 2: [3, 5], 3: [1, 4, 7], 4: [1, 3, 5, 7], 5: [0, 2, 4, 6, 8], 6: [0, 1, 2, 6, 7, 8] };

const crafted = new Set<number>();

/**
 * The workshop's crafting table: pick a recipe from the book, the project's tech stack drops
 * into the grid as ingredients, the arrow fills, and the finished project lands in the output.
 */
export function Projects() {
  const [sel, setSel] = useState(0);
  const [run, setRun] = useState(0); // bumps each craft so the animation replays

  return (
    <Section
      id="projects"
      layer="stone"
      depth={24}
      title="Projects"
      lead="Every project is a recipe: the stack goes in, the product comes out. Pick one from the recipe book to craft it."
      habitat={
        <Habitat
          mobs={["cat", "chicken", "cat"]}
          ground={{ top: "planks", side: "planks" }}
          decor={[
            { x: 0.92, block: "log_side" },
            { x: 0.92, y: 1, block: "glow", glow: "#ffcf7a" },
            { x: -0.94, block: "bookshelf" },
          ]}
          label="Cats and a chicken roaming the workshop floor"
        />
      }
    >
      <Workshop
        sel={sel}
        run={run}
        onPick={(i) => {
          fx("click", "tap");
          setSel(i);
          setRun((r) => r + 1);
        }}
      />
    </Section>
  );
}

function Workshop({ sel, run, onPick }: { sel: number; run: number; onPick: (i: number) => void }) {
  const powered = useRoomPower();
  const grid = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const output = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLDivElement>(null);
  const p = projects[sel];
  const r = RARITY[p.rarity];
  const slots = PATTERN[Math.min(6, Math.max(1, p.tags.length))];
  const items: (string | null)[] = Array.from({ length: 9 }, () => null);
  p.tags.slice(0, 6).forEach((tag, i) => (items[slots[i]] = tag));

  // craft: ingredients drop in one by one, the arrow fills, the result lands
  useEffect(() => {
    if (!powered) return;
    const ings = grid.current?.querySelectorAll("[data-ing]") ?? [];
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set([...ings, output.current, details.current], { autoAlpha: 1, y: 0, scale: 1 });
      gsap.set(arrow.current, { scaleX: 1 });
      return;
    }
    const tl = gsap.timeline();
    tl.set(output.current, { autoAlpha: 0, scale: 0.4 })
      .set(details.current, { autoAlpha: 0, y: 12 })
      .set(arrow.current, { scaleX: 0 })
      .fromTo(ings, { autoAlpha: 0, y: -30, scale: 0.6 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.32, ease: "back.out(2.2)", stagger: 0.12 })
      .call(
        () => ings.forEach((_, k) => play("place", { delay: 0.22 + k * 0.12, intensity: 0.75, pitch: 0.92 + k * 0.07 })),
        undefined,
        0,
      )
      .to(arrow.current, { scaleX: 1, duration: 0.6, ease: "steps(8)" })
      .call(() => {
        fx("craft", "success");
        crafted.add(sel);
        if (crafted.size === projects.length) unlock("allcrafted", { title: "Master crafter", body: "Craft every project in the recipe book", icon: "planks", kind: "goal" });
      })
      .to(output.current, { autoAlpha: 1, scale: 1, duration: 0.45, ease: "back.out(2.4)" })
      .to(details.current, { autoAlpha: 1, y: 0, duration: 0.5, ease: "expo.out" }, "-=0.2");
    return () => {
      tl.kill();
    };
  }, [powered, run, sel]);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:gap-10">
      {/* the recipe book */}
      <nav data-place aria-label="Recipe book" className="self-start bg-[#1b1712] p-3 shadow-[0_0_0_3px_#000,inset_0_0_0_2px_#3a2c1c]">
        <p className="px-2 pt-1 pb-3 font-display text-[16px] text-[#e8d9bd]">Recipe book</p>
        <ul className="no-scrollbar -mx-1 flex snap-x gap-1 overflow-x-auto px-1 sm:grid sm:grid-cols-2 lg:grid-cols-1">
          {projects.map((q, i) => (
            <li key={q.title} className="w-[210px] shrink-0 snap-start sm:w-auto">
              <button
                type="button"
                onClick={() => onPick(i)}
                aria-pressed={sel === i}
                className={`flex w-full items-center gap-3 px-2.5 py-2 text-left transition-colors ${sel === i ? "bg-[#3a2c1c] shadow-[inset_0_0_0_2px_#e8d9bd]" : "hover:bg-[#2a2016]"}`}
              >
                <span className="mc-slot grid size-10 shrink-0 place-items-center">
                  <CssBlock block={q.block} size={22} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-[15px]" style={{ color: RARITY[q.rarity].color }}>
                    {q.title}
                  </span>
                  <span className="block text-[12px] text-[#b9aa8e]">
                    {RARITY[q.rarity].label}, {q.year}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div data-place>
        {/* the crafting table */}
        <div className="mc-panel">
          <div className="mc-panel-inner">
            <p className="font-display text-[16px] text-ink">Crafting</p>
            <div className="mt-3 flex items-center gap-3 sm:gap-6">
              <div ref={grid} className="grid grid-cols-3 gap-1" aria-label={`Ingredients: ${p.tags.join(", ")}`}>
                {items.map((tag, i) => (
                  <div key={`${run}-${i}`} className="mc-slot group relative grid size-[44px] place-items-center sm:size-[60px]">
                    {tag && (
                      <span data-ing className="grid place-items-center">
                        <CssBlock block={ingredientFor(tag)} size={26} />
                        <span className="mc-tip pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 px-2 py-1 font-display text-[12px] whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100">
                          {tag}
                        </span>
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {/* progress arrow */}
              <span aria-hidden className="relative block h-5 w-10 shrink-0 bg-[#8b8b8b] sm:w-14 [clip-path:polygon(0_30%,65%_30%,65%_0,100%_50%,65%_100%,65%_70%,0_70%)]">
                <span ref={arrow} className="absolute inset-0 origin-left bg-white" style={{ transform: "scaleX(0)" }} />
              </span>
              <div className="mc-slot grid size-[72px] shrink-0 place-items-center sm:size-[96px]" aria-label={`Result: ${p.title}`}>
                <div ref={output}>
                  <CssBlock block={p.block} size={48} spin />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* what came out */}
        <div ref={details} className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-5 bg-[#18181d] p-5 shadow-[0_0_0_3px_#000] sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,300px)] xl:gap-7">
          <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="font-display text-[clamp(1.5rem,3vw,2.1rem)] leading-tight pixel-shadow" style={{ color: r.color }}>
              {p.title}
            </h3>
            <span className="font-display text-[13px] text-[#c9c4bb]">
              {r.label}, {p.year}
            </span>
          </div>
          <p className="mt-2 max-w-[62ch] text-[16px] text-[#e6e2da]">{p.blurb}</p>
          <p className="mt-3 max-w-[62ch] text-[15px] leading-relaxed text-[#bdb8b0]">{p.details}</p>
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Built with">
            {p.tags.map((t) => (
              <li key={t} className="flex items-center gap-2 bg-[#24242b] py-1 pr-3 pl-1.5 text-[13px] text-[#d7d3cc]">
                <CssBlock block={ingredientFor(t)} size={16} />
                {t}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            {p.live && (
              <a href={p.live} target="_blank" rel="noreferrer" className="mc-btn mc-btn-grass">
                Visit live site
              </a>
            )}
            {p.code && (
              <a href={p.code} target="_blank" rel="noreferrer" className="mc-btn">
                View code
              </a>
            )}
          </div>
          </div>
          {p.preview && <Preview p={p} />}
        </div>
      </div>
    </div>
  );
}

/** the live site as it looks today, in a small browser window; it opens the site (or the code) */
function Preview({ p }: { p: Project }) {
  const href = p.live ?? p.code;
  const host = p.live ? new URL(p.live).host : "github.com/colddsam";
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={() => fx("click", "tap")}
      aria-label={`Open ${p.title}${p.live ? ", live site" : ", code"}`}
      className="group block self-start bg-[#24242b] shadow-[0_0_0_3px_#000] transition-transform duration-300 hover:-translate-y-1 xl:order-none"
    >
      <span className="flex items-center gap-1.5 px-2.5 py-2">
        <span aria-hidden className="size-2 bg-[#ff6a5a]" />
        <span aria-hidden className="size-2 bg-[#ffd84a]" />
        <span aria-hidden className="size-2 bg-[#5fc23a]" />
        <span className="ml-2 min-w-0 truncate bg-[#18181d] px-2 py-0.5 text-[12px] text-[#bdb8b0]">{host}</span>
      </span>
      <span className="relative block aspect-[16/10] overflow-hidden bg-white">
        <Image key={p.preview} src={p.preview!} alt={`${p.title} home page`} fill sizes="(min-width: 1280px) 300px, (min-width: 1024px) 60vw, 100vw" className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]" />
      </span>
      <span className="block px-2.5 py-2 font-display text-[13px] text-[#d7d3cc] group-hover:text-white">{p.live ? "Live preview, open the site" : "Preview, open the code"}</span>
    </a>
  );
}
