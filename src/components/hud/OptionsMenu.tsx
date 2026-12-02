"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { BlockName } from "@/data/portfolio";
import { fx } from "@/lib/feedback";
import { canVibrate } from "@/lib/haptics";
import { getLenis } from "@/lib/scroll";
import { BIOMES, setBiome, setSettings, setTime, setWeather, TIME_LABEL, useWorld, WEATHER_FOR, WEATHER_LABEL, type TimeOfDay } from "@/lib/world";
import { WeatherIcon } from "../sections/Hero";
import { CssBlock } from "../ui/CssBlock";
import { Lever, Wire } from "../ui/Redstone";

const TABS = [
  { id: "sound", label: "Sound and feel", short: "Sound", icon: "glow" },
  { id: "world", label: "World", short: "World", icon: "grass_side" },
  { id: "controls", label: "Controls", short: "Controls", icon: "cobble" },
] as const;
type Tab = (typeof TABS)[number]["id"];

/** One setting on the redstone board: pull the lever, the signal runs, the lamp lights. */
function Switch({ label, note, on, disabled, onChange }: { label: string; note: string; on: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <li className={`flex items-center gap-3 py-2.5 ${disabled ? "opacity-55" : ""}`}>
      <Lever on={on} onToggle={() => !disabled && onChange(!on)} label={`${label}: ${on ? "on" : "off"}`} size={38} />
      <Wire on={on} length={26} />
      <span
        aria-hidden
        className="size-6 shrink-0 bg-cover [image-rendering:pixelated] shadow-[0_0_0_2px_#000] transition-[filter] duration-300"
        style={{ backgroundImage: `url(/textures/${on ? "redstone_lamp_on" : "redstone_lamp"}.png)`, filter: on ? "drop-shadow(0 0 8px rgb(255 200 106 / .8))" : undefined }}
      />
      <span className="min-w-0 pl-1">
        <span className="block font-display text-[16px] text-white">
          {label} <span className={on ? "text-[#ffc86a]" : "text-[#8a8580]"}>{on ? "On" : "Off"}</span>
        </span>
        <span className="block text-[13px] text-[#bdb8b0]">{note}</span>
      </span>
    </li>
  );
}

/** A pixel keycap. */
function Key({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-grid min-w-10 place-items-center bg-[#e8e8e8] px-2 py-1.5 font-display text-[15px] text-[#1e1e1e] shadow-[inset_-3px_-4px_0_#9a9a9a,inset_3px_2px_0_#fff,0_0_0_2px_#000]">
      {children}
    </kbd>
  );
}

const ARC: Record<TimeOfDay, number> = { sunset: -62, day: 0, night: 62 };

/**
 * The pause screen. Three tabs on a game GUI panel: sound and feel as levers on a redstone
 * board, the world (biome, weather, time) as things you pick, and every keyboard control.
 */
export function OptionsMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const { settings, biome, weather, time } = useWorld();
  const [vibe] = useState(() => (typeof navigator === "undefined" ? false : canVibrate()));
  const [tab, setTab] = useState<Tab>("sound");

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      getLenis()?.stop();
    } else if (!open && d.open) d.close();
  }, [open]);

  const pick = (t: Tab) => {
    fx("click", "tap");
    setTab(t);
  };
  // arrow keys move between tabs, the way a tab list should
  const onTabKey = (e: KeyboardEvent) => {
    const i = TABS.findIndex((t) => t.id === tab);
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + TABS.length) % TABS.length;
    pick(TABS[n].id);
    tabs.current[n]?.focus();
  };

  const b = BIOMES.find((x) => x.id === biome)!;

  return (
    <dialog
      ref={dialog}
      data-options
      onClose={() => {
        getLenis()?.start();
        onClose();
      }}
      onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      aria-labelledby="options-title"
      className="m-auto max-h-[94svh] w-[min(880px,calc(100vw-16px))] overflow-visible bg-transparent p-0 text-white backdrop:bg-[#0b0b0f]/80 backdrop:backdrop-blur-[4px]"
    >
      {/* data-lenis-prevent: let this panel scroll natively while smooth-scroll has the page locked */}
      <div data-lenis-prevent className="max-h-[94svh] overflow-y-auto overscroll-contain p-1">
        {/* the pause bar */}
        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1 pb-4">
          <div>
            <h2 id="options-title" className="font-display text-[clamp(1.8rem,5vw,2.4rem)] leading-none pixel-shadow-lg">
              Options
            </h2>
            <div className="mt-2 flex items-center gap-2 text-[14px] text-[#d7d3cc]">
              <CssBlock block={b.block as BlockName} size={16} />
              Paused in the {b.label.toLowerCase()}, {WEATHER_LABEL[weather].toLowerCase()}, {TIME_LABEL[time].toLowerCase()}
            </div>
          </div>
          <button type="button" className="mc-btn mc-btn-grass !min-h-11" onClick={() => dialog.current?.close()}>
            Back to portfolio
          </button>
        </div>

        {/* tabs sit on top of the panel, like a creative inventory */}
        <div role="tablist" aria-label="Option groups" className="no-scrollbar flex gap-1 overflow-x-auto px-1" onKeyDown={onTabKey}>
          {TABS.map((t, i) => {
            const on = tab === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => void (tabs.current[i] = el)}
                type="button"
                role="tab"
                id={`opt-tab-${t.id}`}
                aria-selected={on}
                aria-controls={`opt-panel-${t.id}`}
                tabIndex={on ? 0 : -1}
                onClick={() => pick(t.id)}
                className={`flex flex-1 items-center justify-center gap-2 px-2 font-display text-[14px] transition-colors sm:flex-none sm:justify-start sm:gap-2.5 sm:px-4 sm:text-[15px] ${
                  on ? "relative z-[1] -mb-[3px] bg-[#c6c6c6] pt-3 pb-3.5 text-[#1e1e1e] shadow-[inset_3px_3px_0_#fff,0_-3px_0_#000,3px_0_0_#000,-3px_0_0_#000]" : "mt-1.5 bg-[#8b8b8b] py-2.5 text-[#2a2a2a] shadow-[inset_3px_3px_0_#b5b5b5,inset_-3px_0_0_#555] hover:bg-[#a0a0a0]"
                }`}
              >
                <CssBlock block={t.icon} size={20} spin={on} />
                <span className="sm:hidden">{t.short}</span>
                <span className="max-sm:hidden">{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mx-1 bg-[#c6c6c6] p-4 text-[#1e1e1e] sm:min-h-[420px] shadow-[inset_3px_3px_0_#fff,inset_-3px_-3px_0_#555,0_0_0_3px_#000] sm:p-6">
          {tab === "sound" && (
            <div id="opt-panel-sound" role="tabpanel" aria-labelledby="opt-tab-sound">
              <ul className="bg-[#1e1e24] px-4 py-2 shadow-[inset_3px_3px_0_#0e0e12,inset_-3px_-3px_0_#3a3a44] sm:px-5">
                <Switch label="Sound effects" note="Clicks, blocks breaking, animal calls" on={settings.sound} onChange={(v) => (setSettings({ sound: v }), fx("lever", "select"))} />
                <Switch
                  label="Music"
                  note="Gentle piano made as you listen"
                  on={settings.music}
                  onChange={(v) => (setSettings({ music: v, sound: v ? true : settings.sound }), fx("lever", "select"))}
                />
                <Switch
                  label="Haptics"
                  note={vibe ? "Taps and buzzes you can feel" : "This device can't vibrate"}
                  on={settings.haptics && vibe}
                  disabled={!vibe}
                  onChange={(v) => (setSettings({ haptics: v }), fx("lever", v ? "success" : undefined))}
                />
                <Switch label="Weather effects" note="Rain, snow and lightning drawn over the page" on={settings.weatherFx} onChange={(v) => (setSettings({ weatherFx: v }), fx("lever", "select"))} />
              </ul>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
                <label htmlFor="opt-volume" className="w-28 shrink-0 font-display text-[16px]">
                  Volume {Math.round(settings.volume * 100)}%
                </label>
                <input
                  id="opt-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={10}
                  value={Math.round(settings.volume * 100)}
                  onChange={(e) => setSettings({ volume: Number(e.target.value) / 100 })}
                  onPointerUp={() => fx("chime")}
                  className="mc-range min-w-[160px] flex-1"
                />
                <button type="button" className="mc-btn !min-h-10 !px-4 !text-[14px]" onClick={() => fx("chime", "tap")} disabled={!settings.sound}>
                  Play a note
                </button>
              </div>
              {!settings.sound && <p className="mt-2 text-[13px] text-[#3f3f3f]">Sound is off. Pull the first lever to hear it.</p>}
            </div>
          )}

          {tab === "world" && (
            <div id="opt-panel-world" role="tabpanel" aria-labelledby="opt-tab-world" className="space-y-6">
              <fieldset>
                <legend className="mb-2.5 font-display text-[16px]">Biome</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {BIOMES.map((x) => {
                    const on = biome === x.id;
                    return (
                      <button
                        key={x.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() => (setBiome(x.id), fx("whoosh", "impact"))}
                        className={`flex flex-col items-center gap-2 px-2 pt-4 pb-3 text-center transition-colors ${
                          on ? "bg-[#2a2a30] text-white shadow-[0_0_0_3px_#000,inset_0_0_0_2px_#ffc86a]" : "bg-[#8b8b8b] shadow-[inset_2px_2px_0_#b5b5b5,inset_-2px_-2px_0_#555] hover:bg-[#9c9c9c]"
                        }`}
                      >
                        <CssBlock block={x.block as BlockName} size={40} spin={on} />
                        <span className="font-display text-[15px]">{x.label}</span>
                        <span className={`text-[12px] leading-snug ${on ? "text-[#d7d3cc]" : "text-[#2a2a2a]"}`}>{x.blurb}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid gap-6 sm:grid-cols-2">
                <fieldset>
                  <legend className="mb-2.5 font-display text-[16px]">Weather</legend>
                  <div className="flex flex-wrap gap-2">
                    {WEATHER_FOR[biome].map((w) => {
                      const on = weather === w;
                      return (
                        <button
                          key={w}
                          type="button"
                          aria-pressed={on}
                          onClick={() => (setWeather(w), fx("toggle", "select"))}
                          className={`flex h-11 items-center gap-2 px-3 font-display text-[14px] transition-colors ${
                            on ? "bg-[#2a2a30] text-white shadow-[0_0_0_3px_#000,inset_0_0_0_2px_#ffc86a]" : "bg-[#8b8b8b] shadow-[inset_2px_2px_0_#b5b5b5,inset_-2px_-2px_0_#555] hover:bg-[#9c9c9c]"
                          }`}
                        >
                          <span className={on ? "" : "bg-[#3a3a44] p-0.5"}>
                            <WeatherIcon w={w} />
                          </span>
                          {WEATHER_LABEL[w]}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[13px] text-[#3f3f3f]">Each biome has its own weather.</p>
                </fieldset>

                <fieldset>
                  <legend className="mb-2.5 font-display text-[16px]">Time of day</legend>
                  {/* the sun or moon swings along the sky arc */}
                  <div aria-hidden className="relative mx-auto h-[86px] w-[200px] overflow-hidden">
                    <div className="absolute inset-x-0 top-[10px] mx-auto size-[180px] rounded-full border-[3px] border-dashed border-[#8b8b8b]" />
                    <div className="absolute bottom-[-80px] left-1/2 h-[170px] w-0 transition-transform duration-700 ease-[var(--ease-out-quart)]" style={{ transform: `rotate(${ARC[time]}deg)` }}>
                      <span
                        className="absolute top-0 left-1/2 size-7 -translate-x-1/2 shadow-[0_0_0_2px_#000]"
                        style={time === "night" ? { background: "#dfe6ff", boxShadow: "inset -5px -3px 0 #b8c3e8, 0 0 0 2px #000" } : { background: time === "sunset" ? "#ffb45a" : "#fff6c4", boxShadow: "0 0 0 2px #000, 0 0 14px 4px rgb(255 220 140 / .6)" }}
                      />
                    </div>
                    <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#555]" />
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(["sunset", "day", "night"] as TimeOfDay[]).map((t) => {
                      const on = time === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          aria-pressed={on}
                          onClick={() => (setTime(t), fx("toggle", "select"))}
                          className={`h-11 font-display text-[14px] transition-colors ${
                            on ? "bg-[#2a2a30] text-white shadow-[0_0_0_3px_#000,inset_0_0_0_2px_#ffc86a]" : "bg-[#8b8b8b] shadow-[inset_2px_2px_0_#b5b5b5,inset_-2px_-2px_0_#555] hover:bg-[#9c9c9c]"
                          }`}
                        >
                          {TIME_LABEL[t]}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              </div>
            </div>
          )}

          {tab === "controls" && (
            <div id="opt-panel-controls" role="tabpanel" aria-labelledby="opt-tab-controls" className="grid gap-6 sm:grid-cols-2">
              {[
                { title: "Travel", rows: [[["1", "–", "9"], "Jump to sections 1 to 9"], [["0"], "Jump to the tenth section"]] },
                { title: "World", rows: [[["B"], "Next biome"], [["W"], "Next weather"], [["T"], "Next time of day"]] },
                { title: "Sound", rows: [[["M"], "Mute or unmute"]] },
                { title: "Menu", rows: [[["Esc"], "Open or close these options"]] },
              ].map((g) => (
                <section key={g.title}>
                  <h3 className="mb-2.5 font-display text-[16px]">{g.title}</h3>
                  <dl className="space-y-2.5">
                    {g.rows.map(([keys, what]) => (
                      <div key={what as string} className="flex items-center gap-3">
                        <dt className="flex shrink-0 items-center gap-1">
                          {(keys as string[]).map((k) => (k === "–" ? <span key={k} className="font-display">–</span> : <Key key={k}>{k}</Key>))}
                        </dt>
                        <dd className="text-[15px] text-[#1e1e1e]">{what as string}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
              <section className="bg-[#8b8b8b] p-4 shadow-[inset_2px_2px_0_#b5b5b5,inset_-2px_-2px_0_#555] sm:col-span-2">
                <h3 className="font-display text-[16px]">On a touch screen</h3>
                <p className="mt-1 text-[14px] text-[#1e1e1e]">
                  Tap the sun or moon to change the time, tap blocks on the island to mine them, and tap any animal to say hello. The hotbar at the bottom takes you anywhere.
                </p>
              </section>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
