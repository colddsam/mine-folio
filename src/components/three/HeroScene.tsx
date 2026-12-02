"use client";
"use no memo";

import { Html, OrbitControls, Sparkles } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { profile } from "@/data/portfolio";
import { onBoom } from "@/lib/boom";
import { unlock } from "@/lib/game";
import { markReady, useWorld, type Biome, type TimeOfDay, type Weather } from "@/lib/world";
import { EnderDragon } from "./bosses";
import { Character, type CharacterApi } from "./Character";
import { Island, Particles, SPAWN, type IslandMap, type ParticleApi } from "./Island";
import { HeartsProvider, Mob, MobWorld, type MobKind, type Terrain } from "./mobs";
import { useBlockTextures } from "./textures";

/** Moves the framing so the island sits beside the copy on wide screens and below it on phones. */
function Rig() {
  const { camera, size } = useThree();
  const cam = camera as THREE.PerspectiveCamera;
  useLayoutEffect(() => {
    const w = size.width,
      h = size.height;
    const aspect = w / h;
    const stacked = window.innerWidth < 1024; // matches the `lg` breakpoint in Hero
    if (!stacked) {
      // big screens zoom the copy up (see .hero-scale), so give the island more room
      // narrower desktops pull the camera back so the island stays clear of the copy
      const k = w > 3000 ? 1.4 : w > 2200 ? 1.32 : w > 1800 ? 1.24 : 1.18 + Math.max(0, 1440 - w) * 0.001;
      cam.position.set(20 * k, 14.5 * k, 20 * k);
      cam.fov = 34;
      // centre the island in the right half, beside the copy and clear of the hotbar
      cam.setViewOffset(w, h, -w * (w < 1300 ? 0.24 : 0.22), h * 0.06, w, h);
    } else {
      const dist = aspect < 0.8 ? 36 : aspect < 1.2 ? 31 : 27;
      cam.position.set(dist * 0.62, dist * 0.46, dist * 0.62);
      cam.fov = 38;
      cam.setViewOffset(w, h, 0, -h * 0.04, w, h);
    }
    cam.lookAt(0, 0.5, 0);
    cam.updateProjectionMatrix();
  }, [cam, size.width, size.height]);
  return null;
}

/** Clouds are placed by where they sit on screen (fx, fy as fractions), not in the world. */
const CLOUDS = [
  { fx: 0.2, fy: 0.1, w: 6, d: 3, s: 0.006 },
  { fx: 0.5, fy: 0.05, w: 8, d: 3, s: 0.004 },
  { fx: 0.66, fy: 0.13, w: 9, d: 4, s: 0.005 },
  { fx: 0.9, fy: 0.08, w: 5, d: 3, s: 0.007 },
];
const CLOUD_DEPTH = 70;

/**
 * Sky clouds. They hang at a fixed spot in the sky as seen on screen, so dragging the island
 * turns the island under them instead of sliding them around; they only drift slowly sideways.
 */
function Clouds({ reduced, dark }: { reduced: boolean; dark: number }) {
  const group = useRef<THREE.Group>(null);
  const mat = useMemo(() => new THREE.MeshLambertMaterial({ color: "#ffffff", transparent: true, opacity: 0.92, emissive: "#ffffff", emissiveIntensity: 0.35 }), []);
  const xs = useRef(CLOUDS.map((c) => c.fx));
  // how a cloud is turned relative to the camera: the same 3/4 view it has at rest
  const turn = useRef<THREE.Quaternion | null>(null);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, dt) => {
    // clouds darken in storms and at night
    mat.color.lerp(new THREE.Color().setScalar(1 - dark * 0.55), 0.05);
    mat.emissiveIntensity += (0.35 * (1 - dark) - mat.emissiveIntensity) * 0.05;
    const g = group.current;
    if (!g) return;
    camera.updateMatrixWorld();
    turn.current ??= camera.quaternion.clone().invert().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0)));
    // narrow screens get smaller clouds so they don't fill the sky
    const k = Math.min(1, (camera as THREE.PerspectiveCamera).aspect / 1.6);
    g.children.forEach((c, i) => {
      if (!reduced) {
        xs.current[i] += dt * CLOUDS[i].s * (1 + dark);
        if (xs.current[i] > 1.15) xs.current[i] = -0.15;
      }
      v.set(xs.current[i] * 2 - 1, 1 - CLOUDS[i].fy * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      c.position.copy(camera.position).addScaledVector(v, CLOUD_DEPTH);
      c.quaternion.copy(camera.quaternion).multiply(turn.current!);
      c.scale.setScalar(k);
    });
  });
  return (
    <group ref={group}>
      {CLOUDS.map((c, i) => (
        <group key={i}>
          <mesh material={mat}>
            <boxGeometry args={[c.w, 0.8, c.d]} />
          </mesh>
          <mesh material={mat} position={[c.w * 0.15, 0, c.d * 0.6]}>
            <boxGeometry args={[c.w * 0.5, 0.8, c.d * 0.6]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const LIGHTS: Record<TimeOfDay, { sky: string; ground: string; hemi: number; sun: string; sunI: number; pos: [number, number, number] }> = {
  day: { sky: "#cfe9ff", ground: "#5a4630", hemi: 1.4, sun: "#fff4dc", sunI: 2.2, pos: [8, 14, 6] },
  sunset: { sky: "#ffc7a2", ground: "#4a3030", hemi: 1.05, sun: "#ff9a5a", sunI: 1.9, pos: [14, 5, 2] },
  night: { sky: "#7f8fcf", ground: "#232338", hemi: 0.8, sun: "#b4c4ff", sunI: 1.05, pos: [-2, 12, 13] },
};
const GLOOM: Partial<Record<Weather, number>> = { rain: 0.25, storm: 0.45, blizzard: 0.3, snow: 0.12, dust: 0.2 };

/** Lights that ease toward the current time of day and weather, plus lightning flashes. */
function Sky({ time, weather, lightning, coarse }: { time: TimeOfDay; weather: Weather; lightning: number; coarse: boolean }) {
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const flash = useRef(0);
  const last = useRef(lightning);
  useFrame((_, dt) => {
    if (lightning !== last.current) {
      last.current = lightning;
      flash.current = 1;
    }
    flash.current = Math.max(0, flash.current - dt * 2.5);
    const L = LIGHTS[time];
    const g = 1 - (GLOOM[weather] ?? 0);
    const k = Math.min(1, dt * 2);
    if (hemi.current) {
      hemi.current.color.lerp(new THREE.Color(L.sky), k);
      hemi.current.groundColor.lerp(new THREE.Color(L.ground), k);
      hemi.current.intensity += (L.hemi * g + flash.current * 3 - hemi.current.intensity) * Math.max(k, flash.current);
    }
    if (sun.current) {
      sun.current.color.lerp(new THREE.Color(L.sun), k);
      sun.current.intensity += (L.sunI * g - sun.current.intensity) * k;
      sun.current.position.lerp(new THREE.Vector3(...L.pos), k);
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#cfe9ff", "#5a4630", 1.4]} />
      <directionalLight
        ref={sun}
        position={[8, 14, 6]}
        intensity={2.2}
        color="#fff4dc"
        castShadow={!coarse}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-bias={-0.0008}
      />
    </>
  );
}

/** Warm light from the lantern beside the builder: it fades in after dark so the face stays readable. */
function FaceLight({ on }: { on: boolean }) {
  const light = useRef<THREE.PointLight>(null);
  useFrame((_, dt) => {
    const l = light.current;
    if (l) l.intensity += ((on ? 7 : 0) - l.intensity) * Math.min(1, dt * 2);
  });
  return <pointLight ref={light} position={[0.2, 1.9, 1.6]} intensity={0} distance={5} decay={2} color="#ffd9a6" />;
}

const ISLAND_MOBS: Record<Biome, MobKind[]> = {
  plains: ["sheep", "pig", "cow", "chicken", "chicken"],
  desert: ["rabbit", "rabbit", "rabbit", "chicken"],
  snowy: ["fox", "fox", "wolf", "rabbit"],
  cherry: ["bee", "bee", "sheep", "pig", "rabbit"],
};

function islandTerrain(map: IslandMap): Terrain {
  // trunks, the lamp post, open water and the island's edge are walls; everything else is a 1-block step
  const WALL = 99;
  const h = (x: number, z: number) => {
    const key = `${Math.round(x)},${Math.round(z)}`;
    if (map.blocked.has(key)) return WALL;
    const v = map.heights.get(key);
    return v === undefined ? WALL : v + 0.5;
  };
  return {
    ground: (x, z) => h(x, z),
    pick: (x, z) => {
      const near = map.walkable.filter(([a, b]) => Math.hypot(a - x, b - z) < 4.5);
      const pool = near.length ? near : map.walkable;
      const [a, b] = pool[Math.floor(Math.random() * pool.length)];
      return [a + (Math.random() - 0.5) * 0.4, b + (Math.random() - 0.5) * 0.4];
    },
  };
}

function World({ reduced, coarse }: { reduced: boolean; coarse: boolean }) {
  const tex = useBlockTextures();
  const world = useWorld();
  const started = world.entered;
  const particles = useRef<ParticleApi>(null);
  const character = useRef<CharacterApi>(null);
  const sway = useRef<THREE.Group>(null);
  const hero = useRef<THREE.Group>(null);
  const [spawnY, setSpawnY] = useState(1.5);
  const [map, setMap] = useState<IslandMap | null>(null);
  const [bubble, setBubble] = useState(false);
  const start = useRef<number | null>(null);
  const pokes = useRef(0);
  const biomeRef = useRef(world.biome);

  useEffect(() => {
    markReady();
  }, []);

  // a creeper blast shakes the island for a moment
  const shakeAt = useRef(-9);
  useEffect(() => onBoom(() => (shakeAt.current = performance.now() / 1000)), []);

  // a biome change rebuilds the island: restart the drop-in timeline
  useEffect(() => {
    if (biomeRef.current !== world.biome) {
      biomeRef.current = world.biome;
      start.current = null;
    }
  }, [world.biome]);

  useFrame(() => {
    if (started && start.current === null) start.current = performance.now() / 1000;
    const t = performance.now() / 1000;
    if (sway.current && !reduced) {
      sway.current.rotation.y = Math.sin(t * 0.12) * 0.28;
      sway.current.position.y = Math.sin(t * 0.8) * 0.12;
      const k = t - shakeAt.current;
      const amp = k < 0.45 ? (0.45 - k) * 0.7 : 0;
      sway.current.position.x = (Math.random() - 0.5) * amp;
      sway.current.position.z = (Math.random() - 0.5) * amp;
    }
    // the character drops in after the terrain has generated
    if (hero.current && start.current !== null) {
      const since = t - start.current;
      const p = reduced ? 1 : Math.min(1, Math.max(0, (since - 1.7) / 0.45));
      hero.current.visible = p > 0;
      hero.current.position.y = spawnY + (1 - p) * (1 - p) * 6;
      if (p >= 1 && !bubble && since > 2.3) setBubble(true);
    }
  });

  const onReady = useCallback((y: number, m: IslandMap) => {
    setSpawnY(y);
    setMap(m);
  }, []);

  const terrain = useMemo(() => (map ? islandTerrain(map) : null), [map]);
  // the builder standing at spawn is a solid body the animals walk around
  const playerBody = useMemo(() => [{ x: SPAWN.x, y: spawnY, z: SPAWN.z, r: 0.45, flying: false }], [spawnY]);
  const mobs = useMemo(() => {
    // a creeper roams every island (first, so phones keep it too)
    const list: MobKind[] = ["creeper", ...ISLAND_MOBS[world.biome]];
    return coarse ? list.slice(0, 3) : list;
  }, [world.biome, coarse]);
  const [mobsOn, setMobsOn] = useState(false);
  useEffect(() => {
    if (!started) return;
    const id = setTimeout(() => setMobsOn(true), reduced ? 0 : 2300);
    return () => {
      clearTimeout(id);
      setMobsOn(false);
    };
  }, [started, world.biome, reduced]);

  const dark = (world.time === "night" ? 0.6 : world.time === "sunset" ? 0.25 : 0) + (GLOOM[world.weather] ?? 0);

  return (
    <>
      <Sky time={world.time} weather={world.weather} lightning={world.lightning} coarse={coarse} />
      <HeartsProvider tex={tex}>
        <group ref={sway}>
          <Island
            key={`island-${world.biome}`}
            tex={tex}
            biome={world.biome}
            night={world.time === "night"}
            reduced={reduced}
            started={started}
            particles={particles}
            onReady={onReady}
          />
          <group ref={hero} position={[SPAWN.x, spawnY, SPAWN.z]} rotation={[0, 0.65, 0]} visible={false}>
            <Character
              ref={character}
              tex={tex}
              reduced={reduced}
              lookAtPointer={!coarse}
              onPoke={() => {
                pokes.current++;
                setBubble(true);
                if (pokes.current === 3) unlock("poke", { title: "Say hello", body: "Poke the builder three times", icon: "emerald_ore", kind: "task" });
              }}
            />
            <FaceLight on={world.time === "night"} />
            {bubble && (
              <Html position={[0, 2.75, 0]} center distanceFactor={12} zIndexRange={[20, 0]} style={{ pointerEvents: "none" }}>
                <div className="font-display whitespace-nowrap bg-black/70 px-3 py-1.5 text-[22px] leading-none text-white shadow-[0_0_0_3px_rgba(0,0,0,0.35)]">
                  Hi, I&apos;m {profile.name.split(" ")[0]}!
                </div>
              </Html>
            )}
          </group>
          {terrain && mobsOn && (
            <MobWorld statics={playerBody}>
            <group key={`mobs-${world.biome}`}>
              {mobs.map((k, i) => {
                const spot = map!.walkable[(i * 37 + 11) % map!.walkable.length];
                return <Mob key={`${k}-${i}`} kind={k} tex={tex} terrain={terrain} start={spot} flyHeight={1.8} ambient />;
              })}
            </group>
            </MobWorld>
          )}
          <Particles ref={particles} />
        </group>
        <EnderDragon tex={tex} reduced={reduced} particles={particles} />
      </HeartsProvider>
      <Clouds reduced={reduced} dark={Math.min(1, dark)} />
      {!reduced && world.weather === "clear" && (
        <Sparkles
          count={world.time === "night" ? 60 : 36}
          scale={[18, 8, 18]}
          position={[0, 4, 0]}
          size={world.time === "night" ? 4 : 3}
          speed={0.35}
          color={world.time === "night" ? "#b8ff7a" : "#fff3b0"}
          opacity={0.85}
        />
      )}
      {/* on touch screens a sideways swipe turns the island and an up-down swipe scrolls the page:
          the tilt range is narrow there, and .hero-canvas keeps vertical panning for the page */}
      <OrbitControls
        enableZoom={false}
        enablePan={false}
        enableDamping
        rotateSpeed={coarse ? 0.8 : 0.5}
        minPolarAngle={coarse ? 0.98 : 0.75}
        maxPolarAngle={coarse ? 1.18 : 1.3}
        target={[0, 0.5, 0]}
      />
      <Rig />
    </>
  );
}

export default function HeroScene() {
  const wrap = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [env] = useState(() =>
    typeof window === "undefined"
      ? { reduced: false, coarse: false }
      : {
          reduced: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          coarse: window.matchMedia("(pointer: coarse)").matches,
        },
  );

  // stop rendering once most of the hero has scrolled away. The page's shared 3D layer (the
  // About strip and character) is drawing by then, and two full-screen WebGL canvases at once
  // halved the frame rate there. A paused canvas keeps showing its last frame.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setVisible(e.intersectionRatio > 0.38), { threshold: [0, 0.4] });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={wrap} className="hero-canvas absolute inset-0" style={{ touchAction: "pan-y" }} data-lenis-prevent-horizontal>
      <Canvas
        shadows={env.coarse ? false : "percentage"}
        dpr={[1, env.coarse ? 1.5 : 1.75]}
        frameloop={visible ? "always" : "never"}
        camera={{ position: [20, 14.5, 20], fov: 34, near: 0.1, far: 200 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        style={{ touchAction: "pan-y" }}
        onCreated={({ gl }) => {
          // allow the browser to restore the context if it's ever dropped
          gl.domElement.addEventListener("webglcontextlost", (e) => e.preventDefault());
        }}
      >
        <Suspense fallback={null}>
          <World reduced={env.reduced} coarse={env.coarse} />
        </Suspense>
      </Canvas>
    </div>
  );
}
