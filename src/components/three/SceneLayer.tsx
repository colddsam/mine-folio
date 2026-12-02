"use client";
"use no memo";

import { View } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useState } from "react";

/**
 * One fixed, transparent WebGL canvas for the whole page. Every <MobStrip> is a drei <View>:
 * a DOM placeholder that this canvas draws into with a scissor rect, so dozens of small 3D
 * scenes share a single GPU context. Views that are off-screen are skipped automatically.
 */
export default function SceneLayer() {
  const [coarse] = useState(() => matchMedia("(pointer: coarse)").matches);
  return (
    <Canvas
      eventSource={document.body}
      eventPrefix="client"
      dpr={[1, coarse ? 1.5 : 1.75]}
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      // the large-viewport height: a phone's address bar sliding in and out never resizes it
      style={{ position: "fixed", top: 0, left: 0, width: "100%", height: "100lvh", zIndex: 6, pointerEvents: "none" }}
      aria-hidden
    >
      <View.Port />
    </Canvas>
  );
}
