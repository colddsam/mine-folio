"use client";
"use no memo";

import { OrthographicCamera, View } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { haptic } from "@/lib/haptics";
import { play } from "@/lib/sound";
import { addMined } from "@/lib/game";
import { useWorld } from "@/lib/world";
import { Warden, Wither } from "./bosses";
import { Character } from "./Character";
import { Particles, type ParticleApi } from "./Island";
import { HeartsProvider, Mob, MobWorld, useMobWorld, type Body, type MobKind, type Terrain } from "./mobs";
import { PARTICLE_COLORS, useBlockTextures, type TexName } from "./textures";

type Tex = Record<TexName, THREE.Texture>;
export type Ground = { top: TexName; side: TexName } | "biome";
export type Decor = { x: number; block: TexName; glow?: string; y?: number };
type Obstacle = { x: number; top: number };

const SURFACE_MOBS: Record<string, MobKind[]> = {
  plains: ["chicken", "sheep", "pig", "cow"],
  desert: ["rabbit", "chicken", "rabbit"],
  snowy: ["fox", "rabbit", "wolf"],
  cherry: ["bee", "sheep", "pig", "rabbit"],
};

const BIOME_GROUND = {
  plains: { top: "grass_top", side: "grass_side" },
  desert: { top: "sand", side: "sand" },
  snowy: { top: "snow", side: "snow_side" },
  cherry: { top: "grass_top", side: "grass_side" },
} as const;

/**
 * The blocks the mobs walk on: a top layer, and a layer under it so the ground reaches the
 * strip's bottom edge (the tilted camera sees below the first layer). x is in world units, centred on 0.
 */
function Ledge({ tex, width, ground }: { tex: Tex; width: number; ground: { top: TexName; side: TexName } }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const under = useRef<THREE.InstancedMesh>(null);
  const n = Math.ceil(width) + 4;
  // grassy and snowy blocks have dirt beneath them; everything else is the same block all the way down
  const below: TexName = ground.side === "grass_side" || ground.side === "snow_side" ? "dirt" : ground.side;
  const mats = useMemo(() => {
    const side = new THREE.MeshLambertMaterial({ map: tex[ground.side] });
    const top = new THREE.MeshLambertMaterial({ map: tex[ground.top] });
    return [side, side, top, side, side, side];
  }, [tex, ground.side, ground.top]);
  const underMat = useMemo(() => new THREE.MeshLambertMaterial({ map: tex[below] }), [tex, below]);
  useEffect(() => {
    const o = new THREE.Object3D();
    for (const [m, y] of [
      [mesh.current, -0.5],
      [under.current, -1.5],
    ] as const) {
      if (!m) continue;
      let i = 0;
      for (let row = 0; row < 2; row++)
        for (let k = 0; k < n; k++) {
          o.position.set(k - n / 2 + 0.5, y, -row);
          o.updateMatrix();
          m.setMatrixAt(i++, o.matrix);
        }
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [n]);
  return (
    <>
      <instancedMesh key={n} ref={mesh} args={[undefined, undefined, n * 2]} material={mats} receiveShadow raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh key={`u${n}`} ref={under} args={[undefined, undefined, n * 2]} material={underMat} raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
    </>
  );
}

function DecorBlock({ tex, d }: { tex: Tex; d: Decor }) {
  return (
    <group position={[d.x, (d.y ?? 0) + 0.5, 0]}>
      <mesh raycast={() => null}>
        <boxGeometry args={[1, 1, 1]} />
        {d.glow ? <meshBasicMaterial map={tex[d.block]} toneMapped={false} /> : <meshLambertMaterial map={tex[d.block]} />}
      </mesh>
      {d.glow && <pointLight color={d.glow} intensity={5} distance={5} decay={1.4} position={[0, 0.6, 0.8]} />}
    </group>
  );
}

const ORES: TexName[] = ["diamond_ore", "gold_ore", "emerald_ore", "redstone_ore", "lapis_ore", "amethyst_ore", "iron_ore"];

/** The builder walks to each ore, mines it with a swing, and moves on. Click an ore to mine it yourself. */
function Miner({
  tex,
  width,
  particles,
  obstacles,
  snap,
}: {
  tex: Tex;
  width: number;
  particles: React.RefObject<ParticleApi | null>;
  obstacles: React.RefObject<Obstacle[]>;
  snap: (x: number) => number;
}) {
  const slots = useMemo(() => {
    const count = width > 16 ? 4 : width > 10 ? 3 : 2;
    const span = width - 5;
    return Array.from({ length: count }, (_, i) => ({ x: snap(-span / 2 + (span * i) / Math.max(1, count - 1)), ore: ORES[(i * 3 + 1) % ORES.length] }));
  }, [width, snap]);
  const world = useMobWorld();
  // the builder is an immovable body other mobs bump into
  const me = useMemo<Body>(() => ({ x: 0, y: 0, z: 0, r: 0.32, flying: false, id: -50 }), []);
  useEffect(() => {
    if (!world) return;
    world.bodies.push(me);
    return () => {
      world.bodies = world.bodies.filter((b) => b !== me);
    };
  }, [world, me]);
  const ores = useRef<(THREE.Mesh | null)[]>([]);
  const alive = useRef<number[]>([]); // respawn timestamp or 0 when present
  const body = useRef<THREE.Group>(null);
  const motion = useRef({ walk: 0, swing: 0, phase: 0 });
  const st = useRef({ x: 0, y: 0, vy: 0, target: 0, swingUntil: 0, facing: 1 });
  const groundAt = (x: number) => {
    let h = 0;
    for (const o of obstacles.current) if (Math.abs(x - o.x) < 0.5 + 0.2) h = Math.max(h, o.top);
    return h;
  };
  const clockNow = useRef(0);

  const breakOre = (i: number, now: number, byPlayer: boolean) => {
    const s = slots[i];
    alive.current[i] = now + 6;
    particles.current?.burst(new THREE.Vector3(s.x, 0.5, 0), PARTICLE_COLORS[s.ore] ?? ["#888"]);
    if (byPlayer) {
      play("break", { material: "stone", x: s.x / (width / 2) });
      haptic("impact");
      addMined();
    }
  };

  useFrame((state, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const now = performance.now() / 1000;
    clockNow.current = now;
    const s = st.current;
    const mo = motion.current;
    // ores that are present are solid blocks for every mob in the strip
    obstacles.current = slots.filter((_, i) => !(alive.current[i] ?? 0)).map((o) => ({ x: o.x, top: 1 }));
    // respawn ores
    slots.forEach((_, i) => {
      const m = ores.current[i];
      const at = alive.current[i] ?? 0;
      const present = !at || now > at;
      if (present && at) alive.current[i] = 0;
      if (m) {
        const target = present ? 1 : 0;
        const sc = m.scale.x + (target - m.scale.x) * Math.min(1, dt * 10);
        m.scale.setScalar(Math.max(0.001, sc));
        m.visible = sc > 0.02;
      }
    });
    const ore = slots[s.target];
    const oreHere = ore && !(alive.current[s.target] ?? 0);
    const standX = ore ? ore.x - 1.05 * Math.sign(ore.x - s.x || 1) : 0;
    if (now < s.swingUntil) {
      mo.swing = 1;
      mo.walk += (0 - mo.walk) * 0.2;
      if (!oreHere) s.swingUntil = 0;
    } else if (mo.swing) {
      mo.swing = 0;
      if (oreHere) breakOre(s.target, now, false);
      // next ore, skipping ones that are gone
      for (let k = 1; k <= slots.length; k++) {
        const j = (s.target + k) % slots.length;
        if (!(alive.current[j] ?? 0)) {
          s.target = j;
          break;
        }
      }
    } else if (ore) {
      const dx = standX - s.x;
      if (Math.abs(dx) > 0.05) {
        s.facing = Math.sign(dx);
        // an ore in the way: hop up onto it, walk across, drop down the other side
        const ahead = groundAt(s.x + s.facing * 0.3);
        const grounded = s.y <= groundAt(s.x) + 0.02 && s.vy <= 0;
        if (ahead > s.y + 0.05 && grounded) s.vy = 8;
        if (s.y >= ahead - 0.06) s.x += Math.sign(dx) * Math.min(Math.abs(dx), dt * 1.6);
        mo.walk += (1 - mo.walk) * 0.15;
        mo.phase += dt * 9;
      } else if (oreHere) {
        s.facing = Math.sign(ore.x - s.x);
        s.swingUntil = now + 1.6;
      } else {
        mo.walk += (0 - mo.walk) * 0.2;
        s.target = (s.target + 1) % slots.length;
      }
    }
    // gravity
    s.vy -= 26 * dt;
    s.y += s.vy * dt;
    const floor = groundAt(s.x);
    if (s.y <= floor) {
      s.y = floor;
      s.vy = 0;
    }
    me.x = s.x;
    me.y = s.y;
    if (body.current) {
      body.current.position.x = s.x;
      body.current.position.y = s.y;
      const yaw = (Math.PI / 2) * s.facing;
      body.current.rotation.y += (yaw - body.current.rotation.y) * Math.min(1, dt * 10);
    }
  });

  return (
    <>
      {slots.map((s, i) => (
        <mesh
          key={i}
          ref={(el) => void (ores.current[i] = el)}
          position={[s.x, 0.5, 0]}
          onClick={(e) => {
            e.stopPropagation();
            if (alive.current[i]) return;
            breakOre(i, clockNow.current, true);
          }}
          onPointerOver={() => (document.body.style.cursor = "pointer")}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshLambertMaterial map={tex[s.ore]} />
        </mesh>
      ))}
      <group ref={body} scale={0.82}>
        <Character tex={tex} greet={false} lookAtPointer={false} motion={motion} pickaxe />
      </group>
    </>
  );
}

function StripScene({
  mobs,
  ground,
  decor = [],
  miner = false,
  warden = false,
  wither = false,
  headroom = 0,
  lift = 0,
  flyHeight = 1.3,
  mobScale = 1,
}: {
  mobs: MobKind[] | "surface";
  ground?: Ground;
  decor?: Decor[];
  miner?: boolean;
  warden?: boolean;
  wither?: boolean;
  /** extra blocks of sky above the ground, for tall visitors */
  headroom?: number;
  /** px of extra sky the strip has above its ground (jumps and hearts stay in view) */
  lift?: number;
  flyHeight?: number;
  mobScale?: number;
}) {
  const tex = useBlockTextures();
  const { size } = useThree();
  const world = useWorld();
  const particles = useRef<ParticleApi>(null);
  // animals keep their size; the extra lift at the top just shows more sky
  const zoom = Math.max(26, Math.min(58, (size.height - lift) / (3.4 + headroom)));
  const W = size.width / zoom;
  const H = size.height / zoom;
  const g = ground === "biome" ? BIOME_GROUND[world.biome] : ground;
  // with a 3D ledge the ground line sits ~1 block up; without one it sits on the strip's bottom edge
  // (that's where the page's grass/sand/snow strip starts), and the camera looks straight on
  const camY = g ? H / 2 - 1.15 : H / 2 - 0.04;
  const tilt = g ? 2.4 : 0;
  const cam = useRef<THREE.OrthographicCamera>(null);
  const n = Math.ceil(W) + 4;
  // snap things to the ledge's block grid so everything lines up like real blocks
  const snap = useCallback((x: number) => Math.round(x + n / 2 - 0.5) - n / 2 + 0.5, [n]);
  const obstacles = useRef<Obstacle[]>([]);
  const decorPlaced = useMemo(() => decor.map((d) => ({ ...d, x: snap(d.x * (W / 2 - 1)) })), [decor, W, snap]);
  const columns = useMemo(() => {
    const m = new Map<number, number>();
    decorPlaced.forEach((d) => m.set(d.x, Math.max(m.get(d.x) ?? 0, (d.y ?? 0) + 1)));
    return [...m.entries()].map(([x, top]) => ({ x, top }));
  }, [decorPlaced]);
  // re-aim after every render (size or zoom changes move the camera)
  useEffect(() => {
    cam.current?.lookAt(0, camY, 0);
  });

  const terrain: Terrain = useMemo(() => {
    const half = W / 2 - 0.6;
    return {
      ground: (x: number) => {
        let h = 0;
        for (const c of columns) if (Math.abs(x - c.x) < 0.5) h = Math.max(h, c.top);
        for (const o of obstacles.current) if (Math.abs(x - o.x) < 0.5) h = Math.max(h, o.top);
        return h;
      },
      pick: () => [(Math.random() - 0.5) * Math.max(2, W - 2.4), (Math.random() - 0.5) * 0.5],
      clamp: (x: number, z: number) => [Math.min(half, Math.max(-half, x)), Math.min(0.3, Math.max(-0.3, z))],
    };
  }, [W, columns]);
  const night = world.time === "night";
  const narrow = size.width < 520;
  const all = mobs === "surface" ? SURFACE_MOBS[world.biome] : mobs;
  const list = narrow ? all.slice(0, Math.max(1, all.length - 1)) : all;
  const starts = useMemo(() => all.map((_, i) => (i / Math.max(1, all.length - 1) - 0.5) * 0.7), [all]);

  return (
    <>
      <OrthographicCamera ref={cam} makeDefault zoom={zoom} position={[0, camY + tilt, 14]} near={0.1} far={100} />
      <ambientLight intensity={night ? 0.55 : 0.95} color={night ? "#9fb0ff" : "#ffffff"} />
      <directionalLight position={[4, 8, 6]} intensity={night ? 0.7 : 1.6} />
      {g && <Ledge tex={tex} width={W} ground={g} />}
      {decorPlaced.map((d, i) => (
        <DecorBlock key={i} tex={tex} d={d} />
      ))}
      <MobWorld>
        <HeartsProvider tex={tex} scale={0.3} rise={0.6}>
          {list.map((k, i) => (
            <Mob key={`${world.biome}-${k}-${i}`} kind={k} tex={tex} terrain={terrain} start={[starts[i] * W, 0]} flyHeight={flyHeight} scale={mobScale} />
          ))}
        </HeartsProvider>
        {miner && <Miner tex={tex} width={W} particles={particles} obstacles={obstacles} snap={snap} />}
        {warden && <Warden tex={tex} width={W} particles={particles} />}
        {wither && <Wither tex={tex} width={W} particles={particles} />}
      </MobWorld>
      <Particles ref={particles} />
    </>
  );
}

/**
 * A strip of living world dropped into any section: mobs wander, fly or bounce along it,
 * and react when poked. Decor x positions are in the range -1..1 (fraction of the half-width).
 */
export default function MobStrip({
  mobs,
  ground,
  decor,
  miner,
  warden,
  wither,
  headroom,
  lift = 0,
  flyHeight,
  mobScale,
  className = "",
  label,
}: {
  mobs: MobKind[] | "surface";
  ground?: Ground;
  decor?: Decor[];
  miner?: boolean;
  warden?: boolean;
  wither?: boolean;
  headroom?: number;
  lift?: number;
  flyHeight?: number;
  mobScale?: number;
  className?: string;
  label: string;
}) {
  return (
    <View className={className} data-label={label}>
      <Suspense fallback={null}>
        <StripScene mobs={mobs} ground={ground} decor={decor} miner={miner} warden={warden} wither={wither} headroom={headroom} lift={lift} flyHeight={flyHeight} mobScale={mobScale} />
      </Suspense>
    </View>
  );
}
