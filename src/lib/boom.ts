"use client";

/** An explosion on the hero island, in the island's own coordinates. */
export type Boom = { x: number; y: number; z: number; r: number };

const listeners = new Set<(b: Boom) => void>();

export function onBoom(fn: (b: Boom) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function boom(b: Boom) {
  listeners.forEach((fn) => fn(b));
}
