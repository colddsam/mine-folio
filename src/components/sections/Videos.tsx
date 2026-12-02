"use client";

import gsap from "gsap";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { channelUrl, videos, type Video } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { unlock } from "@/lib/game";
import { getLenis } from "@/lib/scroll";
import { Habitat } from "../three/Habitat";
import { useRoomPower } from "../ui/Redstone";
import { Section } from "../ui/Section";

const SCENES: Record<Video["scene"], { sky: string; ground: string; fill: string; deco: string; label: string }> = {
  plains: { sky: "linear-gradient(#3f86df,#9fd6f7)", ground: "/textures/grass_side.png", fill: "/textures/dirt.png", deco: "#fff6c4", label: "#5fc23a" },
  cave: { sky: "linear-gradient(#0c0c12,#26262e)", ground: "/textures/deep_diamond_ore.png", fill: "/textures/deepslate.png", deco: "#5ee8e0", label: "#3fd6d0" },
  nether: { sky: "linear-gradient(#3a0b0b,#8a2a12)", ground: "/textures/lava.png", fill: "/textures/lava.png", deco: "#ffb43a", label: "#ff6a2a" },
  ocean: { sky: "linear-gradient(#1b3d8a,#3d74d9)", ground: "/textures/sand.png", fill: "/textures/sand.png", deco: "#bfe9ff", label: "#4a8aff" },
};
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Generated pixel-landscape thumbnail, used until a real YouTube id is set. */
function Thumb({ v }: { v: Video }) {
  if (v.youtubeId)
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={`https://i.ytimg.com/vi/${v.youtubeId}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
    );
  const s = SCENES[v.scene];
  return (
    <div className="absolute inset-0" style={{ background: s.sky }} aria-hidden>
      <div className="absolute top-[14%] right-[12%] aspect-square size-[9%] min-w-5" style={{ background: s.deco, boxShadow: `0 0 40px 8px ${s.deco}66` }} />
      <div
        className="absolute inset-x-0 bottom-0 h-[34%] [image-rendering:pixelated]"
        style={{ backgroundImage: `url(${s.ground}), url(${s.fill})`, backgroundSize: "48px 48px", backgroundRepeat: "repeat-x, repeat", backgroundPosition: "top left, top left" }}
      />
      {v.scene === "plains" && (
        <>
          <div className="absolute bottom-[34%] left-[18%] h-[22%] w-[8%] bg-[url(/textures/log_side.png)] bg-[length:100%_auto] [image-rendering:pixelated]" />
          <div className="absolute bottom-[50%] left-[11%] h-[16%] w-[22%] bg-[url(/textures/leaves.png)] bg-[length:28px_28px] [image-rendering:pixelated]" />
        </>
      )}
    </div>
  );
}

/** the pixels of a music disc, worked out once: rim, grooves, label, spindle hole */
const DISC_PX: { x: number; y: number; k: "rim" | "body" | "groove" | "shine" | "label" | "hole" }[] = [];
for (let y = 0; y < 16; y++)
  for (let x = 0; x < 16; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 7.6) continue;
    const k = d < 1.2 ? "hole" : d < 3.3 ? "label" : d > 6.6 ? "rim" : (x + y) % 5 === 0 && d > 4.3 ? "groove" : x < 6 && y < 6 && d > 5 ? "shine" : "body";
    DISC_PX.push({ x, y, k });
  }
const DISC_FILL = { rim: "#2e2e2e", body: "#151515", groove: "#262626", shine: "#4a4a4a", hole: "#000" };

function Disc({ color, className = "" }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} shapeRendering="crispEdges" aria-hidden>
      {DISC_PX.map((p) => (
        <rect key={`${p.x}-${p.y}`} x={p.x} y={p.y} width="1.02" height="1.02" fill={p.k === "label" ? color : DISC_FILL[p.k]} />
      ))}
    </svg>
  );
}

/** The jukebox: dark boards, an iron frame, and the slot on top. */
function Jukebox() {
  return (
    <svg viewBox="0 0 16 16" className="size-full" shapeRendering="crispEdges" aria-hidden>
      <rect width="16" height="16" fill="#1e120a" />
      <rect x="1" y="1" width="14" height="14" fill="#5a3a20" />
      {[3, 6, 9, 12].map((y) => (
        <rect key={y} x="1" y={y} width="14" height="1" fill="#4a2e18" />
      ))}
      <rect x="1" y="1" width="14" height="2" fill="#3a2414" />
      <rect x="3" y="1" width="10" height="1" fill="#0a0604" />
      <rect x="5" y="6" width="6" height="6" fill="#2a1a10" />
      <rect x="6" y="7" width="4" height="4" fill="#3fd6d0" />
      <rect x="6" y="7" width="2" height="2" fill="#8af0ec" />
      <rect x="1" y="1" width="1" height="14" fill="#6e4a2a" />
    </svg>
  );
}

/** a note particle, like the ones a playing jukebox puffs out */
function Note({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 6 8" className="size-full" shapeRendering="crispEdges" aria-hidden>
      <rect x="3" y="0" width="1" height="6" fill={color} />
      <rect x="4" y="0" width="2" height="1" fill={color} />
      <rect x="5" y="1" width="1" height="1" fill={color} />
      <rect x="1" y="5" width="3" height="2" fill={color} />
      <rect x="0" y="6" width="1" height="1" fill={color} />
    </svg>
  );
}
const NOTE_COLORS = ["#5fff5f", "#ffd84a", "#ff6a5a", "#5ee8e0", "#d6a6ff"];

const heard = new Set<number>();

/**
 * The listening room: every video is a music disc. Put one in the jukebox (click it or drag it
 * on) and the screen tunes in to that video. Press play to watch it.
 */
export function Videos() {
  return (
    <Section
      id="videos"
      layer="cave"
      depth={-28}
      title="Videos"
      lead="Product demos and short skits from my YouTube channel, mostly about the tools I build, pressed onto discs. Put one in the jukebox to tune the screen in, then press play."
      habitat={
        <Habitat
          mobs={["bat", "bat", "bat", "bat"]}
          flyHeight={1.2}
          mobScale={1.7}
          ground={{ top: "deepslate", side: "deepslate" }}
          decor={[
            { x: -0.6, block: "amethyst_ore", glow: "#b07cf0" },
            { x: 0.55, block: "diamond_ore" },
          ]}
          label="Bats fluttering through a glowing cave"
        />
      }
    >
      <ListeningRoom />
    </Section>
  );
}

function ListeningRoom() {
  const powered = useRoomPower();
  // undefined: untouched (the first disc goes in when the room powers on); null: ejected
  const [picked, setPicked] = useState<number | null | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const current = picked === undefined ? (powered ? 0 : null) : picked;
  const v = current === null ? null : videos[current];

  const jukebox = useRef<HTMLDivElement>(null);
  const spinning = useRef<HTMLDivElement>(null);
  const noise = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const flyFrom = useRef<DOMRect | null>(null);
  const drag = useRef<{ i: number; x: number; y: number; el: HTMLElement; moved: boolean } | null>(null);

  // the disc flies from the rack onto the jukebox, then the screen tunes in through static
  useLayoutEffect(() => {
    if (current === null) return;
    const from = flyFrom.current;
    flyFrom.current = null;
    if (reduced()) return;
    const el = spinning.current;
    if (from && el) {
      const to = el.getBoundingClientRect();
      gsap.fromTo(
        el,
        { x: from.left + from.width / 2 - (to.left + to.width / 2), y: from.top + from.height / 2 - (to.top + to.height / 2), scale: from.width / to.width },
        { x: 0, y: 0, scale: 1, duration: 0.55, ease: "power3.inOut" },
      );
    }
    gsap.fromTo(noise.current, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.5, delay: from ? 0.5 : 0.15, ease: "steps(4)" });
  }, [current]);

  useEffect(() => {
    if (current === null) return;
    heard.add(current);
    if (heard.size === videos.length) unlock("jukebox", { title: "Disc jockey", body: "Play every disc in the jukebox", icon: "log_side", kind: "goal" });
  }, [current]);

  const insert = (i: number, from?: DOMRect) => {
    if (i === current) return;
    flyFrom.current = from ?? null;
    play("disc", { delay: from && !reduced() ? 0.5 : 0 });
    haptic("tap");
    setPlaying(false);
    setPicked(i);
    // on stacked layouts the screen can be scrolled away: once the disc lands, bring it back
    const r = screen.current?.getBoundingClientRect();
    if (r && (r.bottom < 80 || r.top > innerHeight - 120))
      setTimeout(() => {
        const el = screen.current;
        if (!el) return;
        const lenis = getLenis();
        if (lenis) lenis.scrollTo(el, { offset: -90 });
        else el.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      }, reduced() ? 0 : 600);
  };
  const eject = () => {
    fx("eject", "tap");
    setPlaying(false);
    setPicked(null);
  };

  // dragging a disc from the rack onto the jukebox
  const down = (i: number) => (e: PointerEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    drag.current = { i, x: e.clientX, y: e.clientY, el, moved: false };
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 6) return;
    d.moved = true;
    gsap.set(d.el, { x: dx, y: dy, scale: 1.25, zIndex: 30 });
  };
  const up = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved) {
      insert(d.i, d.el.getBoundingClientRect());
      return;
    }
    const box = jukebox.current?.getBoundingClientRect();
    const over = box && e.clientX > box.left - 30 && e.clientX < box.right + 30 && e.clientY > box.top - 60 && e.clientY < box.bottom + 20;
    const rect = d.el.getBoundingClientRect();
    gsap.to(d.el, { x: 0, y: 0, scale: 1, zIndex: 0, duration: over ? 0 : 0.35, ease: "power2.out" });
    if (over) insert(d.i, rect);
  };

  const color = v ? SCENES[v.scene].label : "#888";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-12">
      {/* the screen */}
      <div data-place ref={screen}>
        <div className="bg-[#1a1a1f] p-2.5 shadow-[0_0_0_3px_#000,inset_0_0_0_2px_#2e2e36] sm:p-3.5">
          <div className="relative aspect-video overflow-hidden bg-black">
            {v && playing && v.youtubeId ? (
              <iframe
                className="absolute inset-0 size-full"
                src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1&rel=0`}
                title={v.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            ) : v ? (
              <>
                <Thumb v={v} />
                <div className="absolute inset-0 grid place-items-center bg-black/15">
                  {v.youtubeId ? (
                    <button type="button" onClick={() => {
                        fx("click", "tap");
                        setPlaying(true);
                      }} className="tv-play" aria-label={`Play ${v.title}`}>
                      <PlayGlyph />
                    </button>
                  ) : (
                    <a href={v.href} target="_blank" rel="noreferrer" onClick={() => fx("click", "tap")} className="tv-play" aria-label={`Watch ${v.title} on YouTube`}>
                      <PlayGlyph />
                    </a>
                  )}
                </div>
                <span className="absolute right-2 bottom-2 bg-black/80 px-1.5 py-0.5 font-display text-[12px] text-white">{v.length}</span>
              </>
            ) : (
              <p className="absolute inset-0 z-[1] grid place-items-center px-6 text-center font-display text-[15px] text-white/85 pixel-shadow">Put a disc in the jukebox to tune in</p>
            )}
            {/* static between channels (always there when the screen is empty) */}
            <div ref={noise} aria-hidden className="tv-static pointer-events-none absolute inset-0" style={v ? { opacity: 0, visibility: "hidden" } : undefined} />
          </div>
        </div>
        <div className="mt-4 min-h-[3.5rem]" aria-live="polite">
          {v ? (
            <>
              <p className="font-display text-[14px]">
                <span className="text-[#bdb8b0]">Now playing: </span>
                <span className="now-playing">{v.title}</span>
              </p>
              <p className="mt-1 text-[14px] text-[#bdb8b0]">
                {v.length} long{v.views ? `, ${v.views} views` : ""}
              </p>
            </>
          ) : (
            <p className="text-[14px] text-[#bdb8b0]">The jukebox is empty.</p>
          )}
        </div>
      </div>

      {/* the jukebox and the disc rack */}
      <div data-place className="flex flex-col gap-6">
        <div className="flex items-end gap-5">
          <div ref={jukebox} className="relative w-[112px] shrink-0 sm:w-[128px]">
            {/* the disc sits in the slot and turns while it plays */}
            <div className="relative mx-auto -mb-3 h-14 w-full">
              {v && (
                <div ref={spinning} key={current} className="absolute bottom-0 left-1/2 size-16 -translate-x-1/2">
                  <Disc color={color} className="disc-spin size-full" />
                </div>
              )}
              {v &&
                NOTE_COLORS.map((c, i) => (
                  <span key={`${current}-${i}`} aria-hidden className="jukebox-note absolute bottom-6 size-4" style={{ left: `${18 + i * 16}%`, animationDelay: `${i * 0.55}s` }}>
                    <Note color={c} />
                  </span>
                ))}
            </div>
            <div className="relative aspect-square shadow-[0_0_0_3px_#000]">
              <Jukebox />
            </div>
          </div>
          <div className="min-w-0 pb-1">
            <p className="font-display text-[18px] text-white">Jukebox</p>
            <p className="mt-1 text-[14px] text-[#bdb8b0]">Click a disc, or drag it onto the jukebox.</p>
            {v && (
              <button type="button" onClick={eject} className="mc-btn mt-3 !min-h-9 !px-4 !text-[13px]">
                Eject disc
              </button>
            )}
          </div>
        </div>

        <ul className="space-y-2" aria-label="Discs">
          {videos.map((x, i) => {
            const inside = i === current;
            return (
              <li key={x.title}>
                <div className={`flex items-center gap-3 p-2 pr-3 shadow-[0_0_0_3px_#000] transition-colors ${inside ? "bg-[#26262e]" : "bg-[#18181d] hover:bg-[#202026]"}`}>
                  <button
                    type="button"
                    onPointerDown={down(i)}
                    onPointerMove={move}
                    onPointerUp={up}
                    onPointerCancel={() => (drag.current = null)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), insert(i, e.currentTarget.getBoundingClientRect()))}
                    aria-label={inside ? `${x.title} is in the jukebox` : `Put ${x.title} in the jukebox`}
                    aria-pressed={inside}
                    data-lenis-prevent-touch
                    className={`relative size-12 shrink-0 cursor-grab touch-none active:cursor-grabbing ${inside ? "opacity-30" : ""}`}
                  >
                    <Disc color={SCENES[x.scene].label} className="size-full" />
                  </button>
                  <button type="button" onClick={() => insert(i)} className="min-w-0 flex-1 text-left" tabIndex={-1} aria-hidden>
                    <span className="block font-display text-[15px] leading-snug text-white">{x.title}</span>
                    <span className="block text-[13px] text-[#bdb8b0]">
                      {inside ? "In the jukebox" : `${x.length}${x.views ? `, ${x.views} views` : ""}`}
                    </span>
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <a href={channelUrl} target="_blank" rel="noreferrer" className="mc-btn self-start" onClick={() => fx("click", "tap")}>
          Visit my channel
        </a>
      </div>
    </div>
  );
}

function PlayGlyph() {
  return (
    <svg viewBox="0 0 7 7" className="size-6" shapeRendering="crispEdges" fill="#fff" aria-hidden>
      <rect x="1" y="0" width="1" height="7" />
      <rect x="2" y="1" width="1" height="5" />
      <rect x="3" y="1" width="1" height="5" />
      <rect x="4" y="2" width="1" height="3" />
      <rect x="5" y="3" width="1" height="1" />
    </svg>
  );
}
