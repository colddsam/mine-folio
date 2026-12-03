"use client";

import gsap from "gsap";
import Image from "next/image";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { photos, type Photo } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { unlock } from "@/lib/game";
import { getLenis } from "@/lib/scroll";
import { ButterflyNotes, Garden } from "../fx/Garden";
import { Habitat } from "../three/Habitat";
import { Section } from "../ui/Section";

const PER_LINE = 3;
/** the drying line sags; a print pegged at fraction t along it hangs this far down (px) */
const SAG = 34;
const sagAt = (t: number) => 4 + SAG * 4 * t * (1 - t);
/** each print hangs a little crooked, the same way every time */
const tilt = (i: number) => ((i * 37) % 7) - 3;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function Print({ p, i, t, developed, onDevelop, onOpen }: { p: Photo; i: number; t: number; developed: boolean; onDevelop: () => void; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const touch = useRef(false);
  const swing = () => {
    onDevelop();
    if (!ref.current || reduced()) return;
    const r = tilt(i);
    // a pegged print swings like a pendulum and settles
    gsap.to(ref.current, {
      keyframes: [{ rotate: r + 7 }, { rotate: r - 5 }, { rotate: r + 3 }, { rotate: r - 1.5 }, { rotate: r }],
      duration: 1.3,
      ease: "sine.inOut",
      overwrite: true,
    });
  };
  return (
    // below desktop each print hangs from its own short cord (so prints wrap and always fit the
    // screen); on desktop they share one sagging line and hang lower toward its middle
    <div className="relative mt-5 shrink-0 justify-self-center lg:mt-[var(--sag)]" style={{ ["--sag" as string]: `${sagAt(t)}px` }}>
      <svg aria-hidden className="pointer-events-none absolute -top-[18px] left-1/2 h-4 w-[calc(100%+36px)] -translate-x-1/2 overflow-visible lg:hidden" viewBox="0 0 100 16" preserveAspectRatio="none">
        <path d="M0 2 Q50 14 100 2" fill="none" stroke="#b8a47e" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <span aria-hidden className="absolute -top-[18px] -left-[22px] size-2.5 -translate-y-1/2 bg-[#8a8a8a] shadow-[0_0_0_2px_#000] lg:hidden" />
      <span aria-hidden className="absolute -top-[18px] -right-[22px] size-2.5 -translate-y-1/2 bg-[#8a8a8a] shadow-[0_0_0_2px_#000] lg:hidden" />
      <button
        ref={ref}
        type="button"
        onPointerEnter={(e) => e.pointerType === "mouse" && swing()}
        onPointerDown={(e) => (touch.current = e.pointerType !== "mouse")}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && swing()}
        onClick={() => {
          // on touch there is no hover: the first tap develops the print, the next one opens it
          if (touch.current && !developed) return swing();
          onDevelop();
          onOpen();
        }}
        aria-label={`Open ${p.title}, ${p.place}`}
        className="group relative block origin-top text-left"
        style={{ rotate: `${tilt(i)}deg` }}
      >
        {/* the clothes peg */}
        <span aria-hidden className="absolute -top-4 left-1/2 z-10 h-7 w-3 -translate-x-1/2 bg-[#c19a62] shadow-[inset_-3px_0_0_#9a7444,0_0_0_2px_#3a2810]">
          <span className="absolute inset-x-0 top-3 h-[3px] bg-[#6a4a24]" />
        </span>
        <span className="inline-block bg-[#eceae4] p-2 pb-3 shadow-[0_14px_26px_-10px_rgb(0_0_0/.8)] transition-shadow group-hover:shadow-[0_18px_34px_-10px_rgb(0_0_0/.9)]">
          <span className="relative block overflow-hidden bg-[#d8d4cc]" style={{ aspectRatio: `${p.w} / ${p.h}`, height: `min(var(--print-h), calc((100vw - 96px) * ${p.h / p.w}))` }}>
            <Image
              src={p.src}
              alt=""
              fill
              sizes="(min-width: 1024px) 380px, 360px"
              unoptimized={p.src.endsWith(".svg")}
              className="print-img object-cover"
              data-dev={developed}
            />
          </span>
          <span className="mt-2.5 block w-0 min-w-full font-display text-[15px] leading-tight text-[#2d241a]">{p.title}</span>
          <span className="block w-0 min-w-full text-[13px] text-[#5a5248]">
            {p.place}, {p.year}
          </span>
        </span>
      </button>
    </div>
  );
}

/** The viewfinder: the photo framed like a camera's screen, with focus and shutter on every change. */
function Viewer({ index, onClose, onStep }: { index: number | null; onClose: () => void; onStep: (d: number) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const img = useRef<HTMLDivElement>(null);
  const blades = useRef<HTMLDivElement>(null);
  const focus = useRef<HTMLSpanElement>(null);
  const startX = useRef<number | null>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (index !== null && !d.open) {
      d.showModal();
      getLenis()?.stop();
    } else if (index === null && d.open) d.close();
  }, [index]);

  // every new frame: the shutter fires, then the lens hunts for focus and locks
  useEffect(() => {
    if (index === null) return;
    fx("shutter", "impact");
    if (reduced()) return;
    const tl = gsap.timeline();
    tl.fromTo(blades.current?.children ?? [], { scaleY: 1 }, { scaleY: 0, duration: 0.2, ease: "steps(3)" })
      .fromTo(
        img.current,
        { filter: "blur(14px)" },
        { keyframes: [{ filter: "blur(5px)" }, { filter: "blur(9px)" }, { filter: "blur(2px)" }, { filter: "blur(0px)" }], duration: 0.7, ease: "steps(4)" },
        0.05,
      )
      .fromTo(focus.current, { borderColor: "rgb(255 255 255 / .7)" }, { borderColor: "#7dff5a", duration: 0.01 })
      .to(focus.current, { borderColor: "rgb(255 255 255 / .7)", duration: 0.01, delay: 0.5 });
    return () => {
      tl.kill();
    };
  }, [index]);

  const p = index === null ? null : photos[index];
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
      aria-label={p ? `${p.title}, ${p.place}` : "Photo"}
      className="m-auto max-h-[100svh] w-[min(1100px,calc(100vw-16px))] overflow-visible bg-transparent p-0 text-white backdrop:bg-black/90"
    >
      {p && (
        <div data-lenis-prevent className="flex max-h-[100svh] flex-col items-center gap-4 overflow-y-auto px-1 py-4">
          <div className="relative touch-pan-y select-none" style={{ aspectRatio: `${p.w} / ${p.h}`, width: `min(100%, calc(66svh * ${p.w / p.h}))` }} onPointerDown={down} onPointerUp={up}>
            <div ref={img} className="absolute inset-0">
              <Image src={p.src} alt={`${p.title}, ${p.place}, ${p.year}`} fill sizes="100vw" unoptimized={p.src.endsWith(".svg")} className="object-contain" priority />
            </div>
            {/* viewfinder marks */}
            <span aria-hidden className="pointer-events-none absolute inset-3 sm:inset-5">
              {["top-0 left-0 border-t-2 border-l-2", "top-0 right-0 border-t-2 border-r-2", "bottom-0 left-0 border-b-2 border-l-2", "right-0 bottom-0 border-r-2 border-b-2"].map((c) => (
                <span key={c} className={`absolute size-6 border-white/80 sm:size-8 ${c}`} />
              ))}
              <span ref={focus} className="absolute top-1/2 left-1/2 size-10 -translate-1/2 border-2 border-white/70" />
            </span>
            {p.settings && (
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap justify-center gap-x-5 gap-y-1 bg-black/55 px-3 py-1.5 font-display text-[13px] text-white/90 sm:text-[14px]">
                {p.settings.split(", ").map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </div>
            )}
            {/* shutter blades */}
            <div ref={blades} aria-hidden className="pointer-events-none absolute inset-0 flex flex-col">
              <span className="flex-1 origin-top bg-black" style={{ transform: "scaleY(0)" }} />
              <span className="flex-1 origin-bottom bg-black" style={{ transform: "scaleY(0)" }} />
            </div>
          </div>
          <div className="flex w-full max-w-[min(100%,900px)] flex-wrap items-end justify-between gap-4 px-2">
            <div>
              <h3 className="font-display text-[clamp(1.3rem,3vw,1.9rem)] leading-tight">{p.title}</h3>
              <p className="text-[15px] text-[#d7d3cc]">
                {p.place}, {p.year}
                {p.post && (
                  <>
                    {". "}
                    <a href={p.post} target="_blank" rel="noreferrer" className="text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">
                      See it on Instagram
                    </a>
                  </>
                )}
              </p>
            </div>
            <div className="flex gap-2">
              <button type="button" className="mc-btn !min-h-10 !px-4 !text-[14px]" onClick={() => onStep(-1)} aria-label="Previous photo">
                Previous
              </button>
              <button type="button" className="mc-btn !min-h-10 !px-4 !text-[14px]" onClick={() => onStep(1)} aria-label="Next photo">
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
 * The darkroom: prints from my camera, pegged on drying lines under a red safelight.
 * They start pale; hovering or tapping one develops it. Click to look through the viewfinder.
 */
export function Hobby() {
  const [developed, setDeveloped] = useState<number[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const lines: number[][] = [];
  photos.forEach((_, i) => (i % PER_LINE === 0 ? lines.push([i]) : lines[lines.length - 1].push(i)));

  const develop = (i: number) => {
    if (developed.includes(i)) return;
    fx("page");
    const next = [...developed, i];
    setDeveloped(next);
    if (next.length === photos.length) unlock("darkroom", { title: "Darkroom regular", body: "Develop every print on the line", icon: "camera", kind: "goal" });
  };
  const developAll = () => {
    fx("chime", "tap");
    setDeveloped(photos.map((_, i) => i));
    unlock("darkroom", { title: "Darkroom regular", body: "Develop every print on the line", icon: "camera", kind: "goal" });
  };
  const step = (d: number) => {
    if (open === null) return;
    const n = (open + d + photos.length) % photos.length;
    develop(n);
    setOpen(n);
  };

  return (
    <Section
      id="hobby"
      layer="cave"
      depth={-32}
      title="Hobby"
      className="room-safelight"
      lead="Away from the keyboard I take photos, mostly around Kolkata: old houses, trams, ghats and whatever is in bloom. These prints are still drying. Hover or tap one to develop it, then open it to look closer."
      decor={<Garden />}
      habitat={
        <Habitat
          mobs={["cat", "parrot"]}
          flyHeight={1.3}
          mobScale={1.5}
          ground={{ top: "planks", side: "planks" }}
          decor={[
            { x: -0.9, block: "glow", glow: "#ff5a3a" },
            { x: 0.88, block: "planks" },
          ]}
          label="A cat and a parrot keeping the photographer company"
        />
      }
    >
      <div className="space-y-8 md:space-y-12">
        {lines.map((line, li) => (
          <div key={li} data-place className="pb-6">
            <div className="relative flex flex-wrap justify-center gap-x-10 gap-y-12 pt-1 [--print-h:200px] sm:[--print-h:210px] lg:grid lg:grid-cols-3 lg:gap-10 lg:[--print-h:calc((min(1240px,100vw)-144px)/4.8)]">
              {/* the drying line, nailed at both ends (desktop; smaller screens give each print its own) */}
              <svg aria-hidden className="pointer-events-none absolute inset-x-0 top-0 hidden h-10 w-full overflow-visible lg:block" viewBox="0 0 100 40" preserveAspectRatio="none">
                <path d={`M0 4 Q50 ${4 + SAG * 2} 100 4`} fill="none" stroke="#b8a47e" strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </svg>
              <span aria-hidden className="absolute top-0 -left-1 hidden size-3 -translate-y-1/2 bg-[#8a8a8a] shadow-[0_0_0_2px_#000] lg:block" />
              <span aria-hidden className="absolute top-0 -right-1 hidden size-3 -translate-y-1/2 bg-[#8a8a8a] shadow-[0_0_0_2px_#000] lg:block" />
              {line.map((i, k) => (
                <Print
                  key={photos[i].src}
                  p={photos[i]}
                  i={i}
                  t={(k + 0.5) / PER_LINE}
                  developed={developed.includes(i)}
                  onDevelop={() => develop(i)}
                  onOpen={() => setOpen(i)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <div data-place className="mt-4 flex flex-wrap items-center gap-4">
        <button type="button" onClick={developAll} disabled={developed.length === photos.length} className="mc-btn !min-h-10 !text-[14px] disabled:cursor-default disabled:opacity-60">
          {developed.length === photos.length ? "All prints developed" : "Develop all"}
        </button>
        <span className="text-[14px] text-[#bdb8b0]" aria-live="polite">
          {developed.length} of {photos.length} developed
        </span>
        <ButterflyNotes />
      </div>
      <Viewer index={open} onClose={() => setOpen(null)} onStep={step} />
    </Section>
  );
}
