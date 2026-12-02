"use client";

// The living-world state: biome, weather, time of day and player settings.
// Everything on the page (3D island, mobs, weather layer, sky, sound) reads from here.

import { useSyncExternalStore } from "react";

export type Biome = "plains" | "desert" | "snowy" | "cherry";
export type Weather = "clear" | "rain" | "storm" | "snow" | "blizzard" | "dust" | "petals";
export type TimeOfDay = "day" | "sunset" | "night";

export const BIOMES: { id: Biome; label: string; block: string; blurb: string }[] = [
  { id: "plains", label: "Plains", block: "grass_side", blurb: "Rolling grass, oak trees, farm animals" },
  { id: "desert", label: "Desert", block: "sand", blurb: "Dunes, cacti and rabbits" },
  { id: "snowy", label: "Snowy taiga", block: "snow_side", blurb: "Spruce, ice and foxes" },
  { id: "cherry", label: "Cherry grove", block: "cherry_leaves", blurb: "Pink canopies and bees" },
];

export const WEATHER_FOR: Record<Biome, Weather[]> = {
  plains: ["clear", "rain", "storm"],
  desert: ["clear", "dust"],
  snowy: ["clear", "snow", "blizzard"],
  cherry: ["clear", "petals", "rain"],
};

export const WEATHER_LABEL: Record<Weather, string> = {
  clear: "Clear",
  rain: "Rain",
  storm: "Thunderstorm",
  snow: "Snowfall",
  blizzard: "Blizzard",
  dust: "Sandstorm",
  petals: "Petal breeze",
};

export const TIME_LABEL: Record<TimeOfDay, string> = { day: "Day", sunset: "Sunset", night: "Night" };

export type Settings = {
  sound: boolean;
  music: boolean;
  volume: number; // 0..1
  haptics: boolean;
  weatherFx: boolean;
};

type State = {
  biome: Biome;
  weather: Weather;
  time: TimeOfDay;
  entered: boolean;
  /** the 3D world has loaded its textures */
  ready: boolean;
  settings: Settings;
  /** bumps whenever lightning strikes, so listeners can flash */
  lightning: number;
};

function initialTime(): TimeOfDay {
  if (typeof window === "undefined") return "day";
  const h = new Date().getHours();
  if (h >= 6 && h < 17) return "day";
  if (h >= 17 && h < 20) return "sunset";
  return "night";
}

const DEFAULT_SETTINGS: Settings = { sound: false, music: false, volume: 0.85, haptics: true, weatherFx: true };

let state: State = {
  biome: "plains",
  weather: "clear",
  time: "day",
  entered: false,
  ready: false,
  settings: DEFAULT_SETTINGS,
  lightning: 0,
};
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  emit();
};

const SERVER_STATE = state;
export function useWorld() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
    () => SERVER_STATE,
  );
}
export const getWorld = () => state;
export function subscribeWorld(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/* ---------- persistence ---------- */
let hydrated = false;
export function hydrateWorld() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  let settings = DEFAULT_SETTINGS;
  let biome: Biome = "plains";
  try {
    const s = JSON.parse(localStorage.getItem("world-settings") ?? "null");
    if (s) settings = { ...DEFAULT_SETTINGS, ...s, sound: false, music: false }; // audio always needs a fresh gesture
    const b = localStorage.getItem("world-biome") as Biome | null;
    if (b && BIOMES.some((x) => x.id === b)) biome = b;
  } catch {}
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) settings = { ...settings, weatherFx: false };
  set({ settings, biome, time: initialTime() });
}
function persist() {
  try {
    localStorage.setItem("world-settings", JSON.stringify(state.settings));
    localStorage.setItem("world-biome", state.biome);
  } catch {}
}

/* ---------- actions ---------- */
export function setSettings(patch: Partial<Settings>) {
  set({ settings: { ...state.settings, ...patch } });
  persist();
}
export function enterWorld(withSound: boolean) {
  set({ entered: true, settings: { ...state.settings, sound: withSound, music: withSound } });
  persist();
}
export function setBiome(biome: Biome) {
  if (biome === state.biome) return;
  // pick a weather that suits the new biome
  const options = WEATHER_FOR[biome];
  const weather = options.includes(state.weather) ? state.weather : options[0];
  set({ biome, weather });
  persist();
}
export function nextBiome() {
  const i = BIOMES.findIndex((b) => b.id === state.biome);
  setBiome(BIOMES[(i + 1) % BIOMES.length].id);
}
export function setWeather(weather: Weather) {
  if (!WEATHER_FOR[state.biome].includes(weather)) return;
  set({ weather });
}
export function nextWeather() {
  const opts = WEATHER_FOR[state.biome];
  set({ weather: opts[(opts.indexOf(state.weather) + 1) % opts.length] });
}
export function setTime(time: TimeOfDay) {
  set({ time });
}
export function nextTime() {
  const order: TimeOfDay[] = ["day", "sunset", "night"];
  set({ time: order[(order.indexOf(state.time) + 1) % order.length] });
}
export function markReady() {
  if (!state.ready) set({ ready: true });
}
export function strikeLightning() {
  set({ lightning: state.lightning + 1 });
}

/* ---------- the weather cycles on its own every so often ---------- */
let cycle: ReturnType<typeof setTimeout> | undefined;
export function startWeatherCycle() {
  if (cycle || typeof window === "undefined") return;
  const tick = () => {
    cycle = setTimeout(() => {
      if (document.visibilityState === "visible" && state.entered) {
        const opts = WEATHER_FOR[state.biome];
        // clear skies are a little more likely
        const pool = [...opts, "clear" as Weather];
        let w = pool[Math.floor(Math.random() * pool.length)];
        if (w === state.weather) w = opts[(opts.indexOf(w) + 1) % opts.length];
        set({ weather: w });
      }
      tick();
    }, 55000 + Math.random() * 35000);
  };
  tick();
}
