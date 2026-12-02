"use client";
"use no memo";

// The big four's three bosses (the fourth, the charged creeper, lives with the mobs):
//  • the ender dragon circles the hero island's sky; poke it and it roars and dives past
//  • the warden sleeps under the deep dark of the Contact room and rises if you make too much noise
//  • the wither is summoned at bedrock by building its altar, and can be fought for a nether star

import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { pokeAltar, setAltarPhase, useAltar } from "@/lib/altar";
import { unlock } from "@/lib/game";
import { haptic } from "@/lib/haptics";
import { panAt, play } from "@/lib/sound";
import type { ParticleApi } from "./Island";
import { Box, faced, L, type Tex } from "./mobs";

const pointer = (on: boolean) => () =>
  (document.body.style.cursor = on ? "pointer" : "");
const hitbox = new THREE.MeshBasicMaterial({
  transparent: true,
  opacity: 0,
  depthWrite: false,
});

/* ───────────────────────── the ender dragon ───────────────────────── */

/**
 * A long black dragon with purple eyes, gliding in a wide loop around the island: behind it,
 * then sweeping past its side. Poke it and it roars, flaps hard and dives past, then climbs back.
 */
export function EnderDragon({
  tex,
  reduced,
  particles,
}: {
  tex: Tex;
  reduced: boolean;
  particles: React.RefObject<ParticleApi | null>;
}) {
  const root = useRef<THREE.Group>(null);
  const wingL = useRef<THREE.Group>(null);
  const wingR = useRef<THREE.Group>(null);
  const neck = useRef<(THREE.Group | null)[]>([]);
  const tail = useRef<(THREE.Group | null)[]>([]);
  const jaw = useRef<THREE.Mesh>(null);
  const st = useRef({
    theta: Math.PI * 0.85,
    swoopAt: -99,
    lastBeat: 0,
    prevSin: 0,
  });
  const m = useMemo(() => {
    // a faint purple sheen keeps a black dragon readable against a night sky
    const scale = L(tex.mob_dragon, undefined, {
      emissive: "#2a1844",
      emissiveIntensity: 0.55,
    });
    return {
      scale,
      head: faced(
        L(tex.mob_dragon_face, undefined, {
          emissive: "#2a1844",
          emissiveIntensity: 0.55,
        }),
        scale,
      ),
      spike: L(undefined, "#3b3546"),
      eye: new THREE.MeshBasicMaterial({ color: "#d27bff", toneMapped: false }),
      membrane: L(undefined, "#3a3048", {
        side: THREE.DoubleSide,
        emissive: "#1e1230",
        emissiveIntensity: 0.6,
      }),
    };
  }, [tex]);
  const v = useMemo(() => new THREE.Vector3(), []);
  // the dragon flies in the sky, not on the island: dragging the island to look around turns the
  // camera, so the dragon is kept where it would be from the camera's resting point of view
  const size = useThree((st3) => st3.size);
  const rest = useRef<THREE.Matrix4 | null>(null);
  useEffect(() => {
    rest.current = null; // a resize reframes the camera: take its new resting pose
  }, [size.width, size.height]);
  const pose = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), one: new THREE.Vector3(1, 1, 1), p: new THREE.Vector3() }), []);

  useFrame(({ camera }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = st.current;
    const g = root.current;
    if (!g) return;
    const now = performance.now() / 1000;
    const sw = now - s.swoopAt;
    const swoop = sw < 3.2 ? Math.sin((sw / 3.2) * Math.PI) : 0;
    s.theta += dt * (reduced ? 0.04 : 0.15) * (1 + swoop * 1.6);
    // an oval around the island, high above it: it passes behind, then sweeps by in front
    const a = 12,
      b = 9;
    const x = Math.cos(s.theta) * a;
    const z = Math.sin(s.theta) * b;
    const y = 7.5 + Math.sin(s.theta * 2) * 1.2 - swoop * 3.5;
    camera.updateMatrixWorld();
    rest.current ??= camera.matrixWorld.clone().invert();
    pose.p.set(x, y, z);
    pose.q.setFromEuler(pose.e.set(swoop * 0.35, Math.atan2(-Math.sin(s.theta) * a, Math.cos(s.theta) * b), -0.32));
    g.matrixAutoUpdate = false;
    g.matrix.multiplyMatrices(camera.matrixWorld, rest.current).multiply(pose.m.compose(pose.p, pose.q, pose.one));
    g.matrixWorldNeedsUpdate = true;
    // wings: slow strong beats while gliding, fast ones while diving
    const f = now * (swoop ? 7 : 2.6);
    const beat = reduced ? 0.15 : Math.sin(f) * 0.75;
    if (wingL.current) wingL.current.rotation.z = beat;
    if (wingR.current) wingR.current.rotation.z = -beat;
    neck.current.forEach(
      (n, i) => n && (n.rotation.y = Math.sin(now * 1.3 + i * 0.7) * 0.12),
    );
    tail.current.forEach(
      (n, i) => n && (n.rotation.y = Math.sin(now * 1.6 - i * 0.6) * 0.18),
    );
    if (jaw.current) jaw.current.rotation.x = swoop > 0.2 ? 0.45 : 0.05;
    // a heavy wing beat you can hear when it passes close, panned to where it is
    const sn = Math.sin(f);
    if (!reduced && s.prevSin > 0 && sn <= 0 && now - s.lastBeat > 1.2) {
      v.setFromMatrixPosition(g.matrix);
      const d = camera.position.distanceTo(v);
      if (d < 34) {
        s.lastBeat = now;
        v.project(camera);
        play("wing", { x: v.x, intensity: Math.min(0.8, (34 - d) / 14) });
      }
    }
    s.prevSin = sn;
  });

  const poke = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const s = st.current;
    const now = performance.now() / 1000;
    if (now - s.swoopAt < 3.2) return;
    s.swoopAt = now;
    play("dragon", { x: panAt(e.nativeEvent.clientX) });
    haptic("heavy");
    particles.current?.burst(e.point.clone(), ["#c86bff", "#7a2fc4", "#1d1924"]);
    unlock("dragon", {
      title: "Free the End",
      body: "Wake the ender dragon",
      icon: "amethyst_ore",
      kind: "challenge",
    });
  };

  const tails = [0.42, 0.36, 0.3, 0.25, 0.2, 0.16];
  return (
    <group
      ref={root}
      onClick={poke}
      onPointerOver={pointer(true)}
      onPointerOut={pointer(false)}
    >
      {/* a generous invisible target, so it's easy to tap even far away */}
      <mesh material={hitbox}>
        <boxGeometry args={[8, 2.4, 9]} />
      </mesh>
      <Box s={[1.4, 1.1, 2.8]} m={m.scale} />
      {[-0.9, 0, 0.9].map((zz) => (
        <Box key={zz} s={[0.16, 0.4, 0.34]} p={[0, 0.72, zz]} m={m.spike} />
      ))}
      {/* legs tucked under */}
      {[-0.45, 0.45].map((xx) => (
        <Box key={xx} s={[0.3, 0.45, 0.4]} p={[xx, -0.68, -0.6]} m={m.scale} />
      ))}
      {/* the neck, each segment hanging off the last, ending in the head */}
      <group position={[0, 0.2, 1.4]}>
        <group ref={(g) => void (neck.current[0] = g)}>
          <Box s={[0.62, 0.62, 0.75]} p={[0, 0, 0.35]} m={m.scale} />
          <group
            position={[0, 0.05, 0.72]}
            ref={(g) => void (neck.current[1] = g)}
          >
            <Box s={[0.56, 0.56, 0.72]} p={[0, 0, 0.35]} m={m.scale} />
            <group
              position={[0, 0.05, 0.7]}
              ref={(g) => void (neck.current[2] = g)}
            >
              <Box s={[0.5, 0.5, 0.7]} p={[0, 0, 0.35]} m={m.scale} />
              <group position={[0, 0.1, 0.8]}>
                <Box s={[0.95, 0.72, 1.05]} p={[0, 0, 0.45]} m={m.head} />
                <Box s={[0.7, 0.42, 0.75]} p={[0, -0.08, 1.3]} m={m.scale} />
                <mesh ref={jaw} position={[0, -0.36, 0.95]} material={m.scale}>
                  <boxGeometry args={[0.62, 0.14, 0.8]} />
                </mesh>
                {[-1, 1].map((sd) => (
                  <Box
                    key={sd}
                    s={[0.06, 0.12, 0.3]}
                    p={[sd * 0.49, 0.12, 0.55]}
                    m={m.eye}
                  />
                ))}
                {[-0.28, 0.28].map((xx) => (
                  <Box
                    key={xx}
                    s={[0.12, 0.32, 0.12]}
                    p={[xx, 0.5, 0.2]}
                    m={m.spike}
                  />
                ))}
              </group>
            </group>
          </group>
        </group>
      </group>
      {/* the tail, tapering */}
      <group position={[0, 0.1, -1.4]}>
        {tails.reduce<React.ReactNode>(
          (inner, w, i) => (
            <group
              key={i}
              position={[0, 0, i === 0 ? 0 : -0.62]}
              ref={(g) => void (tail.current[tails.length - 1 - i] = g)}
            >
              <Box s={[w * 1.6, w * 1.6, 0.62]} p={[0, 0, -0.31]} m={m.scale} />
              {inner}
            </group>
          ),
          null,
        )}
      </group>
      {/* wings: a bony arm with a leathery membrane trailing behind */}
      {[-1, 1].map((sd) => (
        <group
          key={sd}
          ref={sd < 0 ? wingL : wingR}
          position={[sd * 0.68, 0.42, 0.3]}
        >
          <Box s={[3.6, 0.16, 0.24]} p={[sd * 1.8, 0, 0]} m={m.scale} />
          <Box
            s={[3.5, 0.04, 2.1]}
            p={[sd * 1.8, -0.02, -1.08]}
            m={m.membrane}
          />
          {[1.1, 2.3].map((xx) => (
            <Box
              key={xx}
              s={[0.1, 0.08, 2.0]}
              p={[sd * xx, 0.02, -1.0]}
              m={m.scale}
            />
          ))}
        </group>
      ))}
    </group>
  );
}

/* ───────────────────────── the warden ───────────────────────── */

/** where on the strip (in world x) a screen point falls, clamped to the walkable part */
function stripX(sel: string, clientX: number, width: number, half: number) {
  const r = document.querySelector(sel)?.getBoundingClientRect();
  if (!r || !r.width) return 0;
  return Math.max(-half, Math.min(half, ((clientX - r.left) / r.width - 0.5) * width));
}

/**
 * The deep dark of the Contact room. The warden is blind and hunts by vibration, like in the game:
 * every click, tap and keystroke here is a vibration the sculk sensors catch. Enough noise and the
 * shrieker screams and the warden digs up right where the noise was. Once up, it lumbers toward
 * each new vibration (tap on the left and it turns and walks left; type in the form and it heads
 * for the form), stops and sniffs, and sinks back after ten quiet seconds. Poke it: it turns to
 * face you, charges its chest and lets out a sonic boom.
 */
export function Warden({ tex, width, particles }: { tex: Tex; width: number; particles: React.RefObject<ParticleApi | null> }) {
  const half = Math.max(3, width / 2 - 1);
  const spots = useMemo(() => ({ sensors: [-0.78 * half, 0.12 * half], shrieker: -0.42 * half }), [half]);
  const body = useRef<THREE.Group>(null);
  const turn = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const arms = useRef<(THREE.Group | null)[]>([]);
  const ring = useRef<THREE.Mesh>(null);
  const st = useRef({
    level: 0,
    lastVib: 0,
    phase: "down" as "down" | "rising" | "up" | "sinking",
    phaseAt: 0,
    sensorAt: [-9, -9],
    shriekAt: -9,
    boomAt: -9,
    x: 0.5 * half,
    target: 0.5 * half,
    yaw: 0,
    step: 0,
    prevStep: 0,
  });
  const m = useMemo(() => {
    const skin = L(tex.mob_warden);
    return {
      skin,
      head: faced(L(tex.mob_warden_face), skin),
      glow: new THREE.MeshBasicMaterial({ color: "#3ff2ea", toneMapped: false }),
      souls: new THREE.MeshBasicMaterial({ color: "#5af7ef", toneMapped: false }),
      sculk: L(tex.sculk),
      bone: L(undefined, "#d9d2b5"),
      tendril: [new THREE.MeshBasicMaterial({ color: "#0e5a5a", toneMapped: false }), new THREE.MeshBasicMaterial({ color: "#0e5a5a", toneMapped: false })],
      cry: new THREE.MeshBasicMaterial({ color: "#0e5a5a", toneMapped: false }),
      wave: new THREE.MeshBasicMaterial({ color: "#5af7ef", transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    };
  }, [tex]);
  const dim = useMemo(() => new THREE.Color("#0e5a5a"), []);
  const lit = useMemo(() => new THREE.Color("#8ffcff"), []);

  // the room listens: clicks, taps and keys while the Contact section is on screen
  useEffect(() => {
    const vibrate = (e: Event) => {
      // only noise made inside the room counts: a tap on the wither strip below (still on screen
      // with the bottom of Contact on a phone) is not the warden's business
      const room = document.getElementById("contact");
      const source = e instanceof PointerEvent ? e.target : document.activeElement;
      if (!room || !(source instanceof Node) || !room.contains(source)) return;
      // where the vibration came from: the pointer, or the field being typed in
      let cx = innerWidth / 2;
      if (e instanceof PointerEvent) cx = e.clientX;
      else if (document.activeElement && document.activeElement !== document.body) {
        const r = document.activeElement.getBoundingClientRect();
        cx = r.left + r.width / 2;
      }
      const s = st.current;
      const now = performance.now() / 1000;
      const x = stripX("#contact [role=img]", cx, width, half);
      s.level += 1;
      s.lastVib = now;
      // the nearest sensor catches it
      const i = Math.abs(spots.sensors[0] - x) < Math.abs(spots.sensors[1] - x) ? 0 : 1;
      s.sensorAt[i] = now;
      play("sculk", { x: x / half, intensity: 0.7 });
      if (s.phase === "up" || s.phase === "rising") s.target = x;
      if (s.phase === "down" && s.level >= 5) {
        // it comes up where the noise was
        s.phase = "rising";
        s.phaseAt = now + 1.1;
        s.shriekAt = now;
        s.x = s.target = x;
        play("shriek", { x: spots.shrieker / half });
        play("emerge", { x: x / half, delay: 1.1 });
      }
    };
    addEventListener("pointerdown", vibrate);
    addEventListener("keydown", vibrate);
    return () => {
      removeEventListener("pointerdown", vibrate);
      removeEventListener("keydown", vibrate);
    };
  }, [width, half, spots]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = st.current;
    const now = performance.now() / 1000;
    // a few quiet seconds and the noise is forgotten; ten and it leaves
    if (now - s.lastVib > 3) s.level = 0;
    if (s.phase === "up" && now - s.lastVib > 10) {
      s.phase = "sinking";
      s.phaseAt = now;
      play("emerge", { x: s.x / half, intensity: 0.6 });
    }
    s.sensorAt.forEach((at, i) => m.tendril[i].color.copy(dim).lerp(lit, Math.max(0, 1 - (now - at) / 0.6)));
    m.cry.color.copy(dim).lerp(lit, Math.max(0, 1 - (now - s.shriekAt) / 1.4));

    let y = -3.4;
    let shake = 0;
    if (s.phase === "rising") {
      const p = Math.min(1, Math.max(0, (now - s.phaseAt) / 2.6));
      y = -3.4 + p * 3.4;
      shake = p > 0 && p < 1 ? 0.06 : 0;
      if (Math.random() < 0.3 && p > 0 && p < 1) particles.current?.burst(new THREE.Vector3(s.x + (Math.random() - 0.5), 0.1, 0.2), ["#0b2430", "#1fc7c7", "#2a2a33"]);
      if (p >= 1) s.phase = "up";
    } else if (s.phase === "up") y = 0;
    else if (s.phase === "sinking") {
      const p = Math.min(1, (now - s.phaseAt) / 2.2);
      y = -p * 3.4;
      shake = 0.05;
      if (p >= 1) s.phase = "down";
    }

    // walking toward the last vibration: slow, heavy steps
    const booming = now - s.boomAt < 1.1;
    const dx = s.target - s.x;
    const walking = s.phase === "up" && !booming && Math.abs(dx) > 0.25;
    if (walking) {
      s.x += Math.sign(dx) * Math.min(Math.abs(dx), 1.1 * dt);
      s.step += dt * 5.2;
      const sn = Math.sin(s.step);
      if (Math.sign(sn) !== Math.sign(s.prevStep)) play("land", { x: s.x / half, intensity: 0.5, pitch: 0.55 });
      s.prevStep = sn;
    } else s.step *= 0.9;
    // it turns to walk, and faces the front when it stops, sniffs or booms
    // turned enough to read as walking that way, while its glowing chest stays in view
    const wantYaw = walking ? Math.sign(dx) * 0.9 : 0;
    s.yaw += (wantYaw - s.yaw) * Math.min(1, dt * 6);

    if (body.current) {
      body.current.position.set(s.x + (shake ? (Math.random() - 0.5) * shake : 0), y + (walking ? Math.abs(Math.sin(s.step)) * 0.06 : 0), -0.55);
      body.current.visible = y > -3.3;
    }
    if (turn.current) turn.current.rotation.y = s.yaw;
    const swing = walking ? Math.sin(s.step) * 0.5 : 0;
    legs.current.forEach((l, i) => l && (l.rotation.x = i ? -swing : swing));
    arms.current.forEach((a, i) => a && (a.rotation.x = i ? swing * 0.8 : -swing * 0.8));
    // blind, it sniffs the air when it stands still; the souls in its chest beat
    if (head.current) head.current.rotation.x = walking ? 0.08 : Math.sin(now * 2.2) * 0.14 - 0.05;
    const charge = booming ? Math.min(1, (now - s.boomAt) / 0.55) : 0;
    const beat = Math.max(charge, 0.5 + 0.5 * Math.max(0, Math.sin(now * 5.5)) ** 6);
    m.souls.color.setRGB(0.15 + beat * 0.35, 0.55 + beat * 0.45, 0.6 + beat * 0.4);
    m.glow.color.setRGB(0.12 + beat * 0.2, 0.6 + beat * 0.35, 0.6 + beat * 0.35);
    // the sonic boom: a round ring that blasts out of its chest
    const bt = now - s.boomAt;
    if (ring.current) {
      ring.current.visible = bt < 1.2;
      const k = Math.max(0, bt - 0.55);
      ring.current.scale.setScalar(Math.min(4.5, 0.3 + k * 9));
      m.wave.opacity = bt < 0.55 ? 0 : Math.max(0, 1 - k * 1.6);
    }
  });

  const poke = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const s = st.current;
    const now = performance.now() / 1000;
    if (s.phase !== "up" || now - s.boomAt < 1.5) return;
    s.boomAt = now;
    s.target = s.x;
    play("sonic", { x: panAt(e.nativeEvent.clientX) });
    haptic("heavy");
    unlock("warden", { title: "Too loud", body: "Wake the warden in the deep dark", icon: "deep_diamond_ore", kind: "challenge" });
  };

  return (
    <>
      {/* sculk sensors: they light up when they catch a vibration */}
      {spots.sensors.map((x, i) => (
        <group key={i} position={[x, 0, 0.2]}>
          <Box s={[0.9, 0.45, 0.9]} p={[0, 0.22, 0]} m={m.sculk} />
          {[-0.2, 0.2].map((tx) => (
            <Box key={tx} s={[0.08, 0.42, 0.08]} p={[tx, 0.66, 0]} m={m.tendril[i]} />
          ))}
        </group>
      ))}
      {/* the shrieker: a bony jaw on a sculk block */}
      <group position={[spots.shrieker, 0, 0.2]}>
        <Box s={[0.9, 0.45, 0.9]} p={[0, 0.22, 0]} m={m.sculk} />
        <Box s={[0.5, 0.05, 0.5]} p={[0, 0.48, 0]} m={m.cry} />
        {[-0.32, 0.32].map((tx) => (
          <Box key={tx} s={[0.14, 0.3, 0.8]} p={[tx, 0.6, 0]} m={m.bone} />
        ))}
      </group>
      {/* the warden, about three blocks tall */}
      <group ref={body} onClick={poke} onPointerOver={pointer(true)} onPointerOut={pointer(false)} visible={false}>
        <group ref={turn}>
          {[-0.32, 0.32].map((x, i) => (
            <group key={x} ref={(g) => void (legs.current[i] = g)} position={[x, 0.95, 0]}>
              <Box s={[0.46, 0.95, 0.46]} p={[0, -0.47, 0]} m={m.skin} />
            </group>
          ))}
          <Box s={[1.34, 1.15, 0.8]} p={[0, 1.5, 0]} m={m.skin} />
          {/* the souls glowing through its chest */}
          {[
            [-0.3, 1.7],
            [0.12, 1.45],
            [0.34, 1.78],
          ].map(([x, y], i) => (
            <Box key={i} s={[0.18, 0.18, 0.04]} p={[x, y, 0.41]} m={m.souls} />
          ))}
          {[-0.9, 0.9].map((x, i) => (
            <group key={x} ref={(g) => void (arms.current[i] = g)} position={[x, 1.95, 0]}>
              <Box s={[0.44, 1.35, 0.44]} p={[0, -0.68, 0]} m={m.skin} />
            </group>
          ))}
          <group ref={head} position={[0, 2.08, 0]}>
            <Box s={[1.0, 0.82, 0.8]} p={[0, 0.41, 0]} m={m.head} />
            {/* the antlers it senses with, glowing */}
            {[-1, 1].map((sd) => (
              <Box key={sd} s={[0.5, 0.42, 0.1]} p={[sd * 0.68, 0.72, 0]} r={[0, 0, sd * 0.35]} m={m.glow} />
            ))}
          </group>
        </group>
        <mesh ref={ring} position={[0, 1.55, 0.9]} material={m.wave} visible={false} raycast={() => null}>
          <ringGeometry args={[0.3, 0.6, 32]} />
        </mesh>
      </group>
    </>
  );
}

/* ───────────────────────── the wither ───────────────────────── */

type WitherPhase = "build" | "charging" | "fight" | "dying" | "star" | "gone";
type Skull = { live: boolean; x: number; y: number; vx: number; vy: number; blue: boolean; age: number; smoke: number };

// where its three heads sit on the body (x, y)
const HEADS: [number, number][] = [
  [0, 2.15],
  [-0.95, 1.85],
  [0.95, 1.85],
];
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/**
 * At bedrock: a T of soul sand with three empty skull spots. Place the skulls (tap the altar three
 * times) and the wither forms, charging blue, then bursts free and hunts your cursor (on a phone,
 * the last spot you tapped). It flies on a spring: it closes in to a little above and to one side
 * of you, holds its ground when you come at it, and now and then swoops over to your other side. Its three heads track you, and it fires
 * wither skulls along the line from a head to you. Skulls fly straight, like the real ones, and
 * burst where they land, scorching the ground, or on you if you stay put. Every shot kicks it
 * back a little. Hit it and it is knocked away; after two hits it fires all three heads at once.
 * Three hits bring it down, and the nether star drops, bounces and floats until you take it.
 */
export function Wither({ tex, width, particles }: { tex: Tex; width: number; particles: React.RefObject<ParticleApi | null> }) {
  const half = Math.max(3, width / 2 - 1);
  const x0 = 0.5; // the altar stands in the middle, clear of the lava at both ends
  const [phase, setPhase] = useState<WitherPhase>("build");
  // skulls are earned by answering the altar's questions (the panel above the strip)
  const { skulls } = useAltar();
  const st = useRef({
    at: 0,
    hits: 0,
    hurtAt: -9,
    x: x0,
    y: 0.8,
    vx: 0,
    vy: 0,
    side: 1,
    swoopAt: 0,
    swoopUntil: 0,
    shotAt: 0,
    head: 0,
    kick: [0, 0, 0],
    // the pointer, in page pixels, and when it was last over the strip
    cx: 0,
    cy: 0,
    seen: -9,
    touch: false,
    aim: new THREE.Vector3(),
    hasAim: false,
    star: { x: x0, y: 1, vy: 0, rest: false, restAt: 0 },
    mark: 0,
  });
  const shots = useRef<Skull[]>(Array.from({ length: 6 }, () => ({ live: false, x: 0, y: 0, vx: 0, vy: 0, blue: false, age: 0, smoke: 0 })));
  const shotMesh = useRef<(THREE.Mesh | null)[]>([]);
  const marks = useRef<(THREE.Mesh | null)[]>([]);
  const markAge = useRef([9, 9, 9, 9, 9]);
  const boss = useRef<THREE.Group>(null);
  const heads = useRef<(THREE.Group | null)[]>([]);
  const star = useRef<THREE.Group>(null);
  const ghost = useRef<THREE.MeshBasicMaterial>(null);
  const ray = useMemo(
    () => ({ r: new THREE.Raycaster(), plane: new THREE.Plane(new THREE.Vector3(0, 0, 1), -0.1), ndc: new THREE.Vector2(), hit: new THREE.Vector3() }),
    [],
  );
  const m = useMemo(() => {
    // a little neutral light of its own, so it reads as grey bone even under the night's blue light
    const bone = L(tex.mob_wither, undefined, { emissive: "#ffffff", emissiveIntensity: 0.12 });
    return {
      bone,
      head: faced(L(tex.mob_wither_face, undefined, { emissive: "#ffffff", emissiveIntensity: 0.12 }), bone),
      sand: L(tex.soul_sand),
      skull: faced(L(tex.mob_wither_face), L(tex.mob_wither)),
      // the rarer blue skull: slower, and a bigger blast
      blue: faced(L(tex.mob_wither_face, "#9fd0ff", { emissive: "#4fa8ff", emissiveIntensity: 0.7 }), L(tex.mob_wither, "#9fd0ff", { emissive: "#4fa8ff", emissiveIntensity: 0.5 })),
      star: new THREE.MeshBasicMaterial({ color: "#fffbe6", toneMapped: false }),
      scorch: Array.from({ length: 5 }, () => new THREE.MeshBasicMaterial({ color: "#0d0a0a", transparent: true, opacity: 0, depthWrite: false })),
    };
  }, [tex]);

  // follow the pointer while it is over the strip; a tap (phones) counts for three seconds
  useEffect(() => {
    const track = (e: PointerEvent) => {
      const r = document.querySelector("#bedrock [role=img]")?.getBoundingClientRect();
      const s = st.current;
      const inside = !!r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (inside) Object.assign(s, { cx: e.clientX, cy: e.clientY, seen: performance.now() / 1000, touch: e.pointerType !== "mouse" });
      else if (e.pointerType === "mouse") s.seen = -9;
    };
    addEventListener("pointermove", track);
    addEventListener("pointerdown", track);
    return () => {
      removeEventListener("pointermove", track);
      removeEventListener("pointerdown", track);
    };
  }, []);

  const go = (p: WitherPhase) => {
    st.current.at = performance.now() / 1000;
    setPhase(p);
    setAltarPhase(p);
  };
  // each right answer sets a skull on the altar (checked each frame below); the third wakes it
  const seenSkulls = useRef(0);

  useFrame(({ camera }, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const s = st.current;
    const now = performance.now() / 1000;
    if (phase === "build" && skulls !== seenSkulls.current) {
      if (skulls > seenSkulls.current) {
        play("thud", { x: x0 / half, pitch: 0.8 });
        haptic("tap");
        particles.current?.burst(new THREE.Vector3(x0 + (skulls - 2), 2.4, 0.4), ["#2a1d14", "#4a3a2c"]);
        if (skulls === 3) {
          s.hits = 0;
          play("emerge", { x: x0 / half, intensity: 0.7 });
          go("charging");
        }
      }
      seenSkulls.current = skulls;
    }
    const since = now - s.at;
    if (ghost.current) ghost.current.opacity = 0.18 + Math.sin(now * 4) * 0.12;
    const b = boss.current;
    // a point on the page, as a spot in the strip's world (the plane everything stands in)
    const toWorld = (nx: number, ny: number) => {
      ray.r.setFromCamera(ray.ndc.set(nx, ny), camera);
      return ray.r.ray.intersectPlane(ray.plane, ray.hit);
    };
    // the strip is a closed box: its ceiling and side walls, measured from what the camera shows
    const ceil = toWorld(0, 1)?.y ?? 5;
    const wall = Math.min(half + 1, toWorld(1, 0)?.x ?? half + 1);
    // blue flashes while it forms or dies; otherwise just enough neutral light to read as bone
    const glow = (k: number) => {
      const face = m.head[4] as THREE.MeshLambertMaterial;
      const c = k > 0.2 ? "#6fb7ff" : "#ffffff";
      m.bone.emissive.set(c);
      face.emissive.set(c);
      m.bone.emissiveIntensity = k;
      face.emissiveIntensity = k;
    };
    const blast = (x: number, y: number, blue: boolean, onYou: boolean) => {
      particles.current?.burst(new THREE.Vector3(x, y, 0.4), blue ? ["#4fa8ff", "#1d1d1d", "#ffffff"] : ["#1d1d1d", "#3a3a3a", "#8a6a4a"]);
      play("explode", { x: x / half, intensity: blue ? 0.5 : 0.32, pitch: blue ? 1.1 : 1.45 });
      haptic(onYou ? "heavy" : "tap");
    };

    if (phase === "charging" && b) {
      // forming at the altar: growing, flashing blue, then bursting free
      const p = Math.min(1, since / 2.2);
      b.position.set(x0, 0.4, 0);
      b.scale.setScalar(0.35 + p * 0.65);
      glow(Math.floor(since * 8) % 2 ? 1.2 : 0.4);
      if (p >= 1) {
        play("wither", { x: x0 / half });
        haptic("heavy");
        particles.current?.burst(new THREE.Vector3(x0, 1.4, 0.4), ["#1d1d1d", "#6fb7ff", "#ffffff"]);
        glow(0.12);
        Object.assign(s, { x: x0, y: 0.4, vx: 0, vy: 3, swoopAt: now + 6, swoopUntil: 0, shotAt: now + 1.4 });
        go("fight");
      }
    }

    if (phase === "fight" && b) {
      // its body must stay whole inside the box: shoulders reach 1.15 to each side, and the heads
      // reach 2.5 up, plus the hover bob, the firing jolt and a little air
      const lim = Math.max(1, wall - 1.45);
      const minY = 0.5,
        maxY = Math.max(minY, ceil - 2.95);
      // the target: your pointer, while it is over the strip (a tap counts for three seconds)
      s.hasAim = false;
      if (s.seen > 0 && (!s.touch || now - s.seen < 3)) {
        const r = document.querySelector("#bedrock [role=img]")?.getBoundingClientRect();
        const w = r && toWorld(((s.cx - r.left) / r.width) * 2 - 1, -((s.cy - r.top) / r.height) * 2 + 1);
        if (w) {
          s.aim.copy(w);
          s.hasAim = true;
        }
      }
      // where it wants to be: a little above you and to one side; every few seconds it swoops
      // up and over to your other side. With no one to hunt it patrols the strip.
      let wx: number, wy: number;
      if (s.hasAim) {
        if (now > s.swoopAt) {
          s.side = -s.side;
          s.swoopUntil = now + 1.3;
          s.swoopAt = now + 6 + Math.random() * 3;
        }
        if (Math.abs(s.aim.x + s.side * 2.6) > lim) s.side = -s.side; // no room on that side
        // it closes in when you are far, but holds its ground when you come at it, like the real
        // one; its swoops are how it dodges
        const close = Math.abs(s.aim.x - s.x) < 3.2;
        wx = close && now >= s.swoopUntil ? s.x : clamp(s.aim.x + s.side * 2.6, -lim, lim);
        wy = now < s.swoopUntil ? maxY : clamp(s.aim.y + 0.8, minY, maxY);
      } else {
        wx = x0 + Math.sin(now * 0.4) * Math.max(0, lim - 1);
        wy = (minY + maxY) / 2 + Math.sin(now * 0.9) * 0.3;
      }
      // a damped spring pulls it there, so it accelerates, overshoots a touch and settles
      s.vx += ((wx - s.x) * 7 - s.vx * 4.6) * dt;
      s.vy += ((wy - s.y) * 7 - s.vy * 4.6) * dt;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > 7) {
        s.vx *= 7 / speed;
        s.vy *= 7 / speed;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      // it hits the walls and ceiling of the box and bounces off them (a knock into the ceiling
      // sends it back down) instead of sliding out of view
      if (s.x < -lim || s.x > lim) {
        s.x = clamp(s.x, -lim, lim);
        s.vx = -s.vx * 0.3;
      }
      if (s.y > maxY || s.y < 0.3) {
        s.y = clamp(s.y, 0.3, maxY);
        s.vy = -s.vy * 0.3;
      }
      b.position.set(s.x, s.y + Math.sin(now * 1.6) * 0.1, 0);
      b.scale.setScalar(1);
      // banks into its flight, and the body turns toward you
      b.rotation.z = clamp(-s.vx * 0.07, -0.35, 0.35);
      b.rotation.y = clamp((s.hasAim ? s.aim.x - s.x : s.vx) * 0.22, -0.55, 0.55);
      m.bone.color.set(now - s.hurtAt < 0.25 ? "#ff6a6a" : "#ffffff");
      // each head looks along its own line to you, and jolts when it fires
      heads.current.forEach((h, i) => {
        if (!h) return;
        const tx = s.hasAim ? s.aim.x - (s.x + HEADS[i][0]) : 0;
        const ty = s.hasAim ? s.aim.y - (s.y + HEADS[i][1]) : 0;
        const yaw = s.hasAim ? clamp(Math.atan2(tx, 2.5) - b.rotation.y, -0.9, 0.9) : (i - 1) * 0.15;
        const pitch = s.hasAim ? clamp(-Math.atan2(ty, Math.abs(tx) + 1), -0.7, 0.7) : 0;
        h.rotation.y += (yaw - h.rotation.y) * Math.min(1, dt * 10);
        h.rotation.x += (pitch - h.rotation.x) * Math.min(1, dt * 10);
        s.kick[i] = Math.max(0, s.kick[i] - dt * 5);
        h.scale.setScalar(1 + s.kick[i] * 0.2);
      });
      // fire: one head at a time; after two hits, all three at once
      if (s.hasAim && now > s.shotAt) {
        const angry = s.hits >= 2;
        s.shotAt = now + (angry ? 1.1 : 1.6) + Math.random() * 0.7;
        for (const i of angry ? [0, 1, 2] : [s.head++ % 3]) {
          const ox = s.x + HEADS[i][0],
            oy = s.y + HEADS[i][1];
          const dx = s.aim.x - ox,
            dy = s.aim.y - oy;
          const d = Math.hypot(dx, dy);
          const free = shots.current.find((k) => !k.live);
          if (d < 1 || !free) continue; // too close to aim at
          const blue = !angry && Math.random() < 0.15;
          const v = blue ? 4 : 8;
          Object.assign(free, { live: true, x: ox, y: oy, vx: (dx / d) * v, vy: (dy / d) * v, blue, age: 0, smoke: 0 });
          // recoil
          s.vx -= (dx / d) * 0.8;
          s.vy -= (dy / d) * 0.8;
          s.kick[i] = 1;
          play("whoosh", { x: ox / half, intensity: 0.45, pitch: blue ? 0.5 : 0.75 });
        }
      }
    }

    // the skulls: straight lines, no gravity; they burst on the ground, or on you
    shots.current.forEach((sh, i) => {
      const mesh = shotMesh.current[i];
      if (!mesh) return;
      if (!sh.live || phase !== "fight") {
        sh.live = false;
        mesh.visible = false;
        return;
      }
      sh.age += dt;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      mesh.visible = true;
      mesh.material = sh.blue ? m.blue : m.skull;
      mesh.position.set(sh.x, sh.y, 0);
      mesh.rotation.set(sh.age * 8, sh.age * 5, 0);
      sh.smoke -= dt;
      if (sh.smoke <= 0) {
        sh.smoke = 0.07;
        particles.current?.burst(new THREE.Vector3(sh.x, sh.y, 0.4), sh.blue ? ["#4fa8ff", "#2a2a2a"] : ["#2a2a2a", "#555555"]);
      }
      const onYou = s.hasAim && Math.hypot(sh.x - s.aim.x, sh.y - s.aim.y) < 0.35;
      if (onYou) {
        sh.live = false;
        blast(sh.x, sh.y, sh.blue, true);
      } else if (sh.y <= 0.15) {
        sh.live = false;
        blast(sh.x, 0.2, sh.blue, false);
        // a scorch mark where it landed, fading over a few seconds
        const k = s.mark++ % marks.current.length;
        const mk = marks.current[k];
        if (mk) {
          mk.position.set(sh.x, 0.015, 0);
          mk.scale.setScalar(sh.blue ? 1.5 : 1);
          markAge.current[k] = 0;
        }
      } else if (sh.y > ceil - 0.25 || Math.abs(sh.x) > wall - 0.25) {
        // skulls burst on the walls and ceiling of the box too: nothing leaves it
        sh.live = false;
        blast(clamp(sh.x, -wall + 0.3, wall - 0.3), Math.min(sh.y, ceil - 0.3), sh.blue, false);
      } else if (sh.age > 4) sh.live = false;
    });
    marks.current.forEach((mk, k) => {
      markAge.current[k] += dt;
      m.scorch[k].opacity = Math.max(0, 0.7 * (1 - markAge.current[k] / 6));
      if (mk) mk.visible = markAge.current[k] < 6;
    });

    if (phase === "dying" && b) {
      const p = Math.min(1, since / 1.6);
      b.position.y = s.y - p * 0.4;
      b.scale.setScalar(1 - p * 0.9);
      b.rotation.y = p * 6;
      glow(Math.floor(since * 10) % 2 ? 1.5 : 0);
      if (Math.random() < 0.4) particles.current?.burst(new THREE.Vector3(s.x, s.y + 1, 0.4), ["#1d1d1d", "#ffffff"]);
      if (p >= 1) {
        glow(0.12);
        b.rotation.y = 0;
        // the star drops from where it died, and falls
        s.star = { x: clamp(s.x, -wall + 0.7, wall - 0.7), y: s.y + 1, vy: 3, rest: false, restAt: 0 };
        go("star");
      }
    }
    if (phase === "star" && star.current) {
      // gravity, a few bounces that lose energy, then it lifts into a gentle float
      const t = s.star;
      const floor = 0.45;
      if (!t.rest) {
        t.vy -= 20 * dt;
        t.y += t.vy * dt;
        if (t.y <= floor) {
          t.y = floor;
          if (Math.abs(t.vy) < 1.6) {
            t.rest = true;
            t.restAt = now;
          } else {
            play("land", { x: t.x / half, intensity: Math.min(0.6, Math.abs(t.vy) / 12), pitch: 1.6 });
            t.vy = -t.vy * 0.45;
          }
        }
      }
      const y = t.rest ? floor + (1 - Math.cos(Math.min(now - t.restAt, 99) * 2)) * 0.22 : t.y;
      star.current.position.set(t.x, y, 0.3);
      star.current.rotation.y = now * 1.6;
    }
    if (phase === "gone" && since > 4) go("build");
  });

  // tapping the altar itself doesn't place a skull: skulls are earned; it points at the question
  const place = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (phase !== "build") return;
    play("thud", { x: x0 / half, pitch: 0.55, intensity: 0.6 });
    haptic("tick");
    pokeAltar();
  };
  const hit = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (phase !== "fight") return;
    const s = st.current;
    const now = performance.now() / 1000;
    if (now - s.hurtAt < 0.35) return;
    s.hurtAt = now;
    s.hits += 1;
    // knocked away from the side you hit it
    s.vx += (e.point.x < s.x ? 1 : -1) * 6;
    s.vy += 2.5;
    s.swoopAt = now + 2;
    play("hurt", { x: panAt(e.nativeEvent.clientX) });
    haptic("impact");
    particles.current?.burst(new THREE.Vector3(s.x, s.y + 1.3, 0.5), ["#1d1d1d", "#4a4a4a"]);
    if (s.hits >= 3) {
      play("explode", { x: s.x / half, intensity: 0.8, pitch: 0.7 });
      go("dying");
    }
  };
  const collect = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (phase !== "star") return;
    play("star", { x: panAt(e.nativeEvent.clientX) });
    haptic("success");
    unlock("wither", { title: "Withering heights", body: "Summon the wither and claim its nether star", icon: "diamond_ore", kind: "challenge" });
    go("gone");
  };

  const top: [number, number][] = [
    [-1, 1],
    [0, 1],
    [1, 1],
  ];
  return (
    <group position={[0, 0, 0.1]}>
      {/* the altar: a T of soul sand, a skull on each arm */}
      {phase === "build" && (
        <group position={[x0, 0, 0]} onClick={place} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
          <Box s={[1, 1, 1]} p={[0, 0.5, 0]} m={m.sand} />
          {top.map(([x, y]) => (
            <Box key={x} s={[1, 1, 1]} p={[x, y + 0.5, 0]} m={m.sand} />
          ))}
          {top.map(([x], i) =>
            i < skulls ? (
              <Box key={x} s={[0.62, 0.62, 0.62]} p={[x, 2.31, 0]} m={m.skull} />
            ) : (
              <mesh key={x} position={[x, 2.31, 0]}>
                <boxGeometry args={[0.62, 0.62, 0.62]} />
                <meshBasicMaterial ref={i === skulls ? ghost : undefined} color="#ffffff" transparent opacity={i === skulls ? 0.2 : 0.08} depthWrite={false} />
              </mesh>
            ),
          )}
        </group>
      )}
      {/* the wither: three skulls on a shoulder bar, a ribcage spine and a tail. Hits land on the press:
          it backs away from the cursor, so by the release it may already have moved */}
      {(phase === "charging" || phase === "fight" || phase === "dying") && (
        <group ref={boss} position={[x0, 0.4, 0]} onPointerDown={hit} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
          <mesh material={hitbox} position={[0, 1.25, 0]}>
            <boxGeometry args={[2.6, 2.7, 1.4]} />
          </mesh>
          {HEADS.map(([x, y], i) => (
            <group key={i} position={[x, y, 0]} ref={(g) => void (heads.current[i] = g)}>
              <Box s={i ? [0.5, 0.5, 0.5] : [0.7, 0.7, 0.7]} m={m.head} />
            </group>
          ))}
          <Box s={[2.3, 0.26, 0.3]} p={[0, 1.55, 0]} m={m.bone} />
          <Box s={[0.24, 1.1, 0.24]} p={[0, 0.95, 0]} m={m.bone} />
          {[1.2, 0.95, 0.7].map((y) => (
            <Box key={y} s={[0.9, 0.12, 0.34]} p={[0, y, 0]} m={m.bone} />
          ))}
          <Box s={[0.2, 0.7, 0.2]} p={[0, 0.15, -0.15]} r={[0.5, 0, 0]} m={m.bone} />
        </group>
      )}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={i} ref={(g) => void (shotMesh.current[i] = g)} material={m.skull} visible={false} raycast={() => null}>
          <boxGeometry args={[0.4, 0.4, 0.4]} />
        </mesh>
      ))}
      {m.scorch.map((mat, k) => (
        <mesh key={k} ref={(g) => void (marks.current[k] = g)} material={mat} visible={false} raycast={() => null}>
          <boxGeometry args={[0.9, 0.02, 0.7]} />
        </mesh>
      ))}
      {/* the nether star it leaves behind (only there once dropped: hidden objects still catch taps) */}
      {phase === "star" && (
        <group ref={star} onClick={collect} onPointerOver={pointer(true)} onPointerOut={pointer(false)}>
          <mesh material={hitbox}>
            <boxGeometry args={[1.2, 1.2, 1.2]} />
          </mesh>
          {[0, Math.PI / 4].map((r) => (
            <mesh key={r} rotation={[0, 0, r]} material={m.star}>
              <boxGeometry args={[0.7, 0.16, 0.16]} />
            </mesh>
          ))}
          {[0, Math.PI / 4].map((r) => (
            <mesh key={`v${r}`} rotation={[0, 0, r]} material={m.star}>
              <boxGeometry args={[0.16, 0.7, 0.16]} />
            </mesh>
          ))}
          <pointLight color="#fff6c8" intensity={4} distance={4} />
        </group>
      )}
    </group>
  );
}
