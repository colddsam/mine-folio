"use client";

import { haptic, type HapticKind } from "./haptics";
import { play, type SoundKind } from "./sound";

/** Sound + haptic in one call, so every interaction feels the same everywhere. */
export function fx(sound?: SoundKind, touch?: HapticKind) {
  if (sound) play(sound);
  if (touch) haptic(touch);
}
