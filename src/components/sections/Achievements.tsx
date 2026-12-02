"use client";

import gsap from "gsap";
import { useEffect, useRef, useState } from "react";
import { achievements, type Achievement } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { unlock } from "@/lib/game";
import { CssBlock } from "../ui/CssBlock";
import { Habitat } from "../three/Habitat";
import { Section } from "../ui/Section";

// frame shapes for the three advancement tiers
const FRAME: Record<Achievement["tier"], string> = {
  task: "polygon(0 0,100% 0,100% 100%,0 100%)",
  goal: "polygon(18% 0,82% 0,100% 18%,100% 82%,82% 100%,18% 100%,0 82%,0 18%)",
  challenge:
    "polygon(50% 0,62% 14%,82% 6%,82% 26%,100% 36%,88% 50%,100% 64%,82% 74%,82% 94%,62% 86%,50% 100%,38% 86%,18% 94%,18% 74%,0 64%,12% 50%,0 36%,18% 26%,18% 6%,38% 14%)",
};
const TIER_COLOR = { task: "#c6c6c6", goal: "#5ee8e0", challenge: "#d6a6ff" };
const TIER_LABEL = { task: "Task", goal: "Goal", challenge: "Challenge" };
const SLOTS = 27; // a single chest: three rows of nine
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

const FACES = ["front", "back", "right", "left", "top", "bottom"] as const;

/** A box made of six CSS faces. Sizes are in texture pixels (1 = var(--u)). */
function Box({ w, h, d, className, inside }: { w: number; h: number; d: number; className: string; inside?: "top" | "bottom" }) {
  return (
    <div className={`chest-box ${className}`} style={{ "--w": w, "--h": h, "--d": d } as React.CSSProperties}>
      {FACES.map((f) => (
        <i key={f} className={`chest-face face-${f} ${f === inside ? "face-inside" : ""}`} />
      ))}
    </div>
  );
}

/**
 * A chest built from real 3D faces: a body and a lid hinged along its back edge, with an
 * iron latch. `--open` (0 closed, 1 open) drives the lid; the rig leans toward the pointer.
 */
function Chest({ rig, lid, inner }: { rig: React.RefObject<HTMLDivElement | null>; lid: React.RefObject<HTMLDivElement | null>; inner: React.RefObject<HTMLDivElement | null> }) {
  return (
    <div className="chest-stage" aria-hidden>
      <div ref={rig} className="chest-rig">
        <Box w={14} h={10} d={14} className="chest-body" inside="top" />
        {/* light rising from inside */}
        <div ref={inner} className="chest-inner-glow" />
        <div ref={lid} className="chest-lid3d">
          <Box w={14} h={5} d={14} className="chest-lid-box" inside="bottom" />
          <span className="chest-latch" />
        </div>
      </div>
    </div>
  );
}

/**
 * The treasure room: a closed chest. Open it and the achievements fly out into the chest's
 * inventory, where each one can be picked up to read what it was for.
 */
export function Achievements() {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const rig = useRef<HTMLDivElement>(null);
  const lid = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const beam = useRef<HTMLDivElement>(null);
  const sparkLayer = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLUListElement>(null);
  const first = useRef(false);

  // pointer tilt: the chest leans a little toward the cursor
  useEffect(() => {
    const el = stage.current;
    if (!el || reduced()) return;
    const setY = gsap.quickTo(rig.current, "--tilt", { duration: 0.5, ease: "power3.out" });
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      setY(((e.clientX - r.left) / r.width - 0.5) * 22);
    };
    const leave = () => setY(0);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
    };
  }, []);

  // open: rattle, latch pops, the lid swings back and settles, light and sparkles rise,
  // then the loot arcs out of the chest into its slots. Close: the lid drops and the chest thuds.
  useEffect(() => {
    if (!first.current) {
      first.current = true;
      if (!open) return;
    }
    const still = reduced();
    const tl = gsap.timeline();
    if (!open) {
      if (still) gsap.set(lid.current, { "--open": 0 });
      else
        tl.to(lid.current, { "--open": 0, duration: 0.32, ease: "power2.in" })
          .to(inner.current, { autoAlpha: 0, duration: 0.2 }, 0)
          .to(beam.current, { autoAlpha: 0, duration: 0.25 }, 0)
          .to(stage.current, { keyframes: [{ scaleY: 0.94, scaleX: 1.03, duration: 0.07 }, { scaleY: 1, scaleX: 1, duration: 0.25, ease: "back.out(3)" }] });
      return () => {
        tl.kill();
      };
    }
    if (still) {
      gsap.set(lid.current, { "--open": 1 });
      gsap.set([inner.current, beam.current], { autoAlpha: 1 });
      return;
    }
    const from = stage.current?.getBoundingClientRect();
    const items = grid.current?.querySelectorAll<HTMLElement>("[data-loot]") ?? [];
    gsap.set(items, { autoAlpha: 0 });
    tl.to(stage.current, { keyframes: [{ rotate: -3 }, { rotate: 3 }, { rotate: -2 }, { rotate: 1 }, { rotate: 0 }], duration: 0.32, ease: "none" })
      .to(lid.current, { "--open": 0.12, duration: 0.08, ease: "power1.out" }, 0.2)
      .to(lid.current, { "--open": 0.04, duration: 0.08, ease: "power1.in" })
      .to(lid.current, { "--open": 1.08, duration: 0.42, ease: "power3.out" })
      .to(lid.current, { "--open": 1, duration: 0.3, ease: "sine.inOut" })
      .fromTo(inner.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3, ease: "power2.out" }, 0.48)
      .fromTo(beam.current, { autoAlpha: 0, scaleY: 0.2 }, { autoAlpha: 1, scaleY: 1, duration: 0.6, ease: "expo.out" }, 0.5);
    // sparkles drift up out of the opening
    const sparks = sparkLayer.current;
    if (sparks)
      for (let i = 0; i < 14; i++) {
        const p = document.createElement("span");
        p.className = "chest-spark";
        sparks.appendChild(p);
        tl.fromTo(
          p,
          { x: (Math.random() - 0.5) * 90, y: 0, autoAlpha: 1, scale: 1 },
          { x: `+=${(Math.random() - 0.5) * 60}`, y: -70 - Math.random() * 90, autoAlpha: 0, scale: 0.4, duration: 0.9 + Math.random() * 0.6, ease: "power1.out", onComplete: () => p.remove() },
          0.55 + i * 0.04,
        );
      }
    items.forEach((el, i) => {
      const to = el.getBoundingClientRect();
      const dx = from ? from.left + from.width / 2 - (to.left + to.width / 2) : 0;
      const dy = from ? from.top + from.height * 0.35 - (to.top + to.height / 2) : -60;
      const at = 0.7 + i * 0.11;
      tl.fromTo(
        el,
        { x: dx, y: dy, scale: 0.3, autoAlpha: 0 },
        { keyframes: [{ y: dy - 90, x: dx * 0.55, scale: 1.25, autoAlpha: 1, duration: 0.28, ease: "power2.out" }, { x: 0, y: 0, scale: 1, duration: 0.42, ease: "power2.in" }] },
        at,
      ).call(() => fx("pop"), undefined, at + 0.7);
    });
    return () => {
      tl.kill();
    };
  }, [open]);

  // closed and hovered: the lid lifts a crack and a sliver of light shows
  const peek = (on: boolean) => {
    if (open || reduced()) return;
    gsap.to(lid.current, { "--open": on ? 0.07 : 0, duration: 0.25, ease: "power2.out" });
    gsap.to(inner.current, { autoAlpha: on ? 0.35 : 0, duration: 0.25 });
  };

  const toggle = () => {
    if (open) {
      play("thud", { delay: reduced() ? 0 : 0.3 });
      haptic("tap");
      setOpen(false);
      return;
    }
    fx("chest", "success");
    setOpen(true);
    setSel(0);
    unlock("chest", { title: "Treasure hunter", body: "Open the achievements chest", icon: "gold_ore", kind: "goal" });
  };

  const a = achievements[sel];

  return (
    <Section
      id="achievements"
      layer="deep"
      depth={-8}
      title="Achievements"
      lead="Everything I've won or earned is locked in this chest. Open it, then pick one up to read about it."
      habitat={
        <Habitat
          mobs={["fox", "sheep", "rabbit"]}
          ground={{ top: "deepslate", side: "deepslate" }}
          decor={[
            { x: -0.9, block: "gold_ore" },
            { x: 0.9, block: "glow", glow: "#ffd27a" },
          ]}
          label="A fox, a sheep and a rabbit celebrating in the trophy cave"
        />
      }
    >
      <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] lg:gap-14">
        {/* the chest */}
        <div data-place className="flex flex-col items-center">
          <div
            ref={stage}
            className="relative cursor-pointer"
            onClick={toggle}
            onPointerEnter={() => peek(true)}
            onPointerLeave={() => peek(false)}
          >
            {/* the light that pours out once the lid is up */}
            <div ref={beam} aria-hidden className="chest-beam pointer-events-none absolute" style={{ opacity: 0, visibility: "hidden" }} />
            <Chest rig={rig} lid={lid} inner={inner} />
            <div ref={sparkLayer} aria-hidden className="pointer-events-none absolute top-[38%] left-1/2" />
          </div>
          <button type="button" onClick={toggle} aria-expanded={open} aria-controls="chest-inventory" className={`mc-btn mt-4 ${open ? "" : "mc-btn-grass"}`}>
            {open ? "Close the chest" : "Open the chest"}
          </button>
        </div>

        {/* the chest's inventory */}
        <div data-place id="chest-inventory">
          <div className="mc-panel">
            <div className="mc-panel-inner">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-display text-[16px] text-ink">Chest</p>
                <p className="text-[13px] text-[#3f3f3f]">{open ? `${achievements.length} achievements` : "Closed"}</p>
              </div>
              <ul ref={grid} className="mt-2 grid grid-cols-9 gap-[3px]" aria-label="Achievements in the chest">
                {Array.from({ length: SLOTS }, (_, i) => {
                  const item = open ? achievements[i] : undefined;
                  return (
                    <li key={i} className="mc-slot relative aspect-square">
                      {item && (
                        <button
                          type="button"
                          data-loot
                          onClick={() => {
                            fx("click", "tap");
                            setSel(i);
                          }}
                          aria-pressed={sel === i}
                          aria-label={item.title}
                          className={`group grid size-full place-items-center ${sel === i ? "shadow-[inset_0_0_0_2px_#fff] bg-white/25" : "hover:bg-white/20"}`}
                        >
                          <CssBlock block={item.icon} size={22} />
                          <span className="mc-tip pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 px-2 py-1 font-display text-[12px] whitespace-nowrap text-white group-hover:block">
                            {item.title}
                          </span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          {/* the picked-up award */}
          <div className="mt-6 min-h-[132px] bg-[#18181d] p-5 shadow-[0_0_0_3px_#000] sm:p-6" aria-live="polite">
            {open ? (
              <div className="flex items-start gap-5">
                <div className="relative grid size-[68px] shrink-0 place-items-center" style={{ clipPath: FRAME[a.tier], background: TIER_COLOR[a.tier] }}>
                  <div className="absolute inset-[4px] bg-[#3a3a3a]" style={{ clipPath: FRAME[a.tier] }} />
                  <span className="relative">
                    <CssBlock block={a.icon} size={30} />
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="font-display text-[13px]" style={{ color: TIER_COLOR[a.tier] }}>
                    {TIER_LABEL[a.tier]}, {a.year}
                  </p>
                  <h3 className="font-display text-[clamp(1.3rem,2.6vw,1.7rem)] leading-tight text-white">{a.title}</h3>
                  <p className="mt-1.5 max-w-[56ch] text-[15px] text-[#d7d3cc]">{a.detail}</p>
                </div>
              </div>
            ) : (
              <>
                <p className="text-[15px] text-[#bdb8b0]">
                  {achievements.length} achievements inside. Open the chest to take them out.
                </p>
                <ul className="sr-only">
                  {achievements.map((x) => (
                    <li key={x.title}>
                      {x.title}, {x.year}: {x.detail}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
      </div>
    </Section>
  );
}
