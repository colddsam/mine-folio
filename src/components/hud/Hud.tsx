"use client";

import { useEffect, useRef, useState } from "react";
import { profile, sections, type BlockName } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { toast, useGame } from "@/lib/game";
import { scrollToId } from "@/lib/scroll";
import { BIOMES, nextBiome, nextTime, nextWeather, setSettings, TIME_LABEL, useWorld, WEATHER_LABEL, getWorld } from "@/lib/world";
import { CssBlock, headFaces } from "../ui/CssBlock";
import { OptionsMenu } from "./OptionsMenu";

const SLOT_BLOCK: Record<(typeof sections)[number]["id"], BlockName | "head"> = {
  spawn: "grass_side",
  about: "head",
  skills: "diamond_ore",
  projects: "planks",
  publications: "bookshelf",
  achievements: "gold_ore",
  designs: "cherry_leaves",
  videos: "log_side",
  hobby: "camera",
  journey: "iron_ore",
  contact: "redstone_ore",
};

/** the key that jumps to slot i: 1–9, then 0 and - */
const slotKey = (i: number) => (i < 9 ? String(i + 1) : i === 9 ? "0" : "-");

export function SlotIcon({ id, size }: { id: keyof typeof SLOT_BLOCK; size: number }) {
  const b = SLOT_BLOCK[id];
  return b === "head" ? <CssBlock faces={headFaces} size={size} /> : <CssBlock block={b} size={size} />;
}

export function Hud() {
  const [active, setActive] = useState(0);
  const [menu, setMenu] = useState(false);
  const xp = useRef<HTMLDivElement>(null);
  const depth = useRef<HTMLSpanElement>(null);
  const { settings, entered } = useWorld();
  const { mined, toasts } = useGame();

  // which section are we in? the last one whose top has passed 40% of the viewport
  useEffect(() => {
    let raf = 0;
    const els = () => sections.map((s) => document.getElementById(s.id));
    const update = () => {
      raf = 0;
      const line = innerHeight * 0.4;
      let idx = 0;
      els().forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= line) idx = i;
      });
      // at the very bottom, the last section is current even if it's short
      if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) idx = sections.length - 1;
      setActive((prev) => (prev === idx ? prev : idx));
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      if (xp.current) xp.current.style.transform = `scaleX(${p})`;
      if (depth.current) depth.current.textContent = String(Math.round(64 - p * 128));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    return () => {
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // keyboard: 1–9 and 0 sections, Esc menu, B/W/T world, M mute
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // the target can be the window or document (not an element) — only skip when typing in a field
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest("input, textarea, select, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!getWorld().entered) return;
      if (e.key === "Escape") {
        // an open dialog (options or a project chest) closes itself natively on Esc
        if (document.querySelector("dialog[open]")) return;
        // otherwise open the menu on the next frame, so this same keypress
        // doesn't immediately "cancel" the dialog we're about to show
        e.preventDefault();
        requestAnimationFrame(() => setMenu(true));
        fx("click", "tap");
        return;
      }
      // 1–9, then 0 and - for the tenth and eleventh slots, like the number row
      const n = e.key === "0" ? 10 : e.key === "-" ? 11 : Number(e.key);
      if (n >= 1 && n <= sections.length) {
        fx("click", "tap");
        scrollToId(sections[n - 1].id);
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "b") {
        nextBiome();
        fx("whoosh", "impact");
        const b = BIOMES.find((x) => x.id === getWorld().biome)!;
        toast({ title: b.label, body: "Biome changed", icon: b.block, kind: "task" });
      } else if (k === "w") {
        nextWeather();
        fx("toggle", "select");
        toast({ title: WEATHER_LABEL[getWorld().weather], body: "Weather changed", icon: "glow", kind: "task" });
      } else if (k === "t") {
        nextTime();
        fx("toggle", "select");
        toast({ title: TIME_LABEL[getWorld().time], body: "Time of day changed", icon: "glow", kind: "task" });
      } else if (k === "m") {
        setSettings({ sound: !getWorld().settings.sound });
        fx("toggle", "select");
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  const current = sections[active];

  return (
    <>
      {/* top bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-start justify-between gap-2 p-2.5 sm:p-4">
        <div className="hud-scale flex min-w-0 items-center gap-2">
          <a
            href="#spawn"
            onClick={(e) => {
              e.preventDefault();
              fx("click", "tap");
              scrollToId("spawn");
            }}
            className="pointer-events-auto flex h-10 shrink-0 items-center gap-2.5 bg-black/55 pr-3 pl-1.5 backdrop-blur-sm"
            aria-label={`${profile.name}, back to top`}
          >
            <CssBlock faces={headFaces} size={26} />
            <span className="hidden font-display text-[15px] text-white pixel-shadow md:inline">{profile.name}</span>
          </a>
          {/* where am I: current section + depth */}
          <div className="pointer-events-auto flex h-10 min-w-0 items-center gap-2 bg-black/55 px-3 font-display text-[13px] text-white backdrop-blur-sm" aria-live="polite">
            <span className="hidden text-white/55 sm:inline">Now in</span>
            <span key={current.id} className="truncate text-[#ffff55] animate-[slot-in_0.35s_var(--ease-pop)]">
              {current.label}
            </span>
            <span className="text-white/40" aria-hidden>
              |
            </span>
            <span className="text-white/55">Y</span>
            <span ref={depth} className="min-w-[3ch] text-right tabular-nums">
              64
            </span>
          </div>
        </div>
        <div className="hud-scale pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => {
              setSettings({ sound: !settings.sound });
              fx("toggle", "select");
            }}
            aria-pressed={settings.sound}
            aria-label={settings.sound ? "Mute sound" : "Turn sound on"}
            className="flex size-10 items-center justify-center gap-2 bg-black/55 font-display text-[13px] text-white backdrop-blur-sm transition-colors hover:bg-black/75 sm:w-auto sm:px-3"
          >
            <SpeakerIcon on={settings.sound} />
            <span className="hidden lg:inline">{settings.sound ? "Sound on" : "Sound off"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(true);
              fx("click", "tap");
            }}
            aria-haspopup="dialog"
            aria-label="Options"
            className="flex size-10 items-center justify-center gap-2 bg-black/55 font-display text-[13px] text-white backdrop-blur-sm transition-colors hover:bg-black/75 sm:w-auto sm:px-3"
          >
            <GearIcon />
            <span className="hidden lg:inline">Options</span>
          </button>
          <a
            href="#contact"
            onClick={(e) => {
              e.preventDefault();
              fx("click", "tap");
              scrollToId("contact");
            }}
            className="mc-btn mc-btn-grass !min-h-10 !px-3 !py-1.5 !text-[13px]"
          >
            Hire me
          </a>
        </div>
      </header>

      {/* advancement toasts */}
      <div className="hud-scale pointer-events-none fixed top-16 right-2.5 z-[60] flex w-[min(320px,calc(100vw-20px))] flex-col gap-2 sm:top-20 sm:right-4" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="mc-tip flex animate-[toast-in_0.35s_var(--ease-pop)] items-center gap-3 px-3 py-2.5">
            <CssBlock block={t.icon as BlockName} size={30} />
            <div className="min-w-0">
              <p className={`font-display text-[13px] ${t.kind === "challenge" ? "text-amethyst" : "text-gold"}`}>
                {t.kind === "challenge" ? "Challenge complete!" : t.kind === "goal" ? "Goal reached!" : "Advancement made!"}
              </p>
              <p className="truncate text-[14px] text-white">{t.title}</p>
              <p className="truncate text-[12px] text-white/60">{t.body}</p>
            </div>
          </div>
        ))}
      </div>

      {/* hotbar */}
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-50 flex flex-col items-center px-2 pb-[max(8px,env(safe-area-inset-bottom))]">
        <div className="hud-scale flex flex-col items-center">
        {/* the held item's name — always shows the section you're in */}
        <p className="mb-1 flex items-center gap-2 font-display text-[14px] text-white pixel-shadow sm:text-[15px]" aria-hidden>
          <span key={current.id} className="animate-[slot-in_0.35s_var(--ease-pop)]">
            {current.label}
          </span>
          <span className="text-white/50">
            {active + 1}/{sections.length}
          </span>
        </p>
        {/* XP bar = scroll progress; level = blocks mined */}
        <div className="relative mb-1 h-[7px] w-[min(100%,calc(10*36px+12px))] bg-black/70 sm:w-[calc(10*50px+12px)] lg:w-[calc(10*52px+12px)]" title="Scroll progress">
          <div ref={xp} className="h-full origin-left bg-[linear-gradient(#b7ff6a,#6cd63a)] shadow-[inset_0_-2px_0_rgba(0,0,0,0.25)]" style={{ transform: "scaleX(0)" }} />
          {mined > 0 && (
            <span className="absolute -top-[19px] right-0 font-display text-[13px] text-[#9dff5a]" style={{ textShadow: "1.5px 1.5px 0 #000, -1px -1px 0 #000" }} title="Blocks mined">
              {mined} mined
            </span>
          )}
        </div>
        <ol className="flex border-[3px] border-black bg-[#2b2b2b]/85 p-[2px] shadow-[inset_0_0_0_2px_#6b6b6b] backdrop-blur-sm sm:p-[3px]">
          {sections.map((s, i) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  fx("click", "tap");
                  scrollToId(s.id);
                }}
                onMouseEnter={() => fx("hover")}
                aria-current={active === i ? "location" : undefined}
                aria-label={`${slotKey(i)}: ${s.label}${active === i ? " (current section)" : ""}`}
                title={`${s.label} (${slotKey(i)})`}
                className={`group relative grid size-[26px] place-items-center min-[360px]:size-[30px] min-[400px]:size-[33px] sm:size-[50px] lg:size-[52px] ${active === i ? "z-10 bg-white/15" : "hover:bg-white/10"}`}
              >
                {active === i && <span aria-hidden className="pointer-events-none absolute -inset-[3px] border-[3px] border-white shadow-[0_0_0_2px_#000,0_0_14px_rgba(255,255,160,0.6)]" />}
                <span className={`transition-transform duration-200 ${active === i ? "-translate-y-0.5 scale-110" : "group-hover:-translate-y-0.5"}`}>
                  <span className="sm:hidden">
                    <SlotIcon id={s.id} size={18} />
                  </span>
                  <span className="hidden sm:block">
                    <SlotIcon id={s.id} size={26} />
                  </span>
                </span>
                <span className="absolute right-[3px] bottom-[1px] hidden font-display text-[11px] text-white/70 pixel-shadow sm:block">{slotKey(i)}</span>
              </a>
            </li>
          ))}
        </ol>
        </div>
      </nav>

      {entered && <OptionsMenu open={menu} onClose={() => setMenu(false)} />}
    </>
  );
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden fill="currentColor">
      <rect x="0" y="3" width="2" height="3" />
      <rect x="2" y="2" width="1" height="5" />
      <rect x="3" y="1" width="1" height="7" />
      {on ? (
        <>
          <rect x="5" y="3" width="1" height="3" />
          <rect x="6" y="2" width="1" height="1" />
          <rect x="6" y="6" width="1" height="1" />
          <rect x="7" y="1" width="1" height="1" opacity=".7" />
          <rect x="7" y="7" width="1" height="1" opacity=".7" />
          <rect x="8" y="2" width="1" height="5" opacity=".7" />
        </>
      ) : (
        <>
          <rect x="5" y="3" width="1" height="1" />
          <rect x="7" y="3" width="1" height="1" />
          <rect x="6" y="4" width="1" height="1" />
          <rect x="5" y="5" width="1" height="1" />
          <rect x="7" y="5" width="1" height="1" />
        </>
      )}
    </svg>
  );
}

function GearIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden fill="currentColor">
      <rect x="3" y="0" width="3" height="1" />
      <rect x="3" y="8" width="3" height="1" />
      <rect x="0" y="3" width="1" height="3" />
      <rect x="8" y="3" width="1" height="3" />
      <rect x="1" y="1" width="7" height="7" />
      <rect x="3" y="3" width="3" height="3" fill="#1d1d1d" />
    </svg>
  );
}
