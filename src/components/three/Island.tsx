"use client";
"use no memo";

import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from "react";
import * as THREE from "three";
import { addMined } from "@/lib/game";
import { onBoom } from "@/lib/boom";
import { haptic } from "@/lib/haptics";
import { panAt, play, type Material } from "@/lib/sound";
import type { Biome } from "@/lib/world";
import { PARTICLE_COLORS, type TexName } from "./textures";

type Kind =
  | "grass" | "dirt" | "stone" | "sand" | "water" | "log" | "leaves" | "cobble" | "glow"
  | "coal_ore" | "iron_ore" | "gold_ore" | "diamond_ore" | "emerald_ore" | "redstone_ore" | "lapis_ore" | "amethyst_ore";

type Block = { x: number; y: number; z: number; kind: Kind; delay: number };

/** what each block sounds like when it breaks */
const MATERIAL: Partial<Record<Kind, Material>> = { grass: "soft", dirt: "soft", sand: "soft", water: "soft", log: "wood", leaves: "leaves", glow: "glass" };

function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SPAWN = { x: 1, z: 2 };
export const LAMP = { x: -1, z: 3 };
const TREES = [
  { x: -4, z: -2 },
  { x: -1, z: -5 },
];
const POND = { x: 2.5, z: -2.5, r: 1.9 };

export type IslandMap = {
  heights: Map<string, number>;
  blocked: Set<string>;
  walkable: [number, number][];
};

/**
 * Builds a small floating island for the current biome: hills, a pond (or an ice sheet),
 * biome trees (oak, cactus, spruce, cherry) and ore-studded rock underneath.
 * "Kinds" are abstract (top soil, subsoil, trunk, canopy…) — each biome skins them differently.
 */
export function generate(biome: Biome) {
  const r = mulberry(42);
  const tr = mulberry(biome.length * 97 + 7);
  const blocks: Block[] = [];
  const heights = new Map<string, number>();
  const blocked = new Set<string>();
  const R = 7;
  const ores: Kind[] = ["coal_ore", "iron_ore", "gold_ore", "diamond_ore", "emerald_ore", "redstone_ore", "lapis_ore", "amethyst_ore"];
  const push = (x: number, y: number, z: number, kind: Kind) => {
    const d = Math.hypot(x, z);
    blocks.push({ x, y, z, kind, delay: 0.15 + d * 0.075 + (y + 10) * 0.035 + r() * 0.12 });
  };

  for (let x = -9; x <= 9; x++)
    for (let z = -9; z <= 9; z++) {
      const d = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      const edge = R + Math.sin(ang * 3 + 0.6) * 0.9 + Math.cos(ang * 5) * 0.4;
      if (d > edge) continue;

      let h = Math.round(1 + Math.sin(x * 0.55 + 1.2) * Math.cos(z * 0.5 - 0.3) * 1.4 + (d < 3 ? 0.4 : 0));
      if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 1.6) h = 1;
      h = Math.max(0, Math.min(3, h));

      const pd = Math.hypot(x - POND.x, z - POND.z);
      const inPond = pd < POND.r;
      const shore = !inPond && pd < POND.r + 1.1;
      if (inPond || shore) h = 0;
      heights.set(`${x},${z}`, h);
      if (inPond && biome !== "snowy") blocked.add(`${x},${z}`);

      const depth = Math.max(2, Math.floor((edge - d) * 1.15 + r() * 2.2));
      const bottom = -depth;

      if (inPond) {
        push(x, 0, z, "water");
        push(x, -1, z, "sand");
      } else {
        push(x, h, z, shore ? "sand" : "grass");
      }
      const start = inPond ? -2 : h - 1;
      for (let y = start; y >= bottom; y--) {
        let kind: Kind = y >= h - 2 ? (shore ? "sand" : "dirt") : "stone";
        if (kind === "stone" && r() < 0.13) kind = ores[Math.floor(r() * ores.length)];
        push(x, y, z, kind);
      }
    }

  // trees, shaped per biome
  for (const t of TREES) {
    const h = heights.get(`${t.x},${t.z}`) ?? 1;
    blocked.add(`${t.x},${t.z}`);
    const leaf = (dx: number, dy: number, dz: number) => {
      push(t.x + dx, h + dy, t.z + dz, "leaves");
      if (dy <= 2) blocked.add(`${t.x + dx},${t.z + dz}`);
    };
    if (biome === "desert") {
      const tall = 2 + Math.floor(tr() * 2);
      for (let i = 1; i <= tall; i++) push(t.x, h + i, t.z, "log");
      continue;
    }
    if (biome === "snowy") {
      for (let i = 1; i <= 5; i++) push(t.x, h + i, t.z, "log");
      for (let dy = 2; dy <= 7; dy++) {
        const rad = dy <= 3 ? 2 : dy <= 5 ? 1 : 0;
        for (let dx = -rad; dx <= rad; dx++)
          for (let dz = -rad; dz <= rad; dz++) {
            if (dy <= 5 && dx === 0 && dz === 0) continue;
            if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
            if (dy === 7 && (dx || dz)) continue;
            leaf(dx, dy, dz);
          }
      }
      continue;
    }
    if (biome === "cherry") {
      for (let i = 1; i <= 4; i++) push(t.x, h + i, t.z, "log");
      push(t.x + 1, h + 4, t.z, "log");
      for (let dy = 4; dy <= 6; dy++) {
        const rad = dy === 5 ? 3 : 2;
        for (let dx = -rad; dx <= rad; dx++)
          for (let dz = -rad; dz <= rad; dz++) {
            if (dy === 4 && dx === 0 && dz === 0) continue;
            if (dy === 4 && dx === 1 && dz === 0) continue;
            if (Math.abs(dx) === rad && Math.abs(dz) === rad) continue;
            if (dy === 6 && tr() < 0.3) continue;
            leaf(dx, dy, dz);
          }
      }
      // hanging blossoms
      for (let k = 0; k < 4; k++) leaf([-3, 3, 0, 0][k], 4, [0, 0, -3, 3][k]);
      continue;
    }
    for (let i = 1; i <= 4; i++) push(t.x, h + i, t.z, "log");
    for (let dy = 3; dy <= 6; dy++) {
      const rad = dy <= 4 ? 2 : 1;
      for (let dx = -rad; dx <= rad; dx++)
        for (let dz = -rad; dz <= rad; dz++) {
          if (dy <= 4 && dx === 0 && dz === 0) continue;
          if (Math.abs(dx) === rad && Math.abs(dz) === rad && (dy === 4 || tr() < 0.6)) continue;
          if (dy === 6 && Math.abs(dx) + Math.abs(dz) > 1) continue;
          leaf(dx, dy, dz);
        }
    }
  }

  // a little lamp post next to spawn
  const lh = heights.get(`${LAMP.x},${LAMP.z}`) ?? 1;
  push(LAMP.x, lh + 1, LAMP.z, "cobble");
  push(LAMP.x, lh + 2, LAMP.z, "glow");
  blocked.add(`${LAMP.x},${LAMP.z}`);
  blocked.add(`${SPAWN.x},${SPAWN.z}`);

  const spawnY = (heights.get(`${SPAWN.x},${SPAWN.z}`) ?? 1) + 0.5;
  const FLOWER: Record<Biome, string[]> = {
    plains: ["#ff5a5a", "#ffd23f", "#f2f2ff", "#b07cf0", "#ff8fd1"],
    desert: ["#8a6a3a", "#6e5230"],
    snowy: ["#ffffff", "#dfe9f5"],
    cherry: ["#ffb3d6", "#ff8fc4", "#ffffff"],
  };
  const flowerRate = biome === "desert" ? 0.05 : biome === "snowy" ? 0.06 : 0.13;
  const flowers: { x: number; y: number; z: number; c: string }[] = [];
  const walkable: [number, number][] = [];
  heights.forEach((h, key) => {
    const [x, z] = key.split(",").map(Number);
    if (!blocked.has(key) && Math.hypot(x, z) < 6) walkable.push([x, z]);
    if (r() < flowerRate && Math.hypot(x - POND.x, z - POND.z) > POND.r + 1.2 && Math.hypot(x - SPAWN.x, z - SPAWN.z) > 1.2 && !blocked.has(key))
      flowers.push({ x: x + (r() - 0.5) * 0.5, y: h + 0.62, z: z + (r() - 0.5) * 0.5, c: FLOWER[biome][Math.floor(r() * FLOWER[biome].length)] });
  });
  const map: IslandMap = { heights, blocked, walkable };
  return { blocks, spawnY, flowers, map };
}

/* ───────── particles ───────── */
export type ParticleApi = { burst: (p: THREE.Vector3, colors: string[]) => void };
const MAX_P = 240;
export const Particles = forwardRef<ParticleApi>(function Particles(_, ref) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const data = useMemo(
    () => Array.from({ length: MAX_P }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, s: 0.12 })),
    [],
  );
  const cursor = useRef(0);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);
  const active = useRef(0);

  useImperativeHandle(ref, () => ({
    burst(pos, colors) {
      for (let i = 0; i < 18; i++) {
        const idx = cursor.current++ % MAX_P;
        const d = data[idx];
        d.p.set(pos.x + (Math.random() - 0.5) * 0.8, pos.y + (Math.random() - 0.5) * 0.8, pos.z + (Math.random() - 0.5) * 0.8);
        d.v.set((Math.random() - 0.5) * 4, Math.random() * 4 + 1.5, (Math.random() - 0.5) * 4);
        d.life = 0.7 + Math.random() * 0.5;
        d.s = 0.08 + Math.random() * 0.1;
        mesh.current?.setColorAt(idx, color.set(colors[Math.floor(Math.random() * colors.length)]));
      }
      if (mesh.current?.instanceColor) mesh.current.instanceColor.needsUpdate = true;
      active.current = 1.3;
    },
  }));

  useFrame((_, dt) => {
    if (!mesh.current || active.current <= 0) return;
    const step = Math.min(dt, 0.05);
    // counted in the same capped steps as each particle's life, so a slow frame can never stop
    // the updates while particles are still alive (they would freeze in mid-air)
    active.current -= step;
    for (let i = 0; i < MAX_P; i++) {
      const d = data[i];
      if (d.life > 0) {
        d.life -= step;
        d.v.y -= 14 * step;
        d.p.addScaledVector(d.v, step);
        tmp.position.copy(d.p);
        tmp.scale.setScalar(d.life > 0 ? d.s * Math.min(1, d.life * 3) : 0);
      } else tmp.scale.setScalar(0);
      tmp.updateMatrix();
      mesh.current.setMatrixAt(i, tmp.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  useEffect(() => {
    if (!mesh.current) return;
    tmp.scale.setScalar(0);
    tmp.updateMatrix();
    for (let i = 0; i < MAX_P; i++) {
      mesh.current.setMatrixAt(i, tmp.matrix);
      mesh.current.setColorAt(i, color.set("#ffffff"));
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  }, [tmp, color]);

  return (
    <instancedMesh ref={mesh} args={[undefined, undefined, MAX_P]} frustumCulled={false}>
      <boxGeometry args={[1, 1, 1]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
});

/* ───────── one instanced mesh per block kind ───────── */
const easeOutBack = (x: number) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function BlockMesh({
  blocks,
  material,
  kind,
  colors,
  startRef,
  onHover,
  particles,
  reduced,
  onGone,
}: {
  blocks: Block[];
  material: THREE.Material | THREE.Material[];
  kind: Kind;
  colors: string[];
  onGone: (b: Block) => void;
  startRef: React.RefObject<number | null>;
  onHover: (p: THREE.Vector3 | null) => void;
  particles: React.RefObject<ParticleApi | null>;
  reduced: boolean;
}) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const brokenAt = useMemo(() => new Float32Array(blocks.length).fill(-1), [blocks.length]);
  const settled = useRef(false);
  const busy = useRef(0);
  const clock = useRef(0);

  // a creeper blast knocks out every block within its reach; they grow back like mined ones
  useEffect(
    () =>
      onBoom((bm) => {
        let hit = 0;
        for (let i = 0; i < blocks.length; i++) {
          const b = blocks[i];
          if (brokenAt[i] >= 0 || kind === "water") continue;
          if ((b.x - bm.x) ** 2 + (b.y - bm.y) ** 2 + (b.z - bm.z) ** 2 > bm.r * bm.r) continue;
          brokenAt[i] = clock.current;
          onGone(b);
          if (hit++ % 3 === 0) particles.current?.burst(new THREE.Vector3(b.x, b.y, b.z), colors);
        }
        if (hit) busy.current = 1;
      }),
    [blocks, brokenAt, kind, particles, colors, onGone],
  );

  const hidden = useRef(false);
  useFrame(() => {
    if (!mesh.current) return;
    if (startRef.current === null) {
      if (!hidden.current) {
        tmp.position.set(0, 0, 0);
        tmp.scale.setScalar(0.0001);
        tmp.updateMatrix();
        for (let i = 0; i < blocks.length; i++) mesh.current.setMatrixAt(i, tmp.matrix);
        mesh.current.instanceMatrix.needsUpdate = true;
        hidden.current = true;
      }
      return;
    }
    const now = performance.now() / 1000;
    clock.current = now;
    const t = now - startRef.current;
    const intro = !reduced && t < 3.2;
    if (!intro && settled.current && busy.current <= 0) return;

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      let scale = 1;
      let dy = 0;
      if (intro) {
        const p = Math.min(1, Math.max(0, (t - b.delay) / 0.55));
        scale = p > 0 ? 1 : 0;
        dy = (1 - easeOutBack(p)) * 9;
      }
      // broken blocks stay broken: what you dig (or a creeper blows up) is still gone when you come back
      if (brokenAt[i] >= 0) scale = 0;
      tmp.position.set(b.x, b.y + dy, b.z);
      tmp.scale.setScalar(Math.max(scale, 0.0001));
      tmp.updateMatrix();
      mesh.current.setMatrixAt(i, tmp.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
    // raycasting caches bounds — refresh them so clicks hit the settled blocks
    mesh.current.computeBoundingSphere();
    mesh.current.computeBoundingBox();
    busy.current = 0;
    if (!intro) settled.current = true;
  });

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6 || e.instanceId === undefined) return;
    const i = e.instanceId;
    if (brokenAt[i] >= 0) return;
    brokenAt[i] = clock.current;
    busy.current = 1;
    const b = blocks[i];
    onGone(b);
    particles.current?.burst(new THREE.Vector3(b.x, b.y, b.z), colors);
    const material = MATERIAL[kind] ?? "stone";
    play("break", { material, x: panAt(e.nativeEvent.clientX) });
    haptic(material === "stone" || material === "wood" ? "impact" : "tap");
    addMined();
    onHover(null);
  };

  return (
    <instancedMesh
      ref={mesh}
      args={[undefined, undefined, blocks.length]}
      material={material}
      castShadow={kind !== "water"}
      receiveShadow
      frustumCulled={false}
      onClick={onClick}
      onPointerMove={(e) => {
        e.stopPropagation();
        if (e.instanceId === undefined || brokenAt[e.instanceId] >= 0) return onHover(null);
        const b = blocks[e.instanceId];
        onHover(new THREE.Vector3(b.x, b.y, b.z));
      }}
      onPointerOut={() => onHover(null)}
    >
      <boxGeometry args={[1, 1, 1]} />
    </instancedMesh>
  );
}

export function Island({
  tex,
  biome,
  night,
  reduced,
  started,
  particles,
  onReady,
}: {
  tex: Record<TexName, THREE.Texture>;
  biome: Biome;
  night: boolean;
  reduced: boolean;
  started: boolean;
  particles: React.RefObject<ParticleApi | null>;
  onReady?: (spawnY: number, map: IslandMap) => void;
}) {
  const { blocks, spawnY, flowers, map } = useMemo(() => generate(biome), [biome]);
  const onGone = useCallback(
    (b: Block) => {
      const key = `${b.x},${b.z}`;
      const top = map.heights.get(key);
      if (top !== undefined && b.y >= top) map.heights.set(key, b.y - 1);
    },
    [map],
  );
  const startRef = useRef<number | null>(null);
  const hoverBox = useRef<THREE.LineSegments>(null);

  const groups = useMemo(() => {
    const g = new Map<Kind, Block[]>();
    for (const b of blocks) {
      if (!g.has(b.kind)) g.set(b.kind, []);
      g.get(b.kind)!.push(b);
    }
    return [...g.entries()];
  }, [blocks]);

  const water = useMemo(() => {
    const t = tex.water.clone();
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
    return t;
  }, [tex.water]);

  // each biome skins the same abstract kinds differently
  const materials = useMemo(() => {
    const L = (map: THREE.Texture, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ map, ...extra });
    const cube = (side: THREE.Material, top: THREE.Material, bottom: THREE.Material) => [side, side, top, bottom, side, side];
    const ores = {
      coal_ore: L(tex.coal_ore), iron_ore: L(tex.iron_ore), gold_ore: L(tex.gold_ore), diamond_ore: L(tex.diamond_ore),
      emerald_ore: L(tex.emerald_ore), redstone_ore: L(tex.redstone_ore), lapis_ore: L(tex.lapis_ore), amethyst_ore: L(tex.amethyst_ore),
    };
    const base = {
      stone: L(tex.stone),
      cobble: L(tex.cobble),
      glow: new THREE.MeshBasicMaterial({ map: tex.glow, toneMapped: false }),
      ...ores,
    };
    const liquid = L(water, { transparent: true, opacity: 0.78, depthWrite: false });
    const leafy = (t: THREE.Texture) => L(t, { alphaTest: 0.5, side: THREE.DoubleSide });
    switch (biome) {
      case "desert": {
        const sand = L(tex.sand);
        const cactus = L(tex.cactus_side);
        return { ...base, grass: sand, dirt: L(tex.sandstone), sand, water: liquid, log: cube(cactus, L(tex.cactus_top), L(tex.cactus_top)), leaves: leafy(tex.leaves) };
      }
      case "snowy": {
        const side = L(tex.snow_side);
        const log = L(tex.spruce_log);
        return {
          ...base,
          grass: cube(side, L(tex.snow), L(tex.dirt)),
          dirt: L(tex.dirt),
          sand: L(tex.snow),
          water: L(tex.ice, { transparent: true, opacity: 0.92 }),
          log: cube(log, L(tex.log_top), L(tex.log_top)),
          leaves: leafy(tex.spruce_leaves),
        };
      }
      case "cherry": {
        const side = L(tex.grass_side);
        const log = L(tex.cherry_log);
        return { ...base, grass: cube(side, L(tex.grass_top), L(tex.dirt)), dirt: L(tex.dirt), sand: L(tex.sand), water: liquid, log: cube(log, L(tex.log_top), L(tex.log_top)), leaves: leafy(tex.cherry_leaves) };
      }
      default: {
        const side = L(tex.grass_side);
        const log = L(tex.log_side);
        const top = L(tex.log_top);
        return { ...base, grass: cube(side, L(tex.grass_top), L(tex.dirt)), dirt: L(tex.dirt), sand: L(tex.sand), water: liquid, log: cube(log, top, top), leaves: leafy(tex.leaves) };
      }
    }
  }, [tex, water, biome]) as Record<Kind, THREE.Material | THREE.Material[]>;

  const colorsFor = (kind: Kind): string[] => {
    const B: Record<Biome, Partial<Record<Kind, string>>> = {
      plains: {},
      desert: { grass: "sand", dirt: "sandstone", log: "cactus" },
      snowy: { grass: "snow", sand: "snow", water: "ice", log: "spruce_log", leaves: "spruce_leaves" },
      cherry: { log: "cherry_log", leaves: "cherry_leaves" },
    };
    const key = B[biome][kind] ?? kind;
    return PARTICLE_COLORS[key] ?? ["#888888"];
  };

  useEffect(() => {
    onReady?.(spawnY, map);
  }, [onReady, spawnY, map]);

  const flowerMesh = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = flowerMesh.current;
    if (!m) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    flowers.forEach((f, i) => {
      o.position.set(f.x, f.y, f.z);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, c.set(f.c));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [flowers]);

  const flowersGroup = useRef<THREE.Group>(null);
  const lamp = useRef<THREE.PointLight>(null);
  useFrame((state, dt) => {
    if (started && startRef.current === null) startRef.current = performance.now() / 1000;
    water.offset.y = (water.offset.y + dt * 0.08) % 1;
    water.offset.x = Math.sin(performance.now() / 1000 * 0.5) * 0.05;
    if (flowersGroup.current && startRef.current !== null) {
      const t = performance.now() / 1000 - startRef.current;
      const s = reduced ? 1 : Math.min(1, Math.max(0, (t - 1.9) / 0.4));
      flowersGroup.current.scale.set(1, s, 1);
    }
    if (lamp.current) {
      const target = night ? 22 + Math.sin(performance.now() / 1000 * 7) * 1.5 : 6;
      lamp.current.intensity += (target - lamp.current.intensity) * 0.05;
    }
  });

  const setHover = (p: THREE.Vector3 | null) => {
    const h = hoverBox.current;
    if (!h) return;
    if (p) {
      h.visible = true;
      h.position.copy(p);
      document.body.style.cursor = "pointer";
    } else {
      h.visible = false;
      document.body.style.cursor = "";
    }
  };

  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(1.012, 1.012, 1.012)), []);

  return (
    <group>
      {groups.map(([kind, list]) => (
        <BlockMesh
          key={kind}
          kind={kind}
          colors={colorsFor(kind)}
          blocks={list}
          material={materials[kind]}
          startRef={startRef}
          onHover={setHover}
          particles={particles}
          onGone={onGone}
          reduced={reduced}
        />
      ))}
      <group ref={flowersGroup}>
        <instancedMesh ref={flowerMesh} args={[undefined, undefined, Math.max(1, flowers.length)]} castShadow>
          <boxGeometry args={biome === "snowy" ? [0.5, 0.12, 0.5] : [0.18, 0.26, 0.18]} />
          <meshLambertMaterial />
        </instancedMesh>
      </group>
      <lineSegments ref={hoverBox} geometry={edges} visible={false} raycast={() => null}>
        <lineBasicMaterial color="#111" transparent opacity={0.85} />
      </lineSegments>
      <pointLight ref={lamp} position={[LAMP.x, 3.6, LAMP.z]} color="#ffc46a" intensity={6} distance={9} decay={1.5} />
    </group>
  );
}
