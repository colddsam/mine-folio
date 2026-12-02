"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useEffect, useRef, useState } from "react";
import { journey } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { unlock } from "@/lib/game";
import { getLenis } from "@/lib/scroll";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { CssBlock } from "../ui/CssBlock";
import { Habitat } from "../three/Habitat";
import { Section } from "../ui/Section";

gsap.registerPlugin(ScrollTrigger);

/** The minecart, seen from the side, with me riding in it. */
function Minecart() {
  return (
    <svg viewBox="0 0 16 16" className="size-full" shapeRendering="crispEdges" aria-hidden>
      {/* rider: hair, face, hoodie */}
      <rect x="5" y="0" width="6" height="2" fill="#2a1a10" />
      <rect x="5" y="2" width="6" height="3" fill="#c68a5a" />
      <rect x="5" y="2" width="1" height="1" fill="#2a1a10" />
      <rect x="6" y="3" width="1" height="1" fill="#1a1a1a" />
      <rect x="9" y="3" width="1" height="1" fill="#1a1a1a" />
      <rect x="7" y="4" width="2" height="1" fill="#9a5a3a" />
      <rect x="4" y="5" width="8" height="2" fill="#4a2fa0" />
      {/* the cart's bowl */}
      <rect x="0" y="6" width="16" height="7" fill="#1e1e22" />
      <rect x="1" y="7" width="14" height="5" fill="#8a8a94" />
      <rect x="1" y="7" width="14" height="1" fill="#b4b4be" />
      <rect x="1" y="10" width="14" height="1" fill="#6a6a74" />
      <rect x="3" y="8" width="1" height="2" fill="#6a6a74" />
      <rect x="12" y="8" width="1" height="2" fill="#6a6a74" />
      {/* wheels */}
      <rect x="2" y="12" width="4" height="4" fill="#111" />
      <rect x="10" y="12" width="4" height="4" fill="#111" />
      <rect x="3" y="13" width="2" height="2" fill="#5a5a5a" />
      <rect x="11" y="13" width="2" height="2" fill="#5a5a5a" />
    </svg>
  );
}

/**
 * My journey as a minecart line. Scrolling drives the cart down the rails; the rails it has
 * passed become powered, and each milestone is a station whose lamp lights as the cart arrives.
 * Tap a year to ride straight to that station.
 */
export function Journey() {
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<ScrollTrigger | null>(null);
  const stops = useRef<number[]>([]);
  const [at, setAt] = useState(-1);
  const atRef = useRef(-1);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    // where each station sits along the line, as a fraction of its length
    const measure = () => {
      const h = el.offsetHeight || 1;
      stops.current = [...el.querySelectorAll<HTMLElement>("[data-stop]")].map((s) => (s.offsetTop + 28) / h);
    };
    // the cart's wheels clack over the rail joints: every few ties, harder the faster it rolls
    let lastY: number | null = null,
      travel = 0,
      lastClack = 0;
    const st = ScrollTrigger.create({
      trigger: el,
      start: "top 60%",
      end: "bottom 60%",
      onRefresh: measure,
      onUpdate: (self) => {
        el.style.setProperty("--p", self.progress.toFixed(4));
        const y = self.progress * el.offsetHeight;
        if (lastY !== null) travel += Math.abs(y - lastY);
        lastY = y;
        if (travel > 56) {
          travel = 0;
          const v = Math.abs(self.getVelocity());
          const t = performance.now();
          if (t - lastClack > 70) {
            lastClack = t;
            play("rail", { intensity: Math.min(1, Math.max(0.3, v / 1800)), pitch: 0.9 + Math.min(0.3, v / 6000) });
            haptic("tick");
          }
        }
        let i = -1;
        stops.current.forEach((f, k) => self.progress >= f - 0.001 && (i = k));
        if (i === atRef.current) return;
        // arriving at a new station going down the line: its lamp lights
        if (i > atRef.current && i >= 0) {
          fx("chime", "tap");
          if (i === journey.length - 1) unlock("journey", { title: "End of the line", body: "Ride the minecart to the last station", icon: "iron_ore", kind: "goal" });
        }
        atRef.current = i;
        setAt(i);
      },
    });
    trigger.current = st;
    measure();
    return () => st.kill();
  }, []);

  // ride to a station: scroll until the cart reaches it
  const ride = (i: number) => {
    const st = trigger.current;
    if (!st) return;
    fx("click", "tap");
    const y = st.start + (stops.current[i] ?? 0) * (st.end - st.start) + 2;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(y, { duration: 1.2 });
    else scrollTo({ top: y, behavior: "smooth" });
  };

  return (
    <Section
      id="journey"
      layer="cave"
      depth={-40}
      title="Journey"
      lead="From the first block I placed to today. Scroll and the minecart rides the line, lighting each station as it arrives. Tap a year to ride straight there."
      habitat={
        <Habitat
          mobs={["wolf", "rabbit", "chicken"]}
          ground={{ top: "cobble", side: "stone" }}
          decor={[
            { x: -0.92, block: "glow", glow: "#ffc86a" },
            { x: 0.9, block: "iron_ore" },
          ]}
          label="A wolf, a rabbit and a chicken waiting at the end of the line"
        />
      }
    >
      <div ref={wrap} data-place className="journey relative" style={{ ["--p" as string]: 0 }}>
        {/* the line: wooden ties and two iron rails; behind the cart they turn into powered rails */}
        <div aria-hidden className="journey-track absolute top-0 bottom-0 left-[14px] w-[28px] md:left-1/2 md:-translate-x-1/2">
          <div className="journey-powered absolute inset-x-0 top-0" />
        </div>

        <ol className="relative space-y-6 md:space-y-0">
          {journey.map((m, i) => {
            const passed = i <= at;
            const here = i === at;
            const left = i % 2 === 0;
            return (
              <li key={m.year + m.title} data-stop className={`relative pl-16 md:w-1/2 md:pl-0 ${left ? "md:pr-16" : "md:ml-[50%] md:pl-16"} ${i ? "md:-mt-10" : ""}`}>
                {/* the station lamp on the track */}
                <span
                  aria-hidden
                  className={`absolute top-5 left-[17px] size-[22px] bg-cover [image-rendering:pixelated] shadow-[0_0_0_2px_#000] transition-[filter] duration-300 ${left ? "md:right-[-11px] md:left-auto" : "md:left-[-11px]"}`}
                  style={{ backgroundImage: `url(/textures/${passed ? "redstone_lamp_on" : "redstone_lamp"}.png)`, filter: passed ? "drop-shadow(0 0 8px rgb(255 200 106 / .8))" : undefined }}
                />
                <article
                  className={`relative bg-[#18181d] p-5 transition-[box-shadow,background-color] duration-300 sm:p-6 ${here ? "bg-[#202028]" : ""} ${
                    passed ? "shadow-[0_0_0_3px_#000,inset_0_3px_0_#ffc86a]" : "shadow-[0_0_0_3px_#000,inset_0_3px_0_#2e2e36]"
                  }`}
                >
                  <div className={`flex items-center gap-3 ${left ? "md:flex-row-reverse" : ""}`}>
                    <CssBlock block={m.icon} size={30} spin={here} />
                    <button
                      type="button"
                      onClick={() => ride(i)}
                      aria-label={`Ride to ${m.year}: ${m.title}`}
                      className={`font-display text-[30px] leading-none transition-colors hover:text-white ${passed ? "text-[#ffc86a]" : "text-[#8a8580]"}`}
                    >
                      {m.year}
                    </button>
                  </div>
                  <h3 className={`mt-3 font-display text-[20px] leading-snug text-white ${left ? "md:text-right" : ""}`}>{m.title}</h3>
                  {m.place && <p className={`mt-0.5 text-[13px] text-[#a8a29a] ${left ? "md:text-right" : ""}`}>{m.place}</p>}
                  <p className={`mt-2 text-[15px] leading-relaxed text-[#d7d3cc] ${left ? "md:text-right" : ""}`}>{m.detail}</p>
                </article>
              </li>
            );
          })}
        </ol>
        <div aria-hidden className="pointer-events-none absolute top-0 bottom-0 left-[14px] z-[2] w-[28px] md:left-1/2 md:-translate-x-1/2">
          <div className="journey-cart absolute left-1/2 size-14 -translate-x-1/2 -translate-y-1/2 md:size-[72px]">
            <Minecart />
          </div>
        </div>
      </div>
    </Section>
  );
}
