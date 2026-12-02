"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type MobStripType from "./MobStrip";

const MobStrip = dynamic(() => import("./MobStrip"), { ssr: false });

/**
 * Reserves space for a 3D mob strip and lazy-loads it, so three.js never blocks the first paint.
 * The strip itself is drawn by the page-wide <SceneLayer> canvas.
 */
export function Habitat({
  className = "h-32 sm:h-40",
  lift,
  ...props
}: Omit<ComponentProps<typeof MobStripType>, "className" | "lift"> & { className?: string; lift?: number }) {
  // extra sky above the strip, so a poked animal's jump and its hearts are never cut off at the
  // top; bigger animals get more. It sits in the page flow, so it never covers the text above.
  const room = lift ?? Math.round(56 + Math.max(0, (props.mobScale ?? 1) - 1) * 90);
  return (
    <div className="relative" style={{ paddingTop: room }} role="img" aria-label={props.label}>
      {/* only reserves the height; taps must reach the strip, which the 3D library needs as the target */}
      <div className={`pointer-events-none relative ${className}`} />
      <MobStrip {...props} lift={room} className="absolute inset-0" />
    </div>
  );
}
