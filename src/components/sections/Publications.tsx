"use client";

import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import { publications } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { unlock } from "@/lib/game";
import { play } from "@/lib/sound";
import { Habitat } from "../three/Habitat";
import { useRoomPower } from "../ui/Redstone";
import { Section } from "../ui/Section";

/** spine colours by kind of writing */
const KIND: Record<string, { spine: string; band: string }> = {
  Paper: { spine: "#6a3fb0", band: "#d9b44a" },
  Article: { spine: "#2f56b8", band: "#e8d9bd" },
  Tutorial: { spine: "#2a7a3e", band: "#d9b44a" },
};
const fallback = { spine: "#7a4a2a", band: "#e8d9bd" };

type Slot = { kind: "real"; index: number } | { kind: "filler"; w: number; h: number; color: string };

/** fill each shelf with plain books around the real ones, deterministically */
function shelves(perShelf: number) {
  let seed = 11;
  const r = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const colors = ["#4a2a1c", "#2c3a2a", "#3a2c4a", "#5a3a22", "#2a3448", "#4a3a2a", "#3d2430"];
  const rows: Slot[][] = [[], []];
  publications.forEach((_, i) => rows[i % 2].push({ kind: "real", index: i }));
  rows.forEach((row) => {
    while (row.length < perShelf) row.push({ kind: "filler", w: 14 + Math.round(r() * 10), h: 64 + Math.round(r() * 22), color: colors[Math.floor(r() * colors.length)] });
    // shuffle so the readable books sit among the others
    for (let i = row.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [row[i], row[j]] = [row[j], row[i]];
    }
  });
  return rows;
}

const opened = new Set<number>();

/**
 * The library: a bookshelf of real books among plain ones. Pull a book off the shelf and it
 * opens on the desk beside it, two pages: what it is, and what it says.
 */
export function Publications() {
  return (
    <Section
      id="publications"
      layer="deep"
      depth={8}
      title="Writing"
      lead="My research papers and posts from my Medium blog, shelved in the library. Pull a book off the shelf to read about it."
      habitat={
        <Habitat
          mobs={["scholar", "cat"]}
          ground={{ top: "planks", side: "planks" }}
          decor={[
            { x: -0.95, block: "bookshelf" },
            { x: -0.95, y: 1, block: "bookshelf" },
            { x: 0.95, block: "bookshelf" },
            { x: 0.82, block: "bookshelf" },
          ]}
          label="The librarian pacing between bookshelves with a cat"
          className="h-40 sm:h-48"
        />
      }
    >
      <Library />
    </Section>
  );
}

function Library() {
  const powered = useRoomPower();
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(() => shelves(11), []);
  const book = useRef<HTMLDivElement>(null);

  // once the room lights, the first book is already open on the desk
  const shown = open ?? (powered ? 0 : null);

  // the book opens: the cover swings, the pages settle
  useEffect(() => {
    if (shown === null || !book.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    gsap.fromTo(book.current, { scaleX: 0.15, autoAlpha: 0.4 }, { scaleX: 1, autoAlpha: 1, duration: 0.5, ease: "steps(5)" });
  }, [shown]);

  const pick = (i: number) => {
    fx("page", "tap");
    setOpen(i);
    opened.add(i);
    if (opened.size === publications.length) unlock("bookworm", { title: "Bookworm", body: "Open every book on the shelf", icon: "bookshelf", kind: "goal" });
  };

  const p = shown === null ? null : publications[shown];
  const k = p ? (KIND[p.kind] ?? fallback) : fallback;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12">
      {/* the shelf */}
      <div data-place className="bg-[url(/textures/planks.png)] bg-[length:48px_48px] p-3 shadow-[0_0_0_3px_#000] [image-rendering:pixelated]">
        {rows.map((row, ri) => (
          <div key={ri} className={`flex h-[124px] items-end gap-[3px] bg-[#1a120b] px-3 shadow-[inset_0_6px_10px_rgb(0_0_0/.6)] sm:h-[140px] ${ri ? "mt-3" : ""}`}>
            {row.map((slot, si) =>
              slot.kind === "filler" ? (
                <span key={si} aria-hidden className="block min-w-[3px] shrink" style={{ width: slot.w, height: `${slot.h}%`, background: slot.color, boxShadow: "inset -3px 0 0 rgb(0 0 0 / .35), inset 2px 0 0 rgb(255 255 255 / .06)" }} />
              ) : (
                <button
                  key={si}
                  type="button"
                  onClick={() => pick(slot.index)}
                  onMouseEnter={() => play("hover")}
                  aria-pressed={shown === slot.index}
                  aria-label={`${publications[slot.index].title} (${publications[slot.index].kind})`}
                  className={`glint relative flex h-[92%] w-[34px] shrink-0 items-center justify-center overflow-hidden transition-transform duration-200 hover:-translate-y-2 sm:w-[40px] ${shown === slot.index ? "-translate-y-3" : ""}`}
                  style={{
                    background: (KIND[publications[slot.index].kind] ?? fallback).spine,
                    boxShadow: `inset -4px 0 0 rgb(0 0 0 / .35), inset 3px 0 0 rgb(255 255 255 / .12)${shown === slot.index ? ", 0 0 0 2px #ffd84a" : ""}`,
                  }}
                >
                  <span aria-hidden className="absolute inset-x-0 top-3 h-[5px]" style={{ background: (KIND[publications[slot.index].kind] ?? fallback).band }} />
                  <span aria-hidden className="absolute inset-x-0 bottom-3 h-[5px]" style={{ background: (KIND[publications[slot.index].kind] ?? fallback).band }} />
                  <span className="max-h-[70%] truncate font-display text-[12px] text-white [writing-mode:vertical-rl]">{publications[slot.index].title}</span>
                </button>
              ),
            )}
          </div>
        ))}
        <p className="mt-3 bg-black/55 px-3 py-2 text-[13px] text-[#e8d9bd]">The bound books are readable; the rest of my posts are on Medium.</p>
      </div>

      {/* the open book */}
      <div data-place aria-live="polite">
        {p ? (
          <div ref={book} className="grid origin-left shadow-[0_0_0_3px_#000,0_18px_40px_-12px_rgb(0_0_0/.7)] sm:grid-cols-2" style={{ background: k.spine, padding: 8 }}>
            <article className="bg-[#efe4c8] p-5 text-[#2d241a] sm:p-6">
              <p className="font-display text-[14px]" style={{ color: k.spine }}>
                {p.kind}
              </p>
              <h3 className="mt-2 font-display text-[clamp(1.25rem,2.4vw,1.6rem)] leading-snug">{p.title}</h3>
              <p className="mt-3 text-[14px] text-[#5a4a36]">
                {p.venue}, {p.year}
              </p>
            </article>
            <div className="flex flex-col justify-between border-t-2 border-[#d8c9a6] bg-[#f3ead3] p-5 text-[#2d241a] sm:border-t-0 sm:border-l-2 sm:p-6">
              <p className="text-[16px] leading-relaxed">{p.summary}</p>
              {p.href && (
                <a href={p.href} target="_blank" rel="noreferrer" className="mc-btn mt-6 self-start" onClick={() => fx("click", "tap")}>
                  Read it
                </a>
              )}
            </div>
          </div>
        ) : (
          <p className="bg-[#18181d] p-6 text-[15px] text-[#bdb8b0] shadow-[0_0_0_3px_#000]">Pull a bound book off the shelf to open it here.</p>
        )}
      </div>
    </div>
  );
}
