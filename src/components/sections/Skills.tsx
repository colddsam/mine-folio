"use client";

import { fx } from "@/lib/feedback";
import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { skillGroups, type Skill } from "@/data/portfolio";
import { unlock } from "@/lib/game";
import { PARTICLE_COLORS } from "../three/textures";
import { play } from "@/lib/sound";
import { CssBlock } from "../ui/CssBlock";
import { Habitat } from "../three/Habitat";
import { Lever } from "../ui/Redstone";
import { Section } from "../ui/Section";

const oreColors = (ore: string) => PARTICLE_COLORS[ore.replace("deep_", "")] ?? ["#888", "#aaa"];

function durabilityColor(level: number) {
  if (level >= 85) return "#5dff4a";
  if (level >= 70) return "#c6ff3a";
  if (level >= 55) return "#ffd23a";
  return "#ff8a3a";
}

function OreCell({ s, index }: { s: Skill; index: number }) {
  const cell = useRef<HTMLButtonElement>(null);
  const cube = useRef<HTMLDivElement>(null);

  const mine = () => {
    const el = cell.current;
    if (!el) return;
    fx("break", "impact");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    gsap.fromTo(cube.current, { x: -3 }, { x: 3, duration: 0.05, repeat: 5, yoyo: true, ease: "none", clearProps: "x" });
    const colors = oreColors(s.ore);
    const box = el.getBoundingClientRect();
    for (let i = 0; i < 12; i++) {
      const p = document.createElement("span");
      p.className = "pointer-events-none absolute z-20 size-2";
      p.style.background = colors[i % colors.length];
      p.style.left = `${box.width / 2}px`;
      p.style.top = "56px";
      el.appendChild(p);
      gsap.to(p, {
        x: (Math.random() - 0.5) * 120,
        y: -40 - Math.random() * 60,
        duration: 0.35,
        ease: "power2.out",
        onComplete: () => {
          gsap.to(p, { y: "+=70", autoAlpha: 0, duration: 0.45, ease: "power1.in", onComplete: () => p.remove() });
        },
      });
    }
    const xp = document.createElement("span");
    xp.className = "pointer-events-none absolute left-1/2 top-6 z-20 -translate-x-1/2 font-display text-[15px] text-[#9dff5a]";
    xp.style.textShadow = "2px 2px 0 #000";
    xp.textContent = `+${s.level} XP`;
    el.appendChild(xp);
    gsap.fromTo(xp, { y: 0, autoAlpha: 1 }, { y: -46, autoAlpha: 0, duration: 1, ease: "power1.out", onComplete: () => xp.remove() });
  };

  return (
    <li data-skill className="group relative hover:z-40 focus-within:z-40">
      <button
        ref={cell}
        type="button"
        onClick={mine}
        onMouseEnter={() => play("hover")}
        className="relative flex w-full flex-col items-center gap-3 px-2 pt-5 pb-4 text-center transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.06]"
        aria-describedby={`skill-${index}-tip`}
      >
        <div ref={cube} className="transition-transform duration-500 ease-[var(--ease-pop)] group-hover:-translate-y-2">
          <div className="[&_.cube]:group-hover:[transform:rotateX(-34deg)_rotateY(-128deg)]">
            <CssBlock block={s.ore} size={56} />
          </div>
        </div>
        <span className="mt-1 font-display text-[15px] text-white pixel-shadow sm:text-[16px]">{s.name}</span>
        {/* durability bar = proficiency */}
        <span className="block h-[6px] w-[72%] bg-black" aria-hidden>
          <span className="block h-[3px]" style={{ width: `${s.level}%`, background: durabilityColor(s.level) }} />
        </span>
        <span className="sr-only">Proficiency {s.level} out of 100.</span>
      </button>
      {/* item tooltip */}
      <div
        id={`skill-${index}-tip`}
        role="tooltip"
        className="mc-tip pointer-events-none absolute top-full left-1/2 z-30 w-max max-w-[220px] -translate-x-1/2 px-3 py-2 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100"
      >
        <p className="font-display text-[14px] text-diamond">{s.name}</p>
        <p className="text-[13px] leading-snug text-white/80">{s.note}</p>
        <p className="mt-1 font-display text-[12px] text-[#9dff5a]">Level {s.level}</p>
      </div>
    </li>
  );
}

/* ───────── the logic board ─────────
   Three levers feed two gates and three lamps. Each lamp powers one group of skills:
   lamp 1 = A, lamp 2 = A AND B, lamp 3 = B XOR C. One setting lights them all (A, B on; C off). */
type Bits = { a: boolean; b: boolean; c: boolean };
const lampsFor = ({ a, b, c }: Bits) => [a, a && b, b !== c];
const RULES = ["Follows lever A", "Needs A and B", "Needs B or C, not both"];

function Seg({ d, on }: { d: string; on: boolean }) {
  return (
    <path
      d={d}
      fill="none"
      strokeWidth={4}
      stroke={on ? "#ff3b2f" : "#4a140f"}
      strokeLinecap="square"
      style={{ filter: on ? "drop-shadow(0 0 3px rgb(255 59 47 / .7))" : undefined, transition: "stroke .25s steps(3)" }}
    />
  );
}

/** positions on the board's 300 × 210 grid, as percentages for the HTML parts */
const at = (x: number, y: number) => ({ left: `${(x / 300) * 100}%`, top: `${(y / 210) * 100}%` });

function LogicBoard({ bits, setBit }: { bits: Bits; setBit: (k: keyof Bits) => void }) {
  const lamps = lampsFor(bits);
  const and = bits.a && bits.b,
    xor = bits.b !== bits.c;
  return (
    <div className="relative aspect-[300/210] w-full select-none">
      <svg viewBox="0 0 300 210" className="absolute inset-0 size-full" shapeRendering="crispEdges" aria-hidden>
        <Seg d="M44 35 H252" on={bits.a} />
        <Seg d="M100 35 V62 H146" on={bits.a} />
        <Seg d="M44 105 H100 V78 H146" on={bits.b} />
        <Seg d="M100 105 V132 H146" on={bits.b} />
        <Seg d="M44 175 H100 V148 H146" on={bits.c} />
        <Seg d="M176 70 H220 V105 H252" on={and} />
        <Seg d="M176 140 H220 V175 H252" on={xor} />
      </svg>
      {(["a", "b", "c"] as const).map((k, i) => (
        <div key={k} className="absolute flex -translate-y-1/2 items-center gap-1.5" style={at(4, 35 + i * 70)}>
          <Lever on={bits[k]} onToggle={() => setBit(k)} label={`Lever ${k.toUpperCase()}`} size={34} />
          <span className="font-display text-[13px] text-[#d7d3cc]" aria-hidden>
            {k.toUpperCase()}
          </span>
        </div>
      ))}
      {[
        { label: "AND", y: 70, on: and },
        { label: "XOR", y: 140, on: xor },
      ].map((g) => (
        <span
          key={g.label}
          aria-hidden
          className={`absolute grid h-[14%] w-[11%] -translate-y-1/2 place-items-center font-display text-[11px] transition-colors sm:text-[12px] ${
            g.on ? "bg-[#3a1310] text-[#ffb0a8] shadow-[0_0_0_2px_#ff3b2f]" : "bg-[#24242a] text-[#a8a29a] shadow-[0_0_0_2px_#3c3c44]"
          }`}
          style={at(146, g.y)}
        >
          {g.label}
        </span>
      ))}
      {lamps.map((on, i) => (
        <span
          key={i}
          aria-hidden
          className="absolute size-[11%] -translate-y-1/2 bg-cover [image-rendering:pixelated] transition-[filter] duration-300"
          style={{
            ...at(256, 35 + i * 70),
            backgroundImage: `url(/textures/${on ? "redstone_lamp_on" : "redstone_lamp"}.png)`,
            filter: on ? "drop-shadow(0 0 10px rgb(255 200 106 / .8))" : undefined,
            boxShadow: "0 0 0 2px #000",
          }}
        />
      ))}
    </div>
  );
}

export function Skills() {
  const [bits, setBits] = useState<Bits>({ a: false, b: false, c: false });
  const lamps = lampsFor(bits);
  const allLit = lamps.every(Boolean);
  const rows = useRef<(HTMLUListElement | null)[]>([]);
  const prev = useRef(lamps);

  // a lamp that just came on places its ores
  useEffect(() => {
    const before = prev.current;
    lamps.forEach((on, i) => {
      const ul = rows.current[i];
      if (on && !before[i] && ul && !matchMedia("(prefers-reduced-motion: reduce)").matches)
        gsap.fromTo(ul.querySelectorAll("[data-skill]"), { y: -28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, ease: "expo.out", stagger: 0.05 });
    });
    if (lamps.some((on, i) => on && !before[i])) fx("chime");
    if (allLit && !before.every(Boolean)) {
      fx("levelup", "success");
      unlock("logic", { title: "Redstone engineer", body: "Light every lamp on the logic board", icon: "redstone_ore", kind: "goal" });
    }
    prev.current = lamps;
  }, [lamps, allLit]);

  const setBit = (k: keyof Bits) => {
    fx("lever", "tap");
    setBits((b) => ({ ...b, [k]: !b[k] }));
  };
  const solve = () => {
    fx("click", "tap");
    setBits({ a: true, b: true, c: false });
  };

  return (
    <Section
      id="skills"
      layer="stone"
      depth={40}
      title="Skills"
      lead="My skills are wired to a redstone board. Flip the levers to light each lamp and power up that part of my toolkit."
      habitat={
        <Habitat
          miner
          mobs={["wolf"]}
          ground={{ top: "stone", side: "cobble" }}
          decor={[{ x: -0.97, block: "glow", glow: "#ffd27a" }]}
          label="The builder mining ores with a pickaxe while a pet wolf follows"
          className="h-40 sm:h-48"
        />
      }
    >
      <div className="grid gap-8 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:gap-12">
        {/* the board */}
        <div data-place className="w-full max-w-[420px] self-start bg-[#1b1b20] p-4 shadow-[0_0_0_3px_#000,inset_0_0_0_2px_#2e2e36] sm:p-5">
          <LogicBoard bits={bits} setBit={setBit} />
          <ol className="mt-5 space-y-1.5 text-[14px] text-[#d7d3cc]">
            {skillGroups.map((g, i) => (
              <li key={g.id} className="flex items-center gap-2.5">
                <span aria-hidden className={`size-2.5 shrink-0 ${lamps[i] ? "bg-[#ffc86a]" : "bg-[#4a140f]"}`} />
                <span className="font-display text-[13px] text-white">Lamp {i + 1}</span>
                <span>{RULES[i]}</span>
              </li>
            ))}
          </ol>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" onClick={solve} disabled={allLit} className="mc-btn !min-h-10 !text-[14px] disabled:cursor-default disabled:opacity-60">
              {allLit ? "All lamps lit" : "Solve it for me"}
            </button>
            <span className="text-[13px] text-[#a8a29a]" aria-live="polite">
              {lamps.filter(Boolean).length} of 3 lamps lit
            </span>
          </div>
        </div>

        {/* what each lamp powers */}
        <div className="space-y-6">
          {skillGroups.map((g, i) => (
            // a hovered skill lifts its whole group, so its tooltip draws over the groups below
            <div key={g.id} data-place className="relative hover:z-10 focus-within:z-10">
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span
                  aria-hidden
                  className="size-5 shrink-0 bg-cover [image-rendering:pixelated]"
                  style={{ backgroundImage: `url(/textures/${lamps[i] ? "redstone_lamp_on" : "redstone_lamp"}.png)`, boxShadow: "0 0 0 2px #000" }}
                />
                <h3 className="font-display text-[20px] text-white">{g.label}</h3>
                <span className={`text-[13px] ${lamps[i] ? "text-[#ffc86a]" : "text-[#a8a29a]"}`}>{lamps[i] ? "Powered" : `Unpowered: ${RULES[i].toLowerCase()}`}</span>
              </div>
              {lamps[i] ? (
                <ul ref={(el) => void (rows.current[i] = el)} className="grid grid-cols-2 bg-[#202026] shadow-[0_0_0_3px_#000] sm:grid-cols-3 xl:grid-cols-6">
                  {g.skills.map((s, k) => (
                    <OreCell key={s.name} s={s} index={i * 10 + k} />
                  ))}
                </ul>
              ) : (
                <ul className="flex flex-wrap gap-2" aria-label={`${g.label} skills (lamp off)`}>
                  {g.skills.map((s) => (
                    <li key={s.name} className="bg-[#1b1b20] px-3 py-1.5 text-[14px] text-[#bdb8b0] shadow-[0_0_0_2px_#2e2e36]">
                      {s.name}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}
