"use client";

import gsap from "gsap";
import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { designs, photoProfile } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { unlock } from "@/lib/game";
import { getLenis } from "@/lib/scroll";
import { Cobweb } from "../fx/Cobweb";
import { Danglers } from "../fx/Danglers";
import { Fireflies } from "../fx/Fireflies";
import { Habitat } from "../three/Habitat";
import { Section } from "../ui/Section";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** each frame hangs a touch crooked, the same way every time */
const tilt = (i: number) => (((i * 53) % 5) - 2) * 0.6;
const seen = new Set<number>();

/** A design in an oak item frame, hung on the cave wall. */
function Frame({ i, onOpen }: { i: number; onOpen: () => void }) {
  const d = designs[i];
  const ref = useRef<HTMLButtonElement>(null);
  const nudge = () => {
    if (!ref.current || reduced()) return;
    const r = tilt(i);
    // knocked on the wall: a small swing on its nail, then still
    gsap.to(ref.current, { keyframes: [{ rotate: r + 2.5 }, { rotate: r - 1.5 }, { rotate: r + 0.6 }, { rotate: r }], duration: 0.8, ease: "sine.inOut", overwrite: "auto" }); // "auto": only replaces an earlier swing, never the room's fade-in
  };
  return (
    <button
      ref={ref}
      type="button"
      data-place
      onPointerEnter={(e) => e.pointerType === "mouse" && nudge()}
      onClick={() => {
        nudge();
        onOpen();
      }}
      aria-label={`Open ${d.title}, ${d.context}`}
      className="group relative mb-5 block w-full origin-top break-inside-avoid text-left sm:mb-7"
      style={{ rotate: `${tilt(i)}deg` }}
    >
      {/* the nail it hangs from */}
      <span aria-hidden className="absolute -top-2 left-1/2 z-10 size-2.5 -translate-x-1/2 bg-[#8a8a8a] shadow-[0_0_0_2px_#000]" />
      <span className="block bg-[url(/textures/planks.png)] bg-[length:32px_32px] p-[7px] shadow-[0_0_0_3px_#000,0_16px_28px_-12px_rgb(0_0_0/.85)] [image-rendering:pixelated] transition-transform duration-300 group-hover:-translate-y-1">
        {/* very tall pieces show their top on the wall (so the columns stay even); the viewer shows all of it */}
        <span className="relative block overflow-hidden bg-[#1b1712] shadow-[inset_0_0_0_2px_#3a2c1c]" style={{ aspectRatio: `1 / ${Math.min(d.h / d.w, 1.5)}` }}>
          <Image src={d.src} alt="" fill sizes="(min-width: 1024px) 300px, (min-width: 640px) 33vw, 50vw" className="object-cover object-top [image-rendering:auto]" />
        </span>
      </span>
      <span className="mt-2.5 block font-display text-[14px] leading-tight text-white sm:text-[15px]">{d.title}</span>
      <span className="block text-[12px] text-[#bdb8b0] sm:text-[13px]">
        {d.context}, {d.year}
      </span>
    </button>
  );
}

/** A closer look: the piece on its own, with the previous and next ones a click or swipe away. */
function Viewer({ index, onClose, onStep }: { index: number | null; onClose: () => void; onStep: (d: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const art = useRef<HTMLDivElement>(null);
  const startX = useRef<number | null>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (index !== null && !el.open) {
      el.showModal();
      getLenis()?.stop();
    } else if (index === null && el.open) el.close();
  }, [index]);

  useEffect(() => {
    if (index === null) return;
    fx("place", "tap");
    if (reduced()) return;
    const t = gsap.fromTo(art.current, { scale: 0.94, autoAlpha: 0 }, { scale: 1, autoAlpha: 1, duration: 0.35, ease: "back.out(1.8)" });
    return () => {
      t.kill();
    };
  }, [index]);

  const d = index === null ? null : designs[index];
  const down = (e: PointerEvent) => (startX.current = e.clientX);
  const up = (e: PointerEvent) => {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    startX.current = null;
    if (Math.abs(dx) > 50) onStep(dx < 0 ? 1 : -1);
  };

  return (
    <dialog
      ref={dialog}
      onClose={() => {
        getLenis()?.start();
        onClose();
      }}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") onStep(1);
        if (e.key === "ArrowLeft") onStep(-1);
      }}
      aria-label={d ? `${d.title}, ${d.context}` : "Design"}
      className="m-auto max-h-[100svh] w-[min(1000px,calc(100vw-16px))] overflow-visible bg-transparent p-0 text-white backdrop:bg-black/90"
    >
      {d && (
        <div data-lenis-prevent className="flex max-h-[100svh] flex-col items-center gap-4 overflow-y-auto px-1 py-4">
          <div
            ref={art}
            className="relative touch-pan-y bg-[url(/textures/planks.png)] bg-[length:32px_32px] p-2 shadow-[0_0_0_3px_#000] select-none [image-rendering:pixelated]"
            style={{ width: `min(100%, calc(72svh * ${d.w / d.h}))` }}
            onPointerDown={down}
            onPointerUp={up}
          >
            <div className="relative bg-[#1b1712]" style={{ aspectRatio: `${d.w} / ${d.h}` }}>
              <Image src={d.src} alt={`${d.title}: ${d.context}, ${d.year}`} fill sizes="(min-width: 1000px) 1000px, 100vw" className="object-contain [image-rendering:auto]" priority />
            </div>
          </div>
          <div className="flex w-full max-w-[min(100%,900px)] flex-wrap items-end justify-between gap-4 px-2">
            <div>
              <h3 className="font-display text-[clamp(1.3rem,3vw,1.9rem)] leading-tight">{d.title}</h3>
              <p className="text-[15px] text-[#d7d3cc]">
                {d.context}, {d.year}
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="mc-btn !min-h-10 !px-4 !text-[14px]" onClick={() => onStep(-1)} aria-label="Previous design">
                Previous
              </button>
              <button type="button" className="mc-btn !min-h-10 !px-4 !text-[14px]" onClick={() => onStep(1)} aria-label="Next design">
                Next
              </button>
              <button type="button" className="mc-btn mc-btn-grass !min-h-10 !px-4 !text-[14px]" onClick={() => dialog.current?.close()}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

/**
 * The gallery: typographic posters (mostly Bengali lettering) in oak item frames on the cave
 * wall. Click one to look closer.
 */
export function Designs() {
  const [open, setOpen] = useState<number | null>(null);
  const show = (i: number) => {
    seen.add(i);
    if (seen.size === designs.length) unlock("curator", { title: "Art critic", body: "Look closely at every design on the wall", icon: "cherry_leaves", kind: "goal" });
    setOpen(i);
  };
  const step = (dir: number) => open !== null && show((open + dir + designs.length) % designs.length);

  return (
    <Section
      id="designs"
      layer="cave"
      depth={-24}
      title="Design"
      lead="Away from code I letter words by hand. These typographic posters are from 2022, mostly lines of Bengali poetry and song. Pick a frame to look closer."
      decor={
        <>
          <Cobweb />
          <Cobweb side="left" seed={29} />
          <Danglers />
          <Fireflies />
        </>
      }
      habitat={
        <Habitat
          mobs={["slime", "slime"]}
          ground={{ top: "cobble", side: "cobble" }}
          decor={[
            { x: -0.75, block: "emerald_ore" },
            { x: 0.62, block: "glow", glow: "#ffc86a" },
          ]}
          label="Slimes bouncing across a lamplit cobblestone cave"
        />
      }
    >
      <div className="columns-2 gap-4 pt-2 sm:columns-3 sm:gap-7 lg:columns-4 lg:gap-9">
        {designs.map((d, i) => (
          <Frame key={d.src} i={i} onOpen={() => show(i)} />
        ))}
      </div>
      <p data-place className="mt-4 text-[14px] text-[#bdb8b0]">
        More of my design and photography is on{" "}
        <a href={photoProfile} target="_blank" rel="noreferrer" className="text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
          Instagram
        </a>
        .
      </p>
      <Viewer index={open} onClose={() => setOpen(null)} onStep={step} />
    </Section>
  );
}
