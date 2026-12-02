"use client";

import { useSyncExternalStore } from "react";

/**
 * The bedrock altar, shared between the riddle panel (DOM) and the wither (3D).
 * The panel earns skulls by right answers; the wither sets them on the altar and wakes at three.
 * The wither reports its phase back so the panel can say what to do next.
 */
export type AltarPhase = "build" | "charging" | "fight" | "dying" | "star" | "gone";
type State = { skulls: number; phase: AltarPhase; round: number; pokes: number };

let state: State = { skulls: 0, phase: "build", round: 0, pokes: 0 };
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const get = () => state;

export const useAltar = () => useSyncExternalStore(subscribe, get, get);
export const getAltar = get;
/** a right answer: one more skull on the altar */
export const earnSkull = () => state.skulls < 3 && set({ skulls: state.skulls + 1 });
export const setAltarPhase = (phase: AltarPhase) => {
  if (phase === state.phase) return;
  // the altar is rebuilt after a fight: empty again, with a new set of questions
  set(phase === "build" ? { phase, skulls: 0, round: state.round + 1 } : { phase });
};
/** someone tapped the altar itself: the panel points them at the question */
export const pokeAltar = () => set({ pokes: state.pokes + 1 });
