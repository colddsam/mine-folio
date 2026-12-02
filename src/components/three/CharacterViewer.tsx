"use client";
"use no memo";

import { PerspectiveCamera, View } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useRef, useState } from "react";
import * as THREE from "three";
import { fx } from "@/lib/feedback";
import { Character, type CharacterApi } from "./Character";
import { useBlockTextures } from "./textures";

type Spin = { angle: number; vel: number; dragging: boolean; lastX: number };

function Stage({ spin, reduced, poke }: { spin: React.RefObject<Spin>; reduced: boolean; poke: React.RefObject<CharacterApi | null> }) {
  const tex = useBlockTextures();
  const group = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const s = spin.current;
    if (!s.dragging) {
      // drift slowly, and let a flick coast to a stop
      s.vel += ((reduced ? 0 : 0.35) - s.vel) * Math.min(1, dt * 1.5);
      s.angle += s.vel * dt;
    }
    if (group.current) group.current.rotation.y = s.angle;
  });
  return (
    <>
      <PerspectiveCamera makeDefault position={[0, 0.6, 4.6]} fov={35} />
      <hemisphereLight args={["#ffffff", "#444", 1.6]} />
      <directionalLight position={[3, 5, 4]} intensity={1.8} />
      <group ref={group} position={[0, -1.05, 0]}>
        <Character ref={poke} tex={tex} greet={false} lookAtPointer={false} reduced={reduced} />
        {/* grass block pedestal */}
        <mesh position={[0, -0.5, 0]}>
          <boxGeometry args={[1, 1, 1]} />
          {[tex.grass_side, tex.grass_side, tex.grass_top, tex.dirt, tex.grass_side, tex.grass_side].map((m, i) => (
            <meshLambertMaterial key={i} attach={`material-${i}`} map={m} />
          ))}
        </mesh>
      </group>
    </>
  );
}

/**
 * Rotatable "player preview", like the character pane of an inventory screen.
 * Rendered through the page's shared WebGL canvas (a drei View), so it never creates
 * a context of its own — extra contexts are what used to knock the hero island out.
 */
export default function CharacterViewer() {
  const spin = useRef<Spin>({ angle: 0, vel: 0.35, dragging: false, lastX: 0 });
  const poke = useRef<CharacterApi>(null);
  const [reduced] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const downAt = useRef({ x: 0, t: 0 });

  return (
    <div
      data-lenis-prevent-horizontal
      className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
      onPointerDown={(e) => {
        spin.current.dragging = true;
        spin.current.lastX = e.clientX;
        downAt.current = { x: e.clientX, t: performance.now() };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const s = spin.current;
        if (!s.dragging) return;
        const dx = e.clientX - s.lastX;
        s.lastX = e.clientX;
        s.angle += dx * 0.012;
        s.vel = dx * 0.6;
      }}
      onPointerUp={(e) => {
        spin.current.dragging = false;
        // a tap (not a drag) makes the character jump and wave
        if (Math.abs(e.clientX - downAt.current.x) < 6 && performance.now() - downAt.current.t < 350) {
          poke.current?.jump();
          poke.current?.wave();
          fx("player", "select");
        }
      }}
      onPointerCancel={() => (spin.current.dragging = false)}
    >
      <View className="absolute inset-0">
        <Suspense fallback={null}>
          <Stage spin={spin} reduced={reduced} poke={poke} />
        </Suspense>
      </View>
    </div>
  );
}
