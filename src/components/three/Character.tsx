"use client";
"use no memo";

import { useFrame } from "@react-three/fiber";
import { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { haptic } from "@/lib/haptics";
import { panAt, play } from "@/lib/sound";
import type { TexName } from "./textures";

export type CharacterApi = { wave: () => void; jump: () => void };

const SKIN = "#d9a066";
const HOODIE = "#5238c2";
const HOODIE_DARK = "#3f2a9c";
const PHONES = "#22252b";
const PHONES_ACCENT = "#5ee8e0";

/**
 * The site's own blocky mascot: a developer in a violet hoodie with headphones.
 * Built from boxes, origin at the feet, ~2 units tall.
 */
export const Character = forwardRef<
  CharacterApi,
  {
    tex: Record<TexName, THREE.Texture>;
    lookAtPointer?: boolean;
    greet?: boolean;
    reduced?: boolean;
    onPoke?: () => void;
    /** external locomotion: walk 0..1 swings the limbs, swing 0..1 plays a mining swing */
    motion?: React.RefObject<{ walk: number; swing: number; phase: number }>;
    pickaxe?: boolean;
  }
>(function Character({ tex, lookAtPointer = true, greet = true, reduced = false, onPoke, motion, pickaxe = false }, ref) {
  const root = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const legL = useRef<THREE.Group>(null);
  const legR = useRef<THREE.Group>(null);
  const body = useRef<THREE.Mesh>(null);
  const waveUntil = useRef(greet ? 3.6 : 0);
  const waveFrom = useRef(greet ? 2.0 : 0);
  const jumpAt = useRef(-10);
  const t0 = useRef<number | null>(null);

  const m = useMemo(() => {
    const L = (o: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial(o);
    const sideL = tex.char_head_side.clone();
    sideL.repeat.x = -1;
    sideL.offset.x = 1;
    sideL.wrapS = THREE.RepeatWrapping;
    sideL.needsUpdate = true;
    const hair = L({ map: tex.char_hair });
    const hood = L({ color: HOODIE });
    const pants = L({ map: tex.char_pants });
    return {
      head: [L({ map: tex.char_head_side }), L({ map: sideL }), hair, L({ color: SKIN }), L({ map: tex.char_face }), hair],
      body: [hood, hood, L({ color: HOODIE_DARK }), hood, L({ map: tex.char_hoodie }), hood],
      sleeve: hood,
      skin: L({ color: SKIN }),
      pants: [pants, pants, L({ color: "#253048" }), L({ color: "#e8e8e8" }), pants, pants],
      phones: L({ color: PHONES }),
      accent: new THREE.MeshBasicMaterial({ color: PHONES_ACCENT, toneMapped: false }),
      handle: L({ color: "#7a5530" }),
      blade: L({ color: "#5ee8e0", emissive: "#1a6b68", emissiveIntensity: 0.4 }),
    };
  }, [tex]);

  useImperativeHandle(ref, () => ({
    wave() {
      const now = performance.now() / 1000;
      waveFrom.current = now;
      waveUntil.current = now + 1.6;
    },
    jump() {
      jumpAt.current = performance.now() / 1000;
    },
  }));

  useFrame((state) => {
    const now = performance.now() / 1000;
    if (t0.current === null) {
      t0.current = now;
      if (greet) {
        waveFrom.current = now + 2.2;
        waveUntil.current = now + 4.0;
      }
    }
    const t = performance.now() / 1000;
    const k = reduced ? 0 : 1;

    // head follows the cursor
    if (head.current) {
      const tx = lookAtPointer ? state.pointer.x * 0.7 : Math.sin(t * 0.4) * 0.3 * k;
      const ty = lookAtPointer ? -state.pointer.y * 0.35 : 0;
      head.current.rotation.y += (tx - head.current.rotation.y) * 0.1;
      head.current.rotation.x += (ty - head.current.rotation.x) * 0.1;
    }
    // idle breathing + arm sway
    const sway = Math.sin(t * 1.6) * 0.06 * k;
    if (body.current) body.current.scale.y = 1 + Math.sin(t * 1.6) * 0.012 * k;
    if (armL.current) {
      armL.current.rotation.z = 0.06 + sway;
      armL.current.rotation.x = Math.sin(t * 1.1) * 0.05 * k;
    }
    const mo = motion?.current;
    if (mo) {
      const sw = Math.sin(mo.phase) * 0.7 * mo.walk;
      if (legL.current) legL.current.rotation.x = sw;
      if (legR.current) legR.current.rotation.x = -sw;
      if (armL.current) armL.current.rotation.x = -sw * 0.8;
      if (armR.current) {
        armR.current.rotation.z += (-0.06 - armR.current.rotation.z) * 0.2;
        armR.current.rotation.x = mo.swing > 0 ? -1.3 + Math.sin(t * 14) * 0.85 : sw * 0.8;
      }
      return;
    }
    if (armR.current) {
      const waving = now > waveFrom.current && now < waveUntil.current;
      const targetZ = waving ? -2.7 + Math.sin(now * 14) * 0.35 : -0.06 - sway;
      armR.current.rotation.z += (targetZ - armR.current.rotation.z) * (waving ? 0.25 : 0.12);
      armR.current.rotation.x = waving ? 0 : -Math.sin(t * 1.1) * 0.05 * k;
    }
    // jump
    if (root.current) {
      const since = now - jumpAt.current;
      const jy = since < 0.5 ? Math.sin((since / 0.5) * Math.PI) * 0.9 : 0;
      root.current.position.y = jy;
      if (legL.current && legR.current) {
        const tuck = since < 0.5 ? Math.sin((since / 0.5) * Math.PI) * 0.5 : 0;
        legL.current.rotation.x = tuck;
        legR.current.rotation.x = -tuck;
      }
    }
  });

  return (
    <group
      ref={root}
      onClick={(e) => {
        e.stopPropagation();
        jumpAt.current = performance.now() / 1000;
        waveFrom.current = jumpAt.current + 0.2;
        waveUntil.current = jumpAt.current + 1.8;
        play("player", { x: panAt(e.nativeEvent.clientX) });
        haptic("select");
        onPoke?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      {/* legs (pivot at hip) */}
      <group ref={legL} position={[0.125, 0.75, 0]}>
        <mesh position={[0, -0.375, 0]} material={m.pants} castShadow>
          <boxGeometry args={[0.25, 0.75, 0.25]} />
        </mesh>
      </group>
      <group ref={legR} position={[-0.125, 0.75, 0]}>
        <mesh position={[0, -0.375, 0]} material={m.pants} castShadow>
          <boxGeometry args={[0.25, 0.75, 0.25]} />
        </mesh>
      </group>
      {/* torso */}
      <mesh ref={body} position={[0, 1.125, 0]} material={m.body} castShadow>
        <boxGeometry args={[0.5, 0.75, 0.25]} />
      </mesh>
      {/* hood rim at the back */}
      <mesh position={[0, 1.44, -0.16]} material={m.sleeve} castShadow>
        <boxGeometry args={[0.42, 0.14, 0.1]} />
      </mesh>
      {/* arms (pivot at shoulder) */}
      {[
        { r: armL, x: 0.375 },
        { r: armR, x: -0.375 },
      ].map(({ r, x }) => (
        <group key={x} ref={r} position={[x, 1.5, 0]}>
          <mesh position={[0, -0.28, 0]} material={m.sleeve} castShadow>
            <boxGeometry args={[0.25, 0.56, 0.25]} />
          </mesh>
          <mesh position={[0, -0.655, 0]} material={m.skin} castShadow>
            <boxGeometry args={[0.24, 0.19, 0.24]} />
          </mesh>
          {pickaxe && x < 0 && (
            <group position={[0, -0.68, 0.06]} rotation={[-0.4, 0, 0]}>
              <mesh position={[0, 0, 0.3]} material={m.handle} castShadow>
                <boxGeometry args={[0.06, 0.06, 0.72]} />
              </mesh>
              <mesh position={[0, 0, 0.66]} material={m.blade} castShadow>
                <boxGeometry args={[0.08, 0.56, 0.1]} />
              </mesh>
            </group>
          )}
        </group>
      ))}
      {/* head (pivot at neck) + headphones */}
      <group ref={head} position={[0, 1.5, 0]}>
        <mesh position={[0, 0.25, 0]} material={m.head} castShadow>
          <boxGeometry args={[0.5, 0.5, 0.5]} />
        </mesh>
        <mesh position={[0, 0.53, 0]} material={m.phones}>
          <boxGeometry args={[0.6, 0.07, 0.1]} />
        </mesh>
        {[0.28, -0.28].map((x) => (
          <group key={x}>
            <mesh position={[x, 0.39, 0]} material={m.phones}>
              <boxGeometry args={[0.07, 0.24, 0.1]} />
            </mesh>
            <mesh position={[x, 0.22, 0]} material={m.phones}>
              <boxGeometry args={[0.1, 0.2, 0.2]} />
            </mesh>
            <mesh position={[x + Math.sign(x) * 0.052, 0.22, 0]} material={m.accent}>
              <boxGeometry args={[0.01, 0.1, 0.1]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
});
