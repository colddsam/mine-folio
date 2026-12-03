"use client";

import gsap from "gsap";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { SectionId } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { SlotIcon } from "../hud/Hud";
import { Lever, PowerCtx, Wire } from "./Redstone";

export type SectionLayer = "dirt" | "stone" | "deep" | "cave" | "obsidian";

/**
 * A room in the underground base. It sits dark until a redstone signal reaches it —
 * automatically as you arrive, or by pulling its lever — then its lamp lights, the room
 * warms up, and its content is placed. Content is never locked: it only animates in.
 */
export function Section({
  id,
  layer,
  depth,
  title,
  lead,
  children,
  className = "",
  topStrip,
  habitat,
  decor,
}: {
  id: SectionId;
  layer: SectionLayer;
  depth: number;
  title: string;
  lead?: ReactNode;
  children: ReactNode;
  className?: string;
  topStrip?: ReactNode;
  /** a full-width strip of living world (mobs) at the bottom of the section */
  habitat?: ReactNode;
  /** something living in the room itself, outside the content column (it sees the room's power) */
  decor?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const [lit, setLit] = useState(false);
  const touched = useRef(false);
  const revealed = useRef(false);

  // hide the room's content until the first signal arrives
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !ref.current) return;
    const items = ref.current.querySelectorAll("[data-place]");
    gsap.set(items, { autoAlpha: 0, y: 24 });
  }, []);

  // arriving powers the room (unless the visitor already flipped its lever)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout>;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !touched.current) {
          timer = setTimeout(() => setLit(true), 250);
          io.disconnect();
        }
      },
      { threshold: 0.18 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      clearTimeout(timer);
    };
  }, []);

  // the first time the lamp lights, place the room's content
  useEffect(() => {
    if (!lit || revealed.current || !ref.current) return;
    revealed.current = true;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.to(ref.current.querySelectorAll("[data-place]"), {
      autoAlpha: 1,
      y: 0,
      duration: 0.6,
      ease: "expo.out",
      stagger: 0.06,
      delay: 0.45, // after the signal has run down the wire
    });
  }, [lit]);

  const toggle = useCallback(() => {
    touched.current = true;
    const next = !lit;
    setLit(next);
    fx("lever", "tap");
    if (next) setTimeout(() => fx("chime"), 420);
  }, [lit]);

  return (
    <section id={id} ref={ref} data-lit={lit} className={`room room-${layer} relative scroll-mt-0 pt-24 sm:pt-28 ${habitat ? "" : "pb-28 sm:pb-32"} ${className}`}>
      <div aria-hidden className="room-glow pointer-events-none absolute inset-0" />
      {topStrip}
      {decor && <PowerCtx.Provider value={lit}>{decor}</PowerCtx.Provider>}
      <div className="content-scale relative z-[2] mx-auto max-w-[1240px] px-5 sm:px-8">
        <div data-heading className="mb-10 flex flex-col gap-5 sm:mb-14 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-3 sm:flex-nowrap sm:gap-3">
            <Lever on={lit} onToggle={toggle} label={lit ? `Switch off the ${title} room` : `Power the ${title} room`} />
            <Wire on={lit} length={28} />
            <span className="room-lamp shrink-0" data-on={lit}>
              <SlotIcon id={id} size={44} />
            </span>
            <h2 className="w-full font-display text-[clamp(2.1rem,5.4vw,4rem)] sm:ml-2 sm:w-auto sm:whitespace-nowrap leading-none font-bold text-white pixel-shadow-lg">{title}</h2>
          </div>
          {lead && <p className="max-w-[52ch] text-[15px] text-[#d7d3cc] sm:text-base md:text-right">{lead}</p>}
        </div>
        <PowerCtx.Provider value={lit}>{children}</PowerCtx.Provider>
      </div>
      {habitat && <div className="relative z-[2] mt-2 sm:mt-4">{habitat}</div>}
      {/* the depth readout: at the top of rooms whose floor (the mob strip) meets the next room directly */}
      <span aria-hidden data-depth className={`pointer-events-none absolute left-4 z-[2] font-display text-[12px] text-white/40 sm:left-6 ${habitat ? "top-3" : "bottom-3"}`}>
        Y {depth}
      </span>
    </section>
  );
}
