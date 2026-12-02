"use client";

// Small shared game state: blocks mined in the hero world + advancement toasts.
import { useSyncExternalStore } from "react";
import { BIOMES, getWorld, nextBiome, nextWeather, WEATHER_LABEL } from "./world";

export type Toast = { id: number; title: string; body: string; icon: string; kind?: "task" | "goal" | "challenge" };

type State = { mined: number; toasts: Toast[]; unlocked: Set<string> };
const state: State = { mined: 0, toasts: [], unlocked: new Set() };
let snapshot = { mined: 0, toasts: [] as Toast[] };
const listeners = new Set<() => void>();
const emit = () => {
  snapshot = { mined: state.mined, toasts: [...state.toasts] };
  listeners.forEach((l) => l());
};

export function useGame() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snapshot,
    () => snapshot,
  );
}

let nextId = 1;
/** Show a toast (not deduplicated). */
export function toast(t: Omit<Toast, "id">) {
  const item = { ...t, id: nextId++ };
  state.toasts = [...state.toasts.slice(-2), item];
  emit();
  setTimeout(() => {
    state.toasts = state.toasts.filter((x) => x.id !== item.id);
    emit();
  }, 4200);
}

/** Show an advancement toast once per key. */
export function unlock(key: string, t: Omit<Toast, "id">) {
  if (state.unlocked.has(key)) return;
  state.unlocked.add(key);
  const toast = { ...t, id: nextId++ };
  state.toasts.push(toast);
  emit();
  setTimeout(() => {
    state.toasts = state.toasts.filter((x) => x.id !== toast.id);
    emit();
  }, 4200);
}

const MILESTONES: [number, string, string][] = [
  [1, "Getting started", "Break your first block"],
  [10, "Hard worker", "Mine 10 blocks from the island"],
  [25, "Landscaper", "Mine 25 blocks — the island grows back"],
];

export function addMined() {
  state.mined += 1;
  emit();
  // the world reacts to mining: the weather turns every 8 blocks, the biome shifts every 15
  if (state.mined % 15 === 0) {
    nextBiome();
    const b = BIOMES.find((x) => x.id === getWorld().biome)!;
    toast({ title: `Welcome to the ${b.label}`, body: "Mining reshaped the island", icon: b.block, kind: "goal" });
  } else if (state.mined % 8 === 0) {
    nextWeather();
    toast({ title: WEATHER_LABEL[getWorld().weather], body: "The sky reacts to your mining", icon: "glow", kind: "task" });
  }
  for (const [n, title, body] of MILESTONES) {
    if (state.mined === n) unlock(`mined-${n}`, { title, body, icon: n >= 25 ? "diamond_ore" : n >= 10 ? "iron_ore" : "grass_side", kind: n >= 25 ? "challenge" : "task" });
  }
}
