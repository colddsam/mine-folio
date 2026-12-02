"use client";

// Haptic feedback as a progressive enhancement:
//  • Android / Chrome: the Vibration API with short, distinct patterns.
//  • iOS Safari 18+: toggling a hidden <input type="checkbox" switch> fires the Taptic Engine
//    (only inside a user gesture, so it never buzzes on its own).
//  • Everything else: silently does nothing.

import { getWorld } from "./world";

export type HapticKind = "tick" | "tap" | "select" | "impact" | "success" | "heavy" | "warning";

// short and crisp: a long buzz feels like a phone call, not a touch
const PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 4, // a rail joint, a notch
  tap: 8, // buttons, levers, pages
  select: 12, // petting an animal, picking an option
  impact: 20, // breaking a block
  success: [12, 50, 18], // something unlocked or sent
  heavy: [35, 30, 50],
  warning: [22, 45, 22], // a form needs fixing
};
// how many Taptic "ticks" to fire on iOS for each kind
const IOS_TICKS: Record<HapticKind, number> = { tick: 1, tap: 1, select: 1, impact: 1, success: 2, heavy: 3, warning: 2 };

let iosLabel: HTMLLabelElement | null = null;
function iosSwitch() {
  if (iosLabel) return iosLabel;
  const label = document.createElement("label");
  label.setAttribute("aria-hidden", "true");
  label.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
  const input = document.createElement("input");
  input.type = "checkbox";
  input.setAttribute("switch", "");
  input.tabIndex = -1;
  label.appendChild(input);
  document.body.appendChild(label);
  iosLabel = label;
  return label;
}

const isIOS = () =>
  typeof navigator !== "undefined" && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

export function canVibrate() {
  return typeof navigator !== "undefined" && ("vibrate" in navigator || isIOS());
}

let last = 0;
export function haptic(kind: HapticKind = "tap") {
  if (typeof window === "undefined" || !getWorld().settings.haptics) return;
  // events that land together (a click that also unlocks something) feel like one, not a buzz
  const now = performance.now();
  if (now - last < 40 && kind !== "success" && kind !== "warning") return;
  last = now;
  try {
    if ("vibrate" in navigator && typeof navigator.vibrate === "function") {
      navigator.vibrate(PATTERNS[kind]);
      return;
    }
    if (isIOS()) {
      const label = iosSwitch();
      const n = IOS_TICKS[kind];
      label.click();
      for (let i = 1; i < n; i++) setTimeout(() => label.click(), i * 70);
    }
  } catch {}
}
