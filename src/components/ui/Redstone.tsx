"use client";

import { createContext, useContext } from "react";

/** Whether the room a component sits in has been powered (lit) yet. */
export const PowerCtx = createContext(false);
export const useRoomPower = () => useContext(PowerCtx);

/** A stone lever. The handle snaps between off (leaning left) and on (leaning right). */
export function Lever({ on, onToggle, label, size = 36 }: { on: boolean; onToggle: () => void; label: string; size?: number }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onToggle}
      className="lever group grid shrink-0 place-items-center"
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 16 16" className="size-full" shapeRendering="crispEdges" aria-hidden>
        {/* the handle pivots at the centre of the base */}
        <g className="lever-handle" data-on={on} style={{ transformOrigin: "8px 11px" }}>
          <rect x="7" y="3" width="2" height="8" fill="#7a5530" />
          <rect x="7" y="3" width="1" height="8" fill="#9a6e40" />
          <rect x="7" y="2" width="2" height="2" fill={on ? "#ff4a3a" : "#6a2a22"} />
        </g>
        <rect x="3" y="10" width="10" height="5" fill="#1a1a1a" />
        <rect x="4" y="10" width="8" height="4" fill="#8a8a8a" />
        <rect x="4" y="10" width="8" height="1" fill="#a8a8a8" />
        <rect x="5" y="12" width="2" height="1" fill="#6e6e6e" />
        <rect x="9" y="11" width="2" height="1" fill="#6e6e6e" />
      </svg>
    </button>
  );
}

/** Redstone dust: dark when idle; when powered the signal runs along it left to right. */
export function Wire({ on, length = 48, vertical = false, delay = 0 }: { on: boolean; length?: number; vertical?: boolean; delay?: number }) {
  return (
    <span
      aria-hidden
      className="redstone-wire relative block shrink-0"
      style={vertical ? { width: 4, height: length } : { width: length, height: 4 }}
    >
      <span
        className="redstone-signal absolute inset-0"
        data-on={on}
        style={{ transformOrigin: vertical ? "top" : "left", transitionDelay: on ? `${delay}ms` : "0ms", ["--axis" as string]: vertical ? "scaleY" : "scaleX" }}
      />
    </span>
  );
}
