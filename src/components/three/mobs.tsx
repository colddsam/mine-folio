"use client";
"use no memo";

// Original voxel mobs: farm animals, forest critters, cave dwellers and NPCs.
// Every mob = a model (boxes + pixel textures) driven by a shared `Anim` state,
// moved around by a <Wanderer> brain. Poke one and it reacts.

import { useFrame } from "@react-three/fiber";
import { createContext, forwardRef, useContext, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { haptic } from "@/lib/haptics";
import { boom } from "@/lib/boom";
import { unlock } from "@/lib/game";
import { panAt, play, type SoundKind } from "@/lib/sound";
import { useWorld } from "@/lib/world";
import type { TexName } from "./textures";

export type Tex = Record<TexName, THREE.Texture>;
export type MobKind =
  | "pig" | "sheep" | "cow" | "chicken" | "fox" | "wolf" | "cat" | "rabbit"
  | "bee" | "slime" | "magma" | "bat" | "parrot" | "scholar" | "creeper";

export type Anim = {
  walk: number; // 0..1 how much the legs swing
  phase: number; // walk cycle
  t: number;
  look: number; // head yaw
  squash: number; // slime squash 0..1
  flap: number; // wing speed multiplier
  wool: THREE.Color;
  fuse: number; // creeper: 0 calm .. 1 about to blow
  charged: boolean; // creeper: struck by lightning
};
const newAnim = (): Anim => ({ walk: 0, phase: 0, t: Math.random() * 10, look: 0, squash: 0, flap: 1, wool: new THREE.Color("#ffffff"), fuse: 0, charged: false });

// only pass the params that are set — three.js warns about explicit `undefined` values
export const L = (map?: THREE.Texture, color?: string, extra: THREE.MeshLambertMaterialParameters = {}) =>
  new THREE.MeshLambertMaterial({ ...(map ? { map } : {}), ...(color ? { color } : {}), ...extra });
/** BoxGeometry face order is +x, -x, +y, -y, +z, -z — mobs face +z. */
export const faced = (front: THREE.Material, side: THREE.Material, top = side, bottom = side, back = side) => [side, side, top, bottom, front, back];

export function Box({ s, p = [0, 0, 0], m, r }: { s: [number, number, number]; p?: [number, number, number]; m: THREE.Material | THREE.Material[]; r?: [number, number, number] }) {
  return (
    <mesh position={p} rotation={r} material={m} castShadow>
      <boxGeometry args={s} />
    </mesh>
  );
}

/* ───────── four-legged animals ───────── */
type QuadSpec = {
  body: [number, number, number];
  head: [number, number, number];
  legW: number;
  legH: number;
  headUp: number;
  headFwd: number;
  mats: { body: THREE.Material | THREE.Material[]; head: THREE.Material[]; leg: THREE.Material | THREE.Material[] };
  headExtras?: ReactNode;
  bodyExtras?: ReactNode;
  tail?: { s: [number, number, number]; m: THREE.Material; up: number; tilt: number };
};

function Quadruped({ spec, anim }: { spec: QuadSpec; anim: React.RefObject<Anim> }) {
  const legs = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const [bw, bh, bd] = spec.body;
  const { legW, legH } = spec;
  const lx = bw / 2 - legW / 2;
  const lz = bd / 2 - legW / 2;
  useFrame(() => {
    const a = anim.current;
    const sw = Math.sin(a.phase) * 0.75 * a.walk;
    const ls = legs.current;
    if (ls[0]) ls[0].rotation.x = sw;
    if (ls[1]) ls[1].rotation.x = -sw;
    if (ls[2]) ls[2].rotation.x = -sw;
    if (ls[3]) ls[3].rotation.x = sw;
    if (head.current) {
      head.current.rotation.y += (a.look - head.current.rotation.y) * 0.08;
      head.current.rotation.x = Math.sin(a.t * 1.3) * 0.05 + (a.walk > 0.1 ? Math.sin(a.phase * 2) * 0.04 : 0);
    }
    if (tail.current) tail.current.rotation.y = Math.sin(a.t * 4) * 0.35;
    if (body.current) body.current.position.y = Math.abs(Math.sin(a.phase)) * 0.03 * a.walk;
  });
  return (
    <group ref={body}>
      <Box s={spec.body} p={[0, legH + bh / 2, 0]} m={spec.mats.body} />
      {spec.bodyExtras && <group position={[0, legH + bh / 2, 0]}>{spec.bodyExtras}</group>}
      {[
        [lx, lz],
        [-lx, lz],
        [lx, -lz],
        [-lx, -lz],
      ].map(([x, z], i) => (
        <group key={i} ref={(el) => void (legs.current[i] = el)} position={[x, legH, z]}>
          <Box s={[legW, legH, legW]} p={[0, -legH / 2, 0]} m={spec.mats.leg} />
        </group>
      ))}
      <group ref={head} position={[0, legH + bh * 0.55 + spec.headUp, bd / 2 + spec.headFwd]}>
        <Box s={spec.head} p={[0, 0, spec.head[2] / 2]} m={spec.mats.head} />
        {spec.headExtras}
      </group>
      {spec.tail && (
        <group ref={tail} position={[0, legH + bh / 2 + spec.tail.up, -bd / 2]} rotation={[spec.tail.tilt, 0, 0]}>
          <Box s={spec.tail.s} p={[0, 0, -spec.tail.s[2] / 2]} m={spec.tail.m} />
        </group>
      )}
    </group>
  );
}

function useQuad(kind: "pig" | "sheep" | "cow" | "fox" | "wolf" | "cat" | "rabbit", tex: Tex, anim: React.RefObject<Anim>): QuadSpec {
  return useMemo(() => {
    switch (kind) {
      case "pig": {
        const skin = L(tex.mob_pig);
        const snout = L(undefined, "#e7848c");
        return {
          body: [0.62, 0.5, 0.9], head: [0.5, 0.5, 0.48], legW: 0.22, legH: 0.34, headUp: 0.04, headFwd: -0.04,
          mats: { body: skin, head: faced(L(tex.mob_pig_face), skin), leg: skin },
          headExtras: (
            <>
              <Box s={[0.26, 0.18, 0.07]} p={[0, -0.07, 0.51]} m={snout} />
              <Box s={[0.04, 0.05, 0.01]} p={[-0.06, -0.07, 0.548]} m={L(undefined, "#9c4a55")} />
              <Box s={[0.04, 0.05, 0.01]} p={[0.06, -0.07, 0.548]} m={L(undefined, "#9c4a55")} />
            </>
          ),
          tail: { s: [0.06, 0.06, 0.12], m: snout, up: 0.12, tilt: -0.6 },
        };
      }
      case "sheep": {
        const wool = L(tex.mob_wool);
        anim.current.wool = wool.color;
        const face = L(tex.mob_sheep_face);
        const skin = L(undefined, "#cdb9a0");
        return {
          body: [0.66, 0.62, 0.95], head: [0.38, 0.38, 0.42], legW: 0.2, legH: 0.38, headUp: 0.12, headFwd: -0.02,
          mats: { body: wool, head: faced(face, skin, wool), leg: [skin, skin, skin, skin, skin, skin] },
          headExtras: <Box s={[0.44, 0.14, 0.3]} p={[0, 0.2, 0.15]} m={wool} />,
        };
      }
      case "cow": {
        const hide = L(tex.mob_cow);
        const horn = L(undefined, "#e9e2cf");
        return {
          body: [0.75, 0.62, 1.1], head: [0.5, 0.46, 0.38], legW: 0.24, legH: 0.42, headUp: 0.12, headFwd: -0.02,
          mats: { body: hide, head: faced(L(tex.mob_cow_face), hide), leg: hide },
          headExtras: (
            <>
              <Box s={[0.08, 0.12, 0.08]} p={[0.28, 0.24, 0.12]} m={horn} />
              <Box s={[0.08, 0.12, 0.08]} p={[-0.28, 0.24, 0.12]} m={horn} />
              <Box s={[0.1, 0.06, 0.12]} p={[0.3, 0.12, 0.1]} m={hide} />
              <Box s={[0.1, 0.06, 0.12]} p={[-0.3, 0.12, 0.1]} m={hide} />
            </>
          ),
          bodyExtras: <Box s={[0.22, 0.1, 0.22]} p={[0, -0.34, -0.2]} m={L(undefined, "#e6a8a8")} />,
          tail: { s: [0.06, 0.06, 0.32], m: hide, up: 0.18, tilt: 1.1 },
        };
      }
      case "fox": {
        const furM = L(tex.mob_fox);
        const white = L(undefined, "#f4efe6");
        const black = L(undefined, "#2a2420");
        return {
          body: [0.38, 0.34, 0.7], head: [0.42, 0.34, 0.32], legW: 0.12, legH: 0.22, headUp: 0.08, headFwd: -0.02,
          mats: { body: furM, head: faced(L(tex.mob_fox_face), furM), leg: black },
          headExtras: (
            <>
              <Box s={[0.2, 0.12, 0.12]} p={[0, -0.08, 0.38]} m={white} />
              <Box s={[0.06, 0.04, 0.02]} p={[0, -0.05, 0.445]} m={black} />
              <Box s={[0.1, 0.12, 0.04]} p={[0.13, 0.22, 0.12]} m={furM} />
              <Box s={[0.1, 0.12, 0.04]} p={[-0.13, 0.22, 0.12]} m={furM} />
            </>
          ),
          tail: { s: [0.2, 0.2, 0.5], m: furM, up: 0.04, tilt: 0.35 },
        };
      }
      case "wolf": {
        const furM = L(tex.mob_wolf);
        const dark = L(undefined, "#3a3a3a");
        return {
          body: [0.42, 0.42, 0.8], head: [0.4, 0.38, 0.3], legW: 0.14, legH: 0.36, headUp: 0.1, headFwd: -0.02,
          mats: { body: furM, head: faced(L(tex.mob_wolf_face), furM), leg: furM },
          headExtras: (
            <>
              <Box s={[0.18, 0.14, 0.16]} p={[0, -0.08, 0.38]} m={furM} />
              <Box s={[0.07, 0.05, 0.02]} p={[0, -0.04, 0.465]} m={dark} />
              <Box s={[0.1, 0.12, 0.05]} p={[0.12, 0.24, 0.1]} m={furM} />
              <Box s={[0.1, 0.12, 0.05]} p={[-0.12, 0.24, 0.1]} m={furM} />
            </>
          ),
          bodyExtras: <Box s={[0.48, 0.3, 0.3]} p={[0, 0.08, 0.28]} m={furM} />,
          tail: { s: [0.1, 0.1, 0.42], m: furM, up: 0.06, tilt: 0.8 },
        };
      }
      case "cat": {
        const furM = L(tex.mob_cat);
        return {
          body: [0.3, 0.28, 0.72], head: [0.32, 0.28, 0.28], legW: 0.1, legH: 0.28, headUp: 0.1, headFwd: -0.02,
          mats: { body: furM, head: faced(L(tex.mob_cat_face), furM), leg: furM },
          headExtras: (
            <>
              <Box s={[0.08, 0.1, 0.04]} p={[0.1, 0.18, 0.08]} m={furM} />
              <Box s={[0.08, 0.1, 0.04]} p={[-0.1, 0.18, 0.08]} m={furM} />
              <Box s={[0.12, 0.08, 0.06]} p={[0, -0.07, 0.3]} m={L(undefined, "#f2e1c8")} />
            </>
          ),
          tail: { s: [0.07, 0.07, 0.55], m: furM, up: 0.08, tilt: 0.95 },
        };
      }
      case "rabbit": {
        const furM = L(tex.mob_rabbit);
        return {
          body: [0.3, 0.3, 0.42], head: [0.28, 0.28, 0.26], legW: 0.1, legH: 0.12, headUp: 0.1, headFwd: -0.04,
          mats: { body: furM, head: faced(L(tex.mob_rabbit_face), furM), leg: furM },
          headExtras: (
            <>
              <Box s={[0.07, 0.26, 0.04]} p={[0.07, 0.26, 0.08]} m={furM} />
              <Box s={[0.07, 0.26, 0.04]} p={[-0.07, 0.26, 0.08]} m={furM} />
            </>
          ),
          tail: { s: [0.12, 0.12, 0.08], m: L(undefined, "#f4f4f4"), up: 0.04, tilt: 0 },
        };
      }
    }
  }, [kind, tex, anim]);
}

/* ───────── birds, bugs, bats, slimes ───────── */
function Chicken({ tex, anim }: { tex: Tex; anim: React.RefObject<Anim> }) {
  const legs = useRef<(THREE.Group | null)[]>([]);
  const wings = useRef<(THREE.Group | null)[]>([]);
  const head = useRef<THREE.Group>(null);
  const m = useMemo(() => {
    const f = L(tex.mob_chicken);
    return { f, head: faced(L(tex.mob_chicken_face), f), leg: L(undefined, "#e8a83a") };
  }, [tex]);
  useFrame(() => {
    const a = anim.current;
    const sw = Math.sin(a.phase * 1.4) * 0.8 * a.walk;
    if (legs.current[0]) legs.current[0].rotation.x = sw;
    if (legs.current[1]) legs.current[1].rotation.x = -sw;
    const flap = a.flap > 1 ? Math.sin(a.t * 30) * 0.9 : Math.sin(a.t * 2) * 0.05;
    if (wings.current[0]) wings.current[0].rotation.z = flap;
    if (wings.current[1]) wings.current[1].rotation.z = -flap;
    if (head.current) head.current.position.z = 0.2 + (a.walk > 0.1 ? Math.sin(a.phase * 2.8) * 0.04 : 0);
  });
  return (
    <group>
      {[0.07, -0.07].map((x, i) => (
        <group key={x} ref={(el) => void (legs.current[i] = el)} position={[x, 0.26, 0]}>
          <Box s={[0.05, 0.26, 0.05]} p={[0, -0.13, 0]} m={m.leg} />
          <Box s={[0.12, 0.02, 0.12]} p={[0, -0.25, 0.03]} m={m.leg} />
        </group>
      ))}
      <Box s={[0.34, 0.3, 0.44]} p={[0, 0.41, 0]} m={m.f} />
      {[0.19, -0.19].map((x, i) => (
        <group key={x} ref={(el) => void (wings.current[i] = el)} position={[x, 0.54, 0]}>
          <Box s={[0.05, 0.22, 0.32]} p={[0, -0.1, 0]} m={m.f} />
        </group>
      ))}
      <group ref={head} position={[0, 0.66, 0.2]}>
        <Box s={[0.24, 0.32, 0.18]} m={m.head} />
      </group>
    </group>
  );
}

function Parrot({ tex, anim }: { tex: Tex; anim: React.RefObject<Anim> }) {
  const wings = useRef<(THREE.Group | null)[]>([]);
  const m = useMemo(() => {
    const red = L(tex.mob_parrot);
    return { red, head: faced(L(tex.mob_parrot_face), red), blue: L(undefined, "#2f6ed8"), yellow: L(undefined, "#f2c230"), beak: L(undefined, "#3a3a3a"), letter: L(undefined, "#f4efe1") };
  }, [tex]);
  useFrame(() => {
    const a = anim.current;
    const f = Math.sin(a.t * 22) * 0.8 * Math.min(1, a.flap);
    if (wings.current[0]) wings.current[0].rotation.z = f;
    if (wings.current[1]) wings.current[1].rotation.z = -f;
  });
  return (
    <group rotation={[0.25, 0, 0]}>
      <Box s={[0.22, 0.34, 0.22]} p={[0, 0.2, 0]} m={m.red} />
      <Box s={[0.22, 0.2, 0.22]} p={[0, 0.47, 0.04]} m={m.head} />
      <Box s={[0.08, 0.12, 0.08]} p={[0, 0.42, 0.18]} m={m.beak} />
      <Box s={[0.14, 0.04, 0.2]} p={[0, 0.07, -0.18]} m={m.blue} r={[-0.5, 0, 0]} />
      {[0.13, -0.13].map((x, i) => (
        <group key={x} ref={(el) => void (wings.current[i] = el)} position={[x, 0.3, 0]}>
          <Box s={[0.04, 0.24, 0.18]} p={[x > 0 ? 0.02 : -0.02, -0.12, 0]} m={i ? m.yellow : m.blue} />
        </group>
      ))}
      {/* a sealed letter in its claws */}
      <Box s={[0.26, 0.04, 0.18]} p={[0, -0.02, 0.05]} m={m.letter} />
      <Box s={[0.05, 0.05, 0.05]} p={[0, 0.01, 0.13]} m={L(undefined, "#c83a32")} />
    </group>
  );
}

function Bat({ tex, anim }: { tex: Tex; anim: React.RefObject<Anim> }) {
  const wings = useRef<(THREE.Group | null)[]>([]);
  const m = useMemo(() => {
    const fur =L(tex.mob_bat, "#c9a48a", { emissive: "#2a1a12", emissiveIntensity: 0.6 });
    return {
      b: fur,
      head: faced(L(tex.mob_bat_face, "#c9a48a", { emissive: "#3a1a12", emissiveIntensity: 0.6 }), fur),
      wing: L(undefined, "#7a5a48", { side: THREE.DoubleSide, emissive: "#2a1a12", emissiveIntensity: 0.5 }),
    };
  }, [tex]);
  useFrame(() => {
    const a = anim.current;
    const f = Math.sin(a.t * 24 * a.flap) * 0.9;
    if (wings.current[0]) wings.current[0].rotation.z = f;
    if (wings.current[1]) wings.current[1].rotation.z = -f;
  });
  return (
    <group>
      <Box s={[0.24, 0.28, 0.18]} p={[0, 0, 0]} m={m.b} />
      <Box s={[0.24, 0.2, 0.2]} p={[0, 0.24, 0.02]} m={m.head} />
      <Box s={[0.06, 0.08, 0.03]} p={[0.08, 0.38, 0]} m={m.b} />
      <Box s={[0.06, 0.08, 0.03]} p={[-0.08, 0.38, 0]} m={m.b} />
      {[1, -1].map((d, i) => (
        <group key={d} ref={(el) => void (wings.current[i] = el)} position={[d * 0.12, 0.08, 0]}>
          <Box s={[0.48, 0.26, 0.02]} p={[d * 0.24, -0.02, 0]} m={m.wing} />
        </group>
      ))}
    </group>
  );
}

function Bee({ tex, anim }: { tex: Tex; anim: React.RefObject<Anim> }) {
  const wings = useRef<(THREE.Group | null)[]>([]);
  const m = useMemo(() => {
    const b = L(tex.mob_bee);
    return { b, head: faced(L(tex.mob_bee_face), b), wing: L(undefined, "#ffffff", { transparent: true, opacity: 0.65 }), sting: L(undefined, "#2a2016") };
  }, [tex]);
  useFrame(() => {
    const a = anim.current;
    const f = Math.sin(a.t * 60) * 0.6;
    if (wings.current[0]) wings.current[0].rotation.z = f;
    if (wings.current[1]) wings.current[1].rotation.z = -f;
  });
  return (
    <group>
      <Box s={[0.36, 0.32, 0.5]} m={faced(m.head[4], m.b)} />
      <Box s={[0.04, 0.04, 0.1]} p={[0, 0, -0.3]} m={m.sting} />
      {[1, -1].map((d, i) => (
        <group key={d} ref={(el) => void (wings.current[i] = el)} position={[d * 0.08, 0.17, 0.02]}>
          <Box s={[0.28, 0.02, 0.2]} p={[d * 0.14, 0, 0]} m={m.wing} />
        </group>
      ))}
    </group>
  );
}

function Slime({ tex, anim, magma = false }: { tex: Tex; anim: React.RefObject<Anim>; magma?: boolean }) {
  const outer = useRef<THREE.Group>(null);
  const m = useMemo(
    () =>
      magma
        ? {
            // glowing cracks: the bright texture rows double as an emissive map
            shell: L(tex.mob_magma, "#ffffff", { emissive: "#ff7a2a", emissiveMap: tex.mob_magma, emissiveIntensity: 1.1 }),
            core: new THREE.MeshBasicMaterial({ color: "#ffb02e" }),
          }
        : { shell: L(tex.mob_slime, undefined, { transparent: true, opacity: 0.85 }), core: L(undefined, "#3e8f34") },
    [tex, magma],
  );
  useFrame(() => {
    const s = anim.current.squash;
    if (outer.current) outer.current.scale.set(1 + s * 0.25, 1 - s * 0.35, 1 + s * 0.25);
  });
  return (
    <group ref={outer}>
      <Box s={[0.32, 0.32, 0.32]} p={[0, 0.3, 0]} m={m.core} />
      <Box s={[0.6, 0.6, 0.6]} p={[0, 0.3, 0]} m={m.shell} />
    </group>
  );
}

/**
 * A creeper: a tall green body on four stubby legs. While its fuse burns it swells and flashes
 * white; once lightning has struck it, a crackling blue charge wraps around it.
 */
function Creeper({ tex, anim }: { tex: Tex; anim: React.RefObject<Anim> }) {
  const { lightning, weather } = useWorld();
  const root = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const shell = useRef<THREE.Group>(null);
  const m = useMemo(() => {
    const skin = L(tex.mob_creeper, undefined, { emissive: "#ffffff", emissiveIntensity: 0 });
    const face = L(tex.mob_creeper_face, undefined, { emissive: "#ffffff", emissiveIntensity: 0 });
    const charge = tex.mob_charge.clone();
    charge.wrapS = charge.wrapT = THREE.RepeatWrapping;
    charge.needsUpdate = true;
    const aura = new THREE.MeshBasicMaterial({ map: charge, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    return { skin, head: faced(face, skin), aura, charge };
  }, [tex]);
  // lightning in a storm charges it, like in the game
  const seen = useRef(lightning);
  useEffect(() => {
    if (lightning === seen.current) return;
    seen.current = lightning;
    if (weather === "storm" && !anim.current.charged) {
      anim.current.charged = true;
      unlock("charged", { title: "Supercharged", body: "Lightning struck a creeper", icon: "emerald_ore", kind: "challenge" });
    }
  }, [lightning, weather, anim]);
  useFrame((_, dt) => {
    const a = anim.current;
    legs.current.forEach((l, i) => l && (l.rotation.x = Math.sin(a.phase + (i % 2 ? Math.PI : 0)) * 0.6 * a.walk));
    // swelling and flashing while the fuse burns
    const f = a.fuse;
    const flash = f > 0 && Math.floor(f * 10) % 2 === 0 ? 0.9 : 0;
    m.skin.emissiveIntensity = flash;
    (m.head[4] as THREE.MeshLambertMaterial).emissiveIntensity = flash;
    root.current?.scale.setScalar(1 + f * 0.25);
    if (shell.current) shell.current.visible = a.charged;
    if (a.charged) m.charge.offset.x += dt * 0.6;
  });
  const legSpots: [number, number][] = [
    [-0.12, 0.12],
    [0.12, 0.12],
    [-0.12, -0.12],
    [0.12, -0.12],
  ];
  return (
    <group ref={root}>
      {legSpots.map(([x, z], i) => (
        <group key={i} ref={(g) => void (legs.current[i] = g)} position={[x, 0.24, z]}>
          <Box s={[0.22, 0.24, 0.22]} p={[0, -0.12, 0]} m={m.skin} />
        </group>
      ))}
      <Box s={[0.42, 0.62, 0.26]} p={[0, 0.55, 0]} m={m.skin} />
      <Box s={[0.46, 0.46, 0.46]} p={[0, 1.08, 0]} m={m.head} />
      <group ref={shell} visible={false}>
        <Box s={[0.52, 0.72, 0.36]} p={[0, 0.55, 0]} m={m.aura} />
        <Box s={[0.56, 0.56, 0.56]} p={[0, 1.08, 0]} m={m.aura} />
        <Box s={[0.6, 0.3, 0.6]} p={[0, 0.12, 0]} m={m.aura} />
      </group>
    </group>
  );
}

/** A librarian NPC with round glasses, a teal robe and a book under one arm. */
function Scholar({ tex, anim }: { tex: Tex; anim: React.RefObject<Anim> }) {
  const head = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const m = useMemo(() => {
    const robe = L(tex.mob_scholar_robe);
    const skin = L(undefined, "#c98d5e");
    const hair = L(undefined, "#e8e3d6");
    return {
      robe,
      skin,
      head: faced(L(tex.mob_scholar_face), skin, hair, skin, hair),
      book: L(tex.bookshelf),
      hat: L(undefined, "#1b5d5b"),
      dark: L(undefined, "#2c2c2c"),
    };
  }, [tex]);
  useFrame(() => {
    const a = anim.current;
    const sw = Math.sin(a.phase) * 0.5 * a.walk;
    if (legs.current[0]) legs.current[0].rotation.x = sw;
    if (legs.current[1]) legs.current[1].rotation.x = -sw;
    if (head.current) {
      head.current.rotation.y += (a.look - head.current.rotation.y) * 0.08;
      head.current.rotation.x = Math.sin(a.t * 0.9) * 0.06 + 0.06;
    }
  });
  return (
    <group>
      {[0.11, -0.11].map((x, i) => (
        <group key={x} ref={(el) => void (legs.current[i] = el)} position={[x, 0.7, 0]}>
          <Box s={[0.22, 0.7, 0.22]} p={[0, -0.35, 0]} m={m.robe} />
        </group>
      ))}
      <Box s={[0.5, 0.75, 0.3]} p={[0, 1.07, 0]} m={m.robe} />
      {/* folded arms holding a book */}
      <Box s={[0.56, 0.2, 0.22]} p={[0, 1.05, 0.2]} m={m.robe} />
      <Box s={[0.3, 0.24, 0.08]} p={[0, 1.08, 0.34]} m={m.book} />
      <group ref={head} position={[0, 1.45, 0]}>
        <Box s={[0.48, 0.48, 0.48]} p={[0, 0.24, 0]} m={m.head} />
        <Box s={[0.56, 0.06, 0.56]} p={[0, 0.5, 0]} m={m.hat} />
        <Box s={[0.36, 0.16, 0.36]} p={[0, 0.6, 0]} m={m.hat} />
      </group>
    </group>
  );
}

/* ───────── hearts that float up when a mob is happy ───────── */
type HeartsApi = { burst: (p: THREE.Vector3) => void };
const HeartsCtx = createContext<React.RefObject<HeartsApi | null> | null>(null);

export const Hearts = forwardRef<HeartsApi, { tex: Tex; scale?: number; rise?: number }>(function Hearts({ tex, scale = 0.35, rise = 1 }, ref) {
  const N = 14;
  const sprites = useRef<(THREE.Sprite | null)[]>([]);
  const life = useRef(new Float32Array(N));
  const vel = useRef(Array.from({ length: N }, () => new THREE.Vector3()));
  const cursor = useRef(0);
  const mat = useMemo(() => new THREE.SpriteMaterial({ map: tex.heart, transparent: true, depthWrite: false }), [tex]);
  useImperativeHandle(ref, () => ({
    burst(p) {
      for (let k = 0; k < 4; k++) {
        const i = cursor.current++ % N;
        const s = sprites.current[i];
        if (!s) continue;
        s.position.set(p.x + (Math.random() - 0.5) * 0.6, p.y + Math.random() * 0.3, p.z + (Math.random() - 0.5) * 0.6);
        vel.current[i].set((Math.random() - 0.5) * 0.4, (0.9 + Math.random() * 0.6) * rise, 0);
        life.current[i] = 1.2 + Math.random() * 0.3;
      }
    },
  }));
  useFrame((_, dt) => {
    for (let i = 0; i < N; i++) {
      const s = sprites.current[i];
      if (!s) continue;
      const l = (life.current[i] -= dt);
      s.visible = l > 0;
      if (l > 0) {
        s.position.addScaledVector(vel.current[i], dt);
        const k = Math.min(1, l * 2) * scale;
        s.scale.set(k, k, k);
      }
    }
  });
  return (
    <group>
      {Array.from({ length: N }, (_, i) => (
        <sprite key={i} ref={(el) => void (sprites.current[i] = el)} material={mat} visible={false} />
      ))}
    </group>
  );
});

export function HeartsProvider({ tex, children, scale, rise }: { tex: Tex; children: ReactNode; scale?: number; rise?: number }) {
  const ref = useRef<HeartsApi>(null);
  return (
    <HeartsCtx.Provider value={ref}>
      <Hearts ref={ref} tex={tex} scale={scale} rise={rise} />
      {children}
    </HeartsCtx.Provider>
  );
}

/* ───────── physics world: every body in a scene can see the others ───────── */
export type Body = { x: number; y: number; z: number; r: number; flying: boolean; id: number };
type WorldApi = { bodies: Body[] };
const MobWorldCtx = createContext<WorldApi | null>(null);

/** Wrap the mobs of one scene so they collide with each other (and with static bodies like the player). */
export function MobWorld({ children, statics = [] }: { children: ReactNode; statics?: Omit<Body, "id">[] }) {
  const api = useMemo<WorldApi>(() => ({ bodies: [] }), []);
  // static bodies (the player standing at spawn, the miner…) are kept in sync by their owners
  useMemo(() => {
    api.bodies = api.bodies.filter((b) => b.id >= 0);
    statics.forEach((s, i) => api.bodies.push({ ...s, id: -1 - i }));
  }, [api, statics]);
  return <MobWorldCtx.Provider value={api}>{children}</MobWorldCtx.Provider>;
}
export function useMobWorld() {
  return useContext(MobWorldCtx);
}

/* ───────── the brain: wander, hop, fly or bounce — with real physics ───────── */
export type Mover = "walk" | "hop" | "fly" | "bounce";
const MOVER: Record<MobKind, Mover> = {
  creeper: "walk",
  pig: "walk", sheep: "walk", cow: "walk", chicken: "walk", fox: "walk", wolf: "walk", cat: "walk", scholar: "walk",
  rabbit: "hop", bee: "fly", bat: "fly", parrot: "fly", slime: "bounce", magma: "bounce",
};
const SPEED: Partial<Record<MobKind, number>> = { creeper: 0.75, cow: 0.7, sheep: 0.8, pig: 0.9, chicken: 1.1, fox: 1.5, wolf: 1.3, cat: 1.2, rabbit: 1.6, bee: 1.4, bat: 2.4, parrot: 1.8, slime: 1.1, magma: 1.0, scholar: 0.55 };
/** collision radius (half the body width) */
const RADIUS: Record<MobKind, number> = {
  creeper: 0.26,
  pig: 0.36, sheep: 0.38, cow: 0.42, chicken: 0.22, fox: 0.26, wolf: 0.28, cat: 0.22, rabbit: 0.2,
  bee: 0.25, bat: 0.3, parrot: 0.2, slime: 0.32, magma: 0.32, scholar: 0.3,
};
const SOUND: Record<MobKind, SoundKind> = {
  creeper: "fuse",
  pig: "pig", sheep: "sheep", cow: "cow", chicken: "chicken", fox: "fox", wolf: "wolf", cat: "cat", rabbit: "rabbit",
  bee: "bee", slime: "slime", magma: "slime", bat: "bat", parrot: "parrot", scholar: "scholar",
};
/** big animals sound lower, small ones higher */
const pitchOf = (kind: MobKind) => Math.min(1.35, Math.max(0.75, 0.3 / RADIUS[kind] + 0.15));
/** the island's animals call now and then, but never two within a few seconds of each other */
let lastIdleCall = 0;
const tmpV = new THREE.Vector3();

const WOOL = ["#ffffff", "#f6b8d6", "#7fc8ff", "#ffd84a", "#8be076", "#c9a0ff", "#ff8a5a", "#3a3a3a"];
const GRAVITY = 26;
/** enough to hop up exactly one block, like in the game */
const STEP_JUMP = Math.sqrt(2 * GRAVITY * 1.12);

const petted = new Set<MobKind>();
let nextBodyId = 1;

export type Terrain = {
  /** pick somewhere new to go, near (x, z) */
  pick: (x: number, z: number) => [number, number];
  /** height of the solid surface at (x, z); walls are very tall */
  ground: (x: number, z: number) => number;
  /** keep a body inside the playable area */
  clamp?: (x: number, z: number) => [number, number];
};

export function Mob({
  kind,
  tex,
  terrain,
  start,
  scale = 1,
  flyHeight = 1.6,
  faceCamera = false,
  ambient = false,
}: {
  kind: MobKind;
  tex: Tex;
  terrain: Terrain;
  start: [number, number];
  scale?: number;
  flyHeight?: number;
  faceCamera?: boolean;
  /** makes the odd idle call while on screen (the hero island) */
  ambient?: boolean;
}) {
  const root = useRef<THREE.Group>(null);
  const anim = useRef<Anim>(newAnim());
  const hearts = useContext(HeartsCtx);
  const world = useContext(MobWorldCtx);
  const mover = MOVER[kind];
  const R = RADIUS[kind] * scale;
  const [speed] = useState(() => (SPEED[kind] ?? 1) * (0.85 + Math.random() * 0.3));
  const st = useRef({
    x: start[0],
    z: start[1],
    y: Math.min(terrain.ground(start[0], start[1]), 40),
    vy: 0,
    kx: 0, // knockback velocity
    kz: 0,
    heading: Math.random() * Math.PI * 2,
    target: null as null | [number, number],
    idleUntil: Math.random() * 2,
    panic: 0,
    stuck: 0,
    sheep: 0,
    now: 0,
    pan: 0, // where it is on screen, for its sounds
    airborne: false, // thrown up by a poke; it thumps when it lands
    nextCall: 8 + Math.random() * 30,
    fuseAt: 0, // creeper: when its fuse was lit
    goneUntil: 0, // creeper: blown up, back after this time
  });

  // join the scene's physics world
  const body = useMemo<Body>(() => ({ x: start[0], y: 0, z: start[1], r: R, flying: mover === "fly", id: nextBodyId++ }), [start, R, mover]);
  useEffect(() => {
    if (!world) return;
    world.bodies.push(body);
    return () => {
      world.bodies = world.bodies.filter((b) => b !== body);
    };
  }, [world, body]);

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = st.current;
    const a = anim.current;
    const now = performance.now() / 1000;
    a.t += dt;
    s.now = now;
    if (kind === "creeper") {
      if (s.goneUntil) {
        if (now < s.goneUntil) return;
        s.goneUntil = 0;
        [s.x, s.z] = terrain.pick(s.x, s.z);
        s.y = terrain.ground(s.x, s.z) + 2;
        if (root.current) root.current.visible = true;
      }
      if (s.fuseAt) {
        a.fuse = Math.min(1, (now - s.fuseAt) / 1.5);
        if (a.fuse >= 1) {
          const big = a.charged;
          boom({ x: s.x, y: s.y + 0.5, z: s.z, r: big ? 3.2 : 2 });
          play("explode", { x: s.pan, intensity: big ? 1.3 : 1, pitch: big ? 0.8 : 1 });
          haptic("heavy");
          unlock(big ? "boom-charged" : "boom", big ? { title: "Shocking", body: "Set off a charged creeper", icon: "redstone_ore", kind: "challenge" } : { title: "That's a lot of damage", body: "Set off a creeper", icon: "coal_ore", kind: "task" });
          s.fuseAt = 0;
          a.fuse = 0;
          a.charged = false;
          s.goneUntil = now + 9;
          body.x = body.z = 9999;
          if (root.current) root.current.visible = false;
          return;
        }
      }
    }
    const groundHere = terrain.ground(s.x, s.z);
    const onGround = s.y <= groundHere + 0.02 && s.vy <= 0;

    // ── decide where to go ──
    if (s.fuseAt) s.target = null;
    else if (!s.target && now > s.idleUntil) s.target = terrain.pick(s.x, s.z);
    let wantX = 0,
      wantZ = 0,
      moving = false;
    if (s.target) {
      const dx = s.target[0] - s.x;
      const dz = s.target[1] - s.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.12) {
        s.target = null;
        s.idleUntil = now + (s.panic > now ? 0 : 1 + Math.random() * 3.5);
      } else {
        const want = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
        s.heading += diff * Math.min(1, dt * 6);
        if (Math.abs(diff) < 1.2) {
          const sp = speed * (s.panic > now ? 2.4 : 1) * (mover === "hop" && onGround ? 0.25 : 1);
          wantX = Math.sin(s.heading) * sp;
          wantZ = Math.cos(s.heading) * sp;
          moving = true;
        }
      }
    }

    // ── knockback decays like friction ──
    const fr = Math.exp(-5 * dt);
    s.kx *= fr;
    s.kz *= fr;
    const vx = wantX + s.kx;
    const vz = wantZ + s.kz;

    // ── horizontal motion with block collision ──
    if (vx || vz) {
      let nx = s.x + vx * dt;
      let nz = s.z + vz * dt;
      if (terrain.clamp) [nx, nz] = terrain.clamp(nx, nz);
      if (mover === "fly") {
        s.x = nx;
        s.z = nz;
      } else {
        const len = Math.hypot(vx, vz) || 1;
        const ahead = terrain.ground(nx + (vx / len) * R, nz + (vz / len) * R);
        const rise = ahead - s.y;
        if (rise <= 0.06) {
          // flat or stepping down — gravity takes care of falling
          s.x = nx;
          s.z = nz;
          s.stuck = 0;
        } else if (rise <= 1.12) {
          // one block up: auto-jump onto it (and keep going once we're high enough)
          if (onGround) s.vy = STEP_JUMP;
          if (s.y >= ahead - 0.06) {
            s.x = nx;
            s.z = nz;
          }
        } else {
          // a wall (two blocks, a tree trunk, water, the edge) — turn around
          s.kx = s.kz = 0;
          s.stuck += dt;
          s.target = null;
          s.idleUntil = now + 0.2 + Math.random() * 0.4;
        }
      }
    }

    // ── push apart from other bodies (soft collision) ──
    if (world) {
      for (const b of world.bodies) {
        if (b === body || b.flying !== (mover === "fly")) continue;
        const dx = s.x - b.x;
        const dz = s.z - b.z;
        const min = R + b.r;
        const d2 = dx * dx + dz * dz;
        if (d2 < min * min && Math.abs(s.y - b.y) < 1) {
          const d = Math.sqrt(d2) || 0.0001;
          const push = (min - d) * (b.id < 0 ? 1 : 0.5);
          const px = s.x + (dx / d) * push;
          const pz = s.z + (dz / d) * push;
          // don't get shoved into a wall
          if (mover === "fly" || terrain.ground(px, pz) <= s.y + 0.06) {
            s.x = px;
            s.z = pz;
          }
          // walking into someone: give up on that route
          if (moving && (dx * wantX + dz * wantZ) < 0) {
            s.target = null;
            s.idleUntil = now + 0.15 + Math.random() * 0.5;
          }
        }
      }
    }

    // ── vertical motion ──
    const g = terrain.ground(s.x, s.z);
    if (mover === "fly") {
      const hover = Math.min(g, 40) + flyHeight + Math.sin(a.t * (kind === "bat" ? 3 : 1.6)) * 0.25;
      s.vy *= 0.92;
      s.y += (hover - s.y) * Math.min(1, dt * 3) + s.vy * dt;
      a.flap = s.panic > now ? 2 : 1;
    } else {
      // hoppers and slimes travel in little jumps
      if ((mover === "hop" || mover === "bounce") && moving && onGround) s.vy = mover === "bounce" ? 5.4 : 4.4;
      s.vy -= GRAVITY * dt;
      s.y += s.vy * dt;
      if (s.y <= g) {
        if (s.airborne && s.vy < -2) play("land", { x: s.pan, intensity: Math.min(1.2, -s.vy / 8), pitch: pitchOf(kind) });
        s.airborne = false;
        if (s.vy < -4 && mover === "bounce") a.squash = 1;
        s.y = g;
        s.vy = 0;
      }
      a.squash *= 0.86;
      if (mover === "walk") a.flap = s.y > g + 0.05 ? 2 : 1;
    }
    a.walk += ((moving && mover !== "fly" && onGround ? 1 : 0) - a.walk) * Math.min(1, dt * 8);
    a.phase += dt * speed * 7.5 * (moving ? 1 : 0);
    a.look = moving ? 0 : Math.sin(a.t * 0.5 + start[0]) * 0.5;

    body.x = s.x;
    body.z = s.z;
    body.y = s.y;

    if (ambient && kind !== "creeper" && now > s.nextCall && root.current) {
      s.nextCall = now + 20 + Math.random() * 35;
      const p = root.current.getWorldPosition(tmpV).project(state.camera);
      if (now - lastIdleCall > 7 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) {
        lastIdleCall = now;
        play(SOUND[kind], { x: p.x, intensity: 0.4, pitch: pitchOf(kind) });
      }
    }

    if (root.current) {
      root.current.position.set(s.x, s.y, s.z);
      // bats always face the viewer so their wings read clearly
      const yaw = kind === "bat" || (faceCamera && !moving) ? 0 : s.heading;
      root.current.rotation.y += Math.atan2(Math.sin(yaw - root.current.rotation.y), Math.cos(yaw - root.current.rotation.y)) * Math.min(1, dt * 8);
      if (mover === "fly") root.current.rotation.z = Math.sin(a.t * 2) * 0.08;
    }
  });

  const poke = (point?: THREE.Vector3, clientX?: number) => {
    const s = st.current;
    const a = anim.current;
    if (clientX !== undefined) s.pan = panAt(clientX);
    if (kind === "creeper") {
      if (s.fuseAt || s.goneUntil) return;
      s.fuseAt = s.now;
      play("fuse", { x: s.pan });
      haptic("tap");
      return;
    }
    play(SOUND[kind], { x: s.pan, pitch: pitchOf(kind) });
    haptic("select");
    s.airborne = mover !== "fly";
    // knock back away from where it was hit, and hop
    let kx = (Math.random() - 0.5) * 2,
      kz = 0.8 + Math.random() * 0.4;
    if (point && root.current?.parent) {
      const local = root.current.parent.worldToLocal(point.clone());
      const dx = s.x - local.x,
        dz = s.z - local.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.01) {
        kx = dx / d;
        kz = dz / d;
      }
    }
    const force = mover === "fly" ? 2.5 : 3.2;
    s.kx = kx * force;
    s.kz = kz * force * 0.4;
    if (mover === "fly") {
      s.vy = 3;
      s.panic = s.now + 2.2;
      s.target = null;
      s.idleUntil = 0;
    } else {
      s.vy = mover === "bounce" ? 7 : 6;
    }
    if (kind === "sheep") {
      s.sheep = (s.sheep + 1) % WOOL.length;
      a.wool.set(WOOL[s.sheep]);
    }
    if (kind === "rabbit" || kind === "chicken") {
      s.panic = s.now + 1.6;
      s.target = terrain.pick(s.x, s.z);
    }
    hearts?.current?.burst(new THREE.Vector3(s.x, s.y + 0.9 * scale, s.z));
    petted.add(kind);
    if (petted.size === 3) unlock("pet3", { title: "Animal friend", body: "Pet three different kinds of mobs", icon: "emerald_ore", kind: "goal" });
    if (petted.size === 7) unlock("pet7", { title: "Zookeeper", body: "Pet seven different kinds of mobs", icon: "diamond_ore", kind: "challenge" });
  };

  // models rendered at scale 1; `scale` lets small screens shrink them
  return (
    <group
      ref={root}
      scale={scale}
      onClick={(e) => {
        e.stopPropagation();
        poke(e.point, e.nativeEvent.clientX);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => (document.body.style.cursor = "")}
    >
      <Model kind={kind} tex={tex} anim={anim} />
    </group>
  );
}

function QuadModel({ kind, tex, anim }: { kind: "pig" | "sheep" | "cow" | "fox" | "wolf" | "cat" | "rabbit"; tex: Tex; anim: React.RefObject<Anim> }) {
  const spec = useQuad(kind, tex, anim);
  return <Quadruped spec={spec} anim={anim} />;
}

function Model({ kind, tex, anim }: { kind: MobKind; tex: Tex; anim: React.RefObject<Anim> }) {
  switch (kind) {
    case "chicken":
      return <Chicken tex={tex} anim={anim} />;
    case "parrot":
      return <Parrot tex={tex} anim={anim} />;
    case "bat":
      return <Bat tex={tex} anim={anim} />;
    case "bee":
      return <Bee tex={tex} anim={anim} />;
    case "slime":
      return <Slime tex={tex} anim={anim} />;
    case "magma":
      return <Slime tex={tex} anim={anim} magma />;
    case "scholar":
      return <Scholar tex={tex} anim={anim} />;
    case "creeper":
      return <Creeper tex={tex} anim={anim} />;
    default:
      return <QuadModel kind={kind} tex={tex} anim={anim} />;
  }
}
