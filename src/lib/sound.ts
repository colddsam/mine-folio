"use client";

// WebAudio synth: every sound on the site is generated in code, no audio files.
//
// Mix:  each sound → its own gain (normalised loudness × intensity) → stereo pan → a bus
//       (ui, world, ambience, music) → master volume → glue compressor → limiter → speakers.
//
// Loudness: every sound was rendered offline, K-weighted (the curve LUFS uses) and measured as
// its loudest 100 ms. UNITY holds those measurements; TARGET says how loud each one should sit.
// The gain applied is the difference, so nothing is too loud or too quiet relative to the rest.
// In development, `window.__sound.measure()` re-measures everything after a sound is edited.

import { getWorld, hydrateWorld, setSettings, subscribeWorld, useWorld, type Weather } from "./world";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
type Bus = "ui" | "world" | "ambience" | "music";
const bus: Partial<Record<Bus, GainNode>> = {};
let echo: DelayNode | null = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    // glue: gently evens out sounds that overlap
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20;
    glue.knee.value = 10;
    glue.ratio.value = 2.5;
    glue.attack.value = 0.01;
    glue.release.value = 0.25;
    // limiter: nothing ever clips, however many sounds stack up
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.1;
    master = ctx.createGain();
    master.gain.value = getWorld().settings.volume;
    master.connect(glue).connect(limiter).connect(ctx.destination);
    for (const b of ["ui", "world", "ambience", "music"] as Bus[]) {
      bus[b] = ctx.createGain();
      bus[b]!.connect(master);
    }
    // a soft echo gives the music some room
    echo = ctx.createDelay(1);
    echo.delayTime.value = 0.36;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 1800;
    bus.music!.connect(echo);
    echo.connect(tone).connect(fb).connect(echo);
    tone.connect(master);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/* ---------- public settings API (kept for existing callers) ---------- */
export function setSound(on: boolean) {
  setSettings({ sound: on });
  if (on) {
    audio();
    play("click");
  }
}
export function useSound() {
  return useWorld().settings.sound;
}
export function restoreSoundPref() {
  hydrateWorld();
}

/* ---------- building blocks ----------
   They write into `out` (the gain of the sound being built) and scale every frequency by `pm`. */
let out: AudioNode | null = null;
let pm = 1;

function noiseBuffer(c: BaseAudioContext, seconds: number) {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}
let sharedNoise: AudioBuffer | null = null;
const noise = (c: BaseAudioContext) => (sharedNoise ??= noiseBuffer(c, 2));

function burst(c: BaseAudioContext, t: number, dur: number, freq: number, gain: number, type: BiquadFilterType = "bandpass", q = 0.9) {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq * pm;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  src.connect(f).connect(g).connect(out!);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.05);
}

/** filtered noise whose centre slides from f0 to f1: swishes, paper, wind gusts */
function sweep(c: BaseAudioContext, t: number, dur: number, f0: number, f1: number, peak: number, q = 1) {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.Q.value = q;
  f.frequency.setValueAtTime(f0 * pm, t);
  f.frequency.exponentialRampToValueAtTime(f1 * pm, t + dur * 0.8);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(out!);
  src.start(t, Math.random());
  src.stop(t + dur + 0.05);
}

function tone(c: BaseAudioContext, t: number, freq: number, dur: number, type: OscillatorType, gain: number, endFreq?: number, attack = 0.01) {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq * pm, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq * pm, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.03);
}

/** A voiced sound: oscillator through a formant filter, with optional vibrato. Good for animal calls. */
function voice(c: BaseAudioContext, t: number, f0: number, f1: number, dur: number, formant: number, gain: number, vib = 0, vibDepth = 0, type: OscillatorType = "sawtooth") {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0 * pm, t);
  o.frequency.exponentialRampToValueAtTime(f1 * pm, t + dur);
  if (vib) {
    const lfo = c.createOscillator();
    lfo.frequency.value = vib;
    const lg = c.createGain();
    lg.gain.value = vibDepth * pm;
    lfo.connect(lg).connect(o.frequency);
    lfo.start(t);
    lfo.stop(t + dur + 0.05);
  }
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = formant * pm;
  f.Q.value = 1.6;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.03);
  g.gain.setValueAtTime(gain, t + dur * 0.7);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f).connect(g).connect(out!);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/* ---------- the sounds ---------- */
export type SoundKind =
  | "click" | "hover" | "break" | "place" | "pop" | "levelup" | "open" | "whoosh" | "toggle" | "error"
  | "thud" | "lever" | "chime" | "page" | "chest" | "craft" | "shutter" | "disc" | "eject"
  | "land" | "rail" | "enter" | "bell"
  | "fuse" | "explode" | "dragon" | "wing" | "sculk" | "shriek" | "emerge" | "sonic" | "wither" | "hurt" | "star"
  | "pig" | "sheep" | "cow" | "chicken" | "fox" | "wolf" | "cat" | "rabbit" | "bee" | "slime" | "bat" | "parrot" | "scholar" | "player"
  | "bird" | "cricket" | "drip" | "lava" | "cave" | "thunder" | "note";

/** what a broken block is made of: each sounds different, like in the game */
export type Material = "stone" | "soft" | "wood" | "leaves" | "glass";

function render(c: BaseAudioContext, kind: SoundKind, t: number, material: Material) {
  switch (kind) {
    // ── interface ──
    case "click":
      tone(c, t, 760, 0.07, "square", 0.16, 520);
      burst(c, t, 0.04, 3000, 0.12);
      break;
    case "hover":
      tone(c, t, 1500, 0.035, "square", 0.05);
      break;
    case "toggle":
      tone(c, t, 620, 0.06, "square", 0.14);
      tone(c, t + 0.07, 930, 0.08, "square", 0.14);
      break;
    case "error":
      tone(c, t, 220, 0.18, "square", 0.16, 160);
      tone(c, t + 0.12, 180, 0.2, "square", 0.12, 130);
      break;
    case "lever":
      // a stone lever snapping over: a click and a small knock
      burst(c, t, 0.03, 2600, 0.5, "highpass");
      tone(c, t, 420, 0.05, "square", 0.12, 300);
      burst(c, t + 0.02, 0.05, 260, 0.35, "lowpass");
      break;
    case "chime":
      // a redstone lamp warming up
      tone(c, t, 880, 0.22, "sine", 0.1, 1320);
      tone(c, t + 0.07, 1320, 0.3, "sine", 0.07);
      break;
    case "page":
      // paper sliding over paper
      sweep(c, t, 0.22, 1800, 4200, 0.35, 0.7);
      break;
    case "pop":
      tone(c, t, 480 + Math.random() * 220, 0.12, "sine", 0.4, 900);
      break;
    case "shutter":
      // mirror up, curtain, mirror down: two tight mechanical clicks
      burst(c, t, 0.025, 3800, 0.55, "highpass");
      burst(c, t + 0.07, 0.04, 1800, 0.45, "bandpass", 1.4);
      tone(c, t + 0.07, 180, 0.04, "square", 0.05, 120);
      break;
    case "eject":
      tone(c, t, 520, 0.12, "square", 0.06, 260);
      burst(c, t + 0.05, 0.05, 900, 0.3, "lowpass");
      break;

    // ── the world ──
    case "break":
      if (material === "stone") {
        // a hard crack with a low knock under it
        burst(c, t, 0.09, 1900, 1, "bandpass", 1.2);
        burst(c, t + 0.01, 0.16, 650, 0.8);
        tone(c, t, 150, 0.09, "square", 0.12, 90);
      } else if (material === "soft") {
        // dirt, grass, sand, snow: a crunchy scatter
        for (let i = 0; i < 3; i++) burst(c, t + i * 0.035, 0.08, 520 + Math.random() * 380, 0.8 - i * 0.2, "lowpass", 0.7);
        burst(c, t, 0.12, 2400, 0.18, "highpass");
      } else if (material === "wood") {
        // a hollow knock
        tone(c, t, 230, 0.13, "triangle", 0.45, 180);
        burst(c, t, 0.1, 720, 0.7, "bandpass", 3);
        burst(c, t + 0.04, 0.08, 1500, 0.25);
      } else if (material === "leaves") {
        // a dry rustle
        sweep(c, t, 0.22, 2600, 5200, 0.5, 0.6);
        sweep(c, t + 0.06, 0.16, 3400, 6000, 0.3, 0.6);
      } else {
        // glass and glowstone: bright little shards
        burst(c, t, 0.08, 5200, 0.7, "highpass");
        for (let i = 0; i < 4; i++) tone(c, t + i * 0.025, 2600 + Math.random() * 2600, 0.12, "sine", 0.1);
      }
      break;
    case "place":
      burst(c, t, 0.12, 300, 0.9, "lowpass");
      break;
    case "land":
      // something with weight touching down
      burst(c, t, 0.1, 190, 0.9, "lowpass");
      tone(c, t, 115, 0.09, "sine", 0.3, 70);
      break;
    case "thud":
      // something soft settling: a book on a desk, a chest lid closing
      burst(c, t, 0.09, 220, 0.35, "lowpass");
      tone(c, t, 140, 0.08, "sine", 0.18, 90);
      break;
    case "rail":
      // a minecart wheel crossing a rail joint
      burst(c, t, 0.03, 2300, 0.6, "bandpass", 4);
      tone(c, t, 880, 0.025, "square", 0.05);
      burst(c, t + 0.07, 0.025, 2100, 0.4, "bandpass", 4);
      break;
    case "open":
      burst(c, t, 0.3, 200, 0.7);
      tone(c, t + 0.05, 300, 0.16, "triangle", 0.2, 420);
      break;
    case "whoosh":
      sweep(c, t, 0.7, 300, 3200, 0.7, 1.2);
      break;
    case "chest":
      // timed to the lid: latch at 0.2s, hinges creak as it swings, knock as it settles at 0.78s
      burst(c, t + 0.2, 0.03, 2800, 0.45, "highpass");
      voice(c, t + 0.3, 125, 92, 0.45, 520, 0.42, 7, 10);
      burst(c, t + 0.78, 0.12, 260, 0.7, "lowpass");
      tone(c, t + 0.78, 120, 0.1, "sine", 0.2, 80);
      break;
    case "craft":
      burst(c, t, 0.06, 900, 0.5);
      tone(c, t + 0.04, 660, 0.12, "square", 0.08, 990);
      tone(c, t + 0.12, 990, 0.18, "triangle", 0.08);
      break;
    case "disc":
      // a disc dropping into the jukebox, then the first notes
      burst(c, t, 0.05, 700, 0.4, "lowpass");
      [392, 523.25, 659.25].forEach((n, i) => tone(c, t + 0.18 + i * 0.11, n, 0.28, "triangle", 0.12));
      break;
    case "bell": {
      // a small brass bell: a bright strike, then inharmonic partials that ring out
      burst(c, t, 0.02, 5000, 0.4, "highpass");
      for (const [m, g, d] of [[1, 0.3, 1.6], [2.76, 0.12, 0.9], [5.4, 0.05, 0.45]] as const) tone(c, t, 1046 * m, d, "sine", g, undefined, 0.004);
      tone(c, t + 0.32, 1046, 1.2, "sine", 0.12, undefined, 0.004);
      break;
    }
    case "levelup":
      [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => tone(c, t + i * 0.08, n, 0.3, "triangle", 0.26));
      break;
    case "enter":
      // stepping into the world: air rushing past, then a bright chord
      sweep(c, t, 0.6, 260, 2400, 0.5, 1);
      [392, 523.25, 659.25, 783.99].forEach((n, i) => tone(c, t + 0.35 + i * 0.06, n, 0.9, "triangle", 0.16));
      tone(c, t + 0.35, 196, 1.1, "sine", 0.12);
      break;

    // ── mobs ──
    case "pig":
      voice(c, t, 150, 100, 0.17, 650, 0.9, 30, 12);
      voice(c, t + 0.22, 135, 92, 0.2, 600, 0.8, 30, 12);
      break;
    case "sheep":
      voice(c, t, 340, 300, 0.6, 1050, 0.75, 9, 28);
      break;
    case "cow":
      voice(c, t, 160, 105, 0.85, 480, 0.95, 4, 6);
      break;
    case "chicken":
      for (let i = 0; i < 3; i++) voice(c, t + i * 0.1, 1250 + i * 120, 1750, 0.07, 2100, 0.5, 0, 0, "square");
      break;
    case "fox":
      voice(c, t, 720, 1150, 0.12, 1500, 0.7);
      voice(c, t + 0.16, 760, 1200, 0.12, 1500, 0.6);
      break;
    case "wolf":
      voice(c, t, 420, 250, 0.15, 950, 0.9);
      burst(c, t, 0.08, 800, 0.35);
      break;
    case "cat": {
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(520 * pm, t);
      o.frequency.linearRampToValueAtTime(800 * pm, t + 0.16);
      o.frequency.linearRampToValueAtTime(430 * pm, t + 0.5);
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1350;
      f.Q.value = 1.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.7, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
      o.connect(f).connect(g).connect(out!);
      o.start(t);
      o.stop(t + 0.55);
      break;
    }
    case "rabbit":
      burst(c, t, 0.06, 180, 0.8, "lowpass");
      tone(c, t + 0.04, 1900, 0.06, "sine", 0.25, 2400);
      break;
    case "bee": {
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = 215 * pm;
      const trem = c.createOscillator();
      trem.frequency.value = 24;
      const tg = c.createGain();
      tg.gain.value = 0.25;
      const f = c.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 1100;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      trem.connect(tg).connect(g.gain);
      o.connect(f).connect(g).connect(out!);
      o.start(t);
      trem.start(t);
      o.stop(t + 0.62);
      trem.stop(t + 0.62);
      break;
    }
    case "slime":
      tone(c, t, 260, 0.26, "sine", 0.7, 80);
      burst(c, t, 0.15, 400, 0.5, "lowpass");
      break;
    case "bat":
      voice(c, t, 3200, 4300, 0.06, 4000, 0.35, 0, 0, "square");
      voice(c, t + 0.09, 3400, 4500, 0.05, 4000, 0.3, 0, 0, "square");
      break;
    case "parrot":
      for (let i = 0; i < 3; i++) {
        const f0 = 1400 + Math.random() * 1200;
        voice(c, t + i * 0.09, f0, f0 * 1.3, 0.07, 2600, 0.45, 0, 0, "square");
      }
      break;
    case "scholar":
      voice(c, t, 175, 150, 0.45, 720, 0.8, 6, 9);
      break;
    case "player":
      voice(c, t, 260, 330, 0.12, 900, 0.6);
      break;

    // ── the big four ──
    case "fuse":
      // a creeper's fuse: a hiss that rises as it swells
      sweep(c, t, 1.4, 1800, 6400, 0.6, 0.8);
      break;
    case "explode": {
      // a blast: a sharp crack, a heavy body of noise, and a long low tail
      burst(c, t, 0.08, 3200, 0.8, "highpass");
      const src = c.createBufferSource();
      src.buffer = noise(c);
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(1600 * pm, t);
      lp.frequency.exponentialRampToValueAtTime(90, t + 1.6);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(1, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      src.connect(lp).connect(g).connect(out!);
      src.start(t);
      src.stop(t + 1.85);
      tone(c, t, 70, 0.9, "sine", 0.6, 38);
      break;
    }
    case "dragon":
      // a roar: a growl that opens up, with a screech riding on top
      voice(c, t, 90, 70, 1.3, 420, 1, 9, 14);
      voice(c, t + 0.15, 480, 340, 0.9, 1600, 0.45, 13, 40, "square");
      sweep(c, t, 1.3, 600, 260, 0.35, 0.8);
      break;
    case "wing":
      // one heavy wing beat: air pushed down
      sweep(c, t, 0.45, 220, 120, 0.8, 0.9);
      break;
    case "sculk":
      // a sculk sensor catching a vibration: a soft wet click
      tone(c, t, 1900, 0.06, "sine", 0.25, 1300, 0.002);
      burst(c, t, 0.05, 900, 0.2, "bandpass", 3);
      break;
    case "shriek": {
      // the shrieker: an eerie rising cry that wavers
      const o = c.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(520 * pm, t);
      o.frequency.exponentialRampToValueAtTime(1350 * pm, t + 1.1);
      const lfo = c.createOscillator();
      lfo.frequency.value = 11;
      const lg = c.createGain();
      lg.gain.value = 40;
      lfo.connect(lg).connect(o.frequency);
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1400;
      f.Q.value = 2;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(f).connect(g).connect(out!);
      o.start(t);
      lfo.start(t);
      o.stop(t + 1.45);
      lfo.stop(t + 1.45);
      break;
    }
    case "emerge":
      // something huge digging up through deepslate
      for (let i = 0; i < 6; i++) burst(c, t + i * 0.28, 0.25, 160 + Math.random() * 120, 0.9, "lowpass");
      tone(c, t, 55, 2, "sine", 0.4, 45);
      break;
    case "sonic": {
      // the sonic boom: a charging whine, then a deep thump and a ringing shock
      tone(c, t, 300, 0.6, "sawtooth", 0.08, 1400);
      tone(c, t + 0.6, 140, 1.1, "sine", 0.9, 32);
      burst(c, t + 0.6, 0.5, 300, 1, "lowpass");
      tone(c, t + 0.6, 2200, 0.9, "sine", 0.07, 1500);
      break;
    }
    case "wither":
      // the wither breaking free: a blast and a hollow, falling howl
      burst(c, t, 0.9, 240, 1, "lowpass");
      voice(c, t + 0.2, 260, 120, 1.6, 700, 0.6, 5, 18);
      voice(c, t + 0.25, 390, 180, 1.5, 900, 0.35, 6, 22);
      break;
    case "hurt":
      voice(c, t, 300, 190, 0.3, 800, 0.8, 0, 0, "square");
      burst(c, t, 0.08, 1200, 0.4);
      break;
    case "star":
      // a nether star: a bright, shimmering arpeggio
      [1046.5, 1318.5, 1568, 2093].forEach((n, i) => tone(c, t + i * 0.07, n, 0.7, "sine", 0.15, undefined, 0.004));
      break;

    // ── surroundings (played by the ambience scheduler) ──
    case "bird": {
      const f = 2400 + Math.random() * 1500;
      tone(c, t, f, 0.08, "sine", 0.12, f * 1.25);
      tone(c, t + 0.12, f * 1.1, 0.07, "sine", 0.1, f * 0.9);
      if (Math.random() < 0.5) tone(c, t + 0.24, f * 1.2, 0.09, "sine", 0.09, f * 1.4);
      break;
    }
    case "cricket":
      for (let i = 0; i < 4; i++) tone(c, t + i * 0.07, 4600, 0.04, "square", 0.04);
      break;
    case "drip":
      // a drop of water falling into a cave pool, with a faint echo
      tone(c, t, 1100, 0.07, "sine", 0.3, 2300, 0.002);
      tone(c, t + 0.22, 1100, 0.06, "sine", 0.08, 2300, 0.002);
      break;
    case "lava":
      // a bubble of lava popping
      tone(c, t, 170, 0.08, "sine", 0.5, 420);
      burst(c, t + 0.03, 0.07, 320, 0.4, "lowpass");
      break;
    case "cave": {
      // the low, distant hum of a big cave: a slow swell, never a jump scare
      for (const f of [55, 58.3]) {
        const o = c.createOscillator();
        o.type = "sine";
        o.frequency.value = f * pm;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25, t + 1.4);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
        o.connect(g).connect(out!);
        o.start(t);
        o.stop(t + 3.3);
      }
      sweep(c, t + 0.3, 2.6, 180, 90, 0.12, 2);
      break;
    }
    case "thunder": {
      burst(c, t, 0.2, 2500, 0.22, "highpass");
      const src = c.createBufferSource();
      src.buffer = noise(c);
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(320, t);
      lp.frequency.exponentialRampToValueAtTime(70, t + 3);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.75, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.4);
      src.connect(lp).connect(g).connect(out!);
      src.start(t);
      src.stop(t + 3.45);
      break;
    }
    case "note":
      // one piano-ish note: two partials, soft attack, long decay
      tone(c, t, 392, 2.6, "triangle", 0.14);
      tone(c, t, 784, 1.4, "sine", 0.05);
      break;
  }
}

/* ---------- loudness ---------- */
const CATEGORY: Record<SoundKind, Bus> = {
  click: "ui", hover: "ui", toggle: "ui", error: "ui", lever: "ui", chime: "ui", page: "ui", pop: "ui", shutter: "ui", eject: "ui",
  break: "world", place: "world", land: "world", thud: "world", rail: "world", open: "world", whoosh: "world", chest: "world",
  craft: "world", disc: "world", levelup: "world", enter: "world", bell: "world",
  fuse: "world", explode: "world", dragon: "world", wing: "world", sculk: "world", shriek: "world", emerge: "world", sonic: "world",
  wither: "world", hurt: "world", star: "world",
  pig: "world", sheep: "world", cow: "world", chicken: "world", fox: "world", wolf: "world", cat: "world", rabbit: "world",
  bee: "world", slime: "world", bat: "world", parrot: "world", scholar: "world", player: "world",
  bird: "ambience", cricket: "ambience", drip: "ambience", lava: "ambience", cave: "ambience", thunder: "ambience", note: "music",
};

/**
 * How loud each sound should sit (dB, K-weighted, loudest 100 ms). Interface sounds stay under
 * the world; the world stays under celebrations; surroundings sit well underneath everything.
 */
const TARGET: Record<SoundKind, number> = {
  hover: -40, click: -27, toggle: -27, error: -26, lever: -26, chime: -28, page: -28, pop: -27, shutter: -26, eject: -27,
  break: -21, place: -24, land: -25, thud: -26, rail: -31, open: -24, whoosh: -25, chest: -22, craft: -24, disc: -24,
  levelup: -22, enter: -21, bell: -24,
  fuse: -25, explode: -17, dragon: -20, wing: -27, sculk: -27, shriek: -24, emerge: -22, sonic: -18, wither: -19, hurt: -23, star: -23,
  pig: -23, sheep: -23, cow: -23, chicken: -24, fox: -24, wolf: -23, cat: -24, rabbit: -25, bee: -27, slime: -24,
  bat: -26, parrot: -24, scholar: -23, player: -24,
  bird: -33, cricket: -36, drip: -32, lava: -31, cave: -38, thunder: -24, note: -30,
};

/** each sound's measured loudness at unity gain (dB, K-weighted, loudest 100 ms). Re-measure with __sound.measure(). */
const UNITY: Record<SoundKind, number> = {
  click: -30.1, hover: -41.8, toggle: -28.5, error: -26.8, lever: -23.4, chime: -29.4, page: -26.8, pop: -22.9, shutter: -23.7, eject: -35,
  break: -22.8, place: -33.5, land: -26, thud: -30.5, rail: -36.8, open: -27.7, whoosh: -25.3, chest: -23.1, craft: -31.2, disc: -30.8,
  levelup: -21.8, enter: -20.2, pig: -17.5, sheep: -16.2, cow: -14.5, chicken: -15.9, fox: -16.3, wolf: -15.5, cat: -20.5, rabbit: -27.1,
  bee: -15.4, slime: -15, bat: -15.6, parrot: -12.1, scholar: -17.3, player: -20.7, bird: -31, cricket: -38.3, drip: -27, lava: -22.6,
  cave: -12.2, thunder: -22.2, note: -23, bell: -14.3,
  fuse: -15.6, explode: -8.7, dragon: -13.3, wing: -32.1, sculk: -27.5, shriek: -20.7, emerge: -12, sonic: -7.4, wither: -15.9, hurt: -12.2, star: -19.5,
};

/** measured against stone, so every material breaks at the same loudness (dB) */
const MATERIAL_TRIM: Record<Material, number> = { stone: 0, soft: 1.2, wood: 0.3, leaves: -1.8, glass: -6.2 };

/** how much a sound's pitch wanders between plays (fraction), so repeats never sound copy-pasted */
const VARY: Partial<Record<SoundKind, number>> = {
  break: 0.14, place: 0.12, land: 0.12, thud: 0.08, rail: 0.1, pop: 0.1, page: 0.1,
  pig: 0.1, sheep: 0.1, cow: 0.08, chicken: 0.1, fox: 0.1, wolf: 0.08, cat: 0.08, rabbit: 0.1, bee: 0.08, slime: 0.12,
  bat: 0.1, parrot: 0.06, scholar: 0.06, player: 0.06, bird: 0.1, drip: 0.25, lava: 0.2,
  explode: 0.08, wing: 0.1, sculk: 0.15, hurt: 0.08,
};

const dbToGain = (db: number) => Math.pow(10, db / 20);

export type PlayOpts = {
  /** where it happened, -1 (left edge of the screen) to 1 (right edge) */
  x?: number;
  /** how hard: 0.2 a light touch, 1 normal, up to 1.5 a big impact */
  intensity?: number;
  /** pitch multiplier: big and heavy things lower, small things higher */
  pitch?: number;
  /** seconds from now, to land on an animation beat */
  delay?: number;
  material?: Material;
};

function emit(c: AudioContext, kind: SoundKind, t: number, o: PlayOpts, dest: AudioNode) {
  const g = c.createGain();
  const trim = kind === "break" ? MATERIAL_TRIM[o.material ?? "stone"] : 0;
  g.gain.value = dbToGain(TARGET[kind] - UNITY[kind] + trim) * Math.min(1.5, Math.max(0, o.intensity ?? 1));
  if (o.x && typeof c.createStereoPanner === "function") {
    const p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, o.x)) * 0.75;
    g.connect(p).connect(dest);
  } else g.connect(dest);
  out = g;
  pm = (o.pitch ?? 1) * (1 + (Math.random() - 0.5) * (VARY[kind] ?? 0));
  render(c, kind, t, o.material ?? "stone");
  out = null;
  pm = 1;
}

let lastHover = 0;
export function play(kind: SoundKind, o: PlayOpts = {}) {
  if (typeof window === "undefined" || !getWorld().settings.sound) return;
  if (kind === "hover") {
    const now = performance.now();
    if (now - lastHover < 60) return;
    lastHover = now;
  }
  const c = audio();
  emit(c, kind, c.currentTime + 0.005 + (o.delay ?? 0), o, bus[CATEGORY[kind]]!);
}

/** a pan value for something at this horizontal screen position */
export const panAt = (clientX: number) => (typeof window === "undefined" ? 0 : (clientX / innerWidth) * 2 - 1);

/* ---------- ambience + music engine ---------- */
type Loop = { src: AudioBufferSourceNode; gain: GainNode };
let rainBody: Loop | null = null;
let rainHiss: Loop | null = null;
let wind: (Loop & { lfo: OscillatorNode }) | null = null;
let weatherBus: GainNode | null = null;
let muffle: BiquadFilterNode | null = null;
let engineStarted = false;
let lastLightning = 0;
let musicTimer: ReturnType<typeof setTimeout> | undefined;
let natureTimer: ReturnType<typeof setTimeout> | undefined;
let dropTimer: ReturnType<typeof setTimeout> | undefined;
/** 1 at the surface, ~0.12 deep underground: weather gets quieter and muffled as you dig */
let surface = 1;
/** 0..1, how close the bottom of the page (the lava at bedrock) is */
let lavaNear = 0;

function filter(c: BaseAudioContext, type: BiquadFilterType, freq: number, q: number) {
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}
/** the filters behind each ambient loop, shared with the loudness measurement */
const LOOPS = {
  rainBody: (c: BaseAudioContext) => [filter(c, "lowpass", 850, 0.3)],
  rainHiss: (c: BaseAudioContext) => [filter(c, "bandpass", 4800, 0.35)],
  wind: (c: BaseAudioContext) => [filter(c, "lowpass", 420, 2.2)],
};
/** measured loudness of each loop at unity gain (dB, K-weighted) */
const LOOP_UNITY = { rainBody: -16.4, rainHiss: -4.7, wind: -18.4 };

function loop(c: AudioContext, chain: AudioNode[], dest: AudioNode): Loop {
  const src = c.createBufferSource();
  src.buffer = noise(c);
  src.loop = true;
  const gain = c.createGain();
  gain.gain.value = 0;
  let node: AudioNode = src;
  for (const n of chain) node = node.connect(n);
  node.connect(gain).connect(dest);
  src.start(0, Math.random() * 1.5);
  return { src, gain };
}

function ensureLoops() {
  const c = audio();
  if (!weatherBus) {
    weatherBus = c.createGain();
    muffle = c.createBiquadFilter();
    muffle.type = "lowpass";
    muffle.frequency.value = 9000;
    weatherBus.connect(muffle).connect(bus.ambience!);
  }
  if (!rainBody) {
    rainBody = loop(c, LOOPS.rainBody(c), weatherBus); // the soft wash of rain on leaves and grass
    rainHiss = loop(c, LOOPS.rainHiss(c), weatherBus); // a faint airy hiss on top
  }
  if (!wind) {
    const chain = LOOPS.wind(c);
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.11;
    const lg = c.createGain();
    lg.gain.value = 220;
    lfo.connect(lg).connect((chain[0] as BiquadFilterNode).frequency);
    lfo.start();
    wind = { ...loop(c, chain, weatherBus), lfo };
  }
}

/** How loud each weather sits (dB, K-weighted): always well under the sounds you cause. -99 is silent. */
function weatherTargets(w: Weather) {
  return {
    body: w === "rain" ? -36 : w === "storm" ? -32 : -99,
    hiss: w === "rain" ? -46 : w === "storm" ? -42 : -99,
    wind: w === "snow" ? -40 : w === "blizzard" ? -33 : w === "dust" ? -35 : w === "petals" ? -44 : -50,
  };
}

/** Individual droplets landing nearby: tiny, randomly pitched ticks that make rain sound real. */
function scheduleDrops() {
  clearTimeout(dropTimer);
  const w = getWorld();
  const raining = w.weather === "rain" || w.weather === "storm";
  if (!raining || !w.settings.sound || !ctx || !w.settings.weatherFx) return;
  const t = ctx.currentTime + 0.01;
  const f = 1500 + Math.random() * 3500;
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(f, t);
  o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 0.04);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.008 + Math.random() * 0.014, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  const p = typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
  if (p) {
    p.pan.value = Math.random() * 1.6 - 0.8;
    o.connect(g).connect(p).connect(weatherBus!);
  } else o.connect(g).connect(weatherBus!);
  o.start(t);
  o.stop(t + 0.06);
  dropTimer = setTimeout(scheduleDrops, (w.weather === "storm" ? 40 : 70) + Math.random() * 140);
}

/** Thunder: the farther the strike, the later and softer the rumble, like real thunder. */
function thunder() {
  if (!ctx || !getWorld().settings.sound) return;
  const distance = Math.random();
  emit(ctx, "thunder", ctx.currentTime + 0.15 + distance * 1.8, { intensity: (1.15 - distance * 0.6) * (0.3 + 0.7 * surface), x: Math.random() * 1.2 - 0.6 }, weatherBus ?? bus.ambience!);
}

const PENTA_DAY = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];
const PENTA_NIGHT = [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];

function pianoNote(t: number, f: number, vel: number) {
  emit(ctx!, "note", t, { pitch: f / 392, intensity: vel, x: Math.random() * 0.6 - 0.3 }, bus.music!);
}

function scheduleMusic() {
  clearTimeout(musicTimer);
  const s = getWorld().settings;
  if (!s.sound || !s.music || !ctx) return;
  const scale = getWorld().time === "night" ? PENTA_NIGHT : PENTA_DAY;
  const t = ctx.currentTime + 0.05;
  const root = Math.floor(Math.random() * 4);
  pianoNote(t, scale[root], 1);
  if (Math.random() < 0.55) pianoNote(t + 0.42, scale[root + 2 + Math.floor(Math.random() * 3)], 0.75);
  if (Math.random() < 0.3) pianoNote(t + 0.9, scale[Math.min(scale.length - 1, root + 4)], 0.6);
  musicTimer = setTimeout(scheduleMusic, 2600 + Math.random() * 2600);
}

/**
 * The sounds of where you are: birds by day and crickets at night on the surface, bees in the
 * cherry grove, water dripping and the odd low hum in the caves, and lava bubbling at bedrock.
 */
function scheduleNature() {
  clearTimeout(natureTimer);
  natureTimer = setTimeout(() => {
    const w = getWorld();
    if (w.settings.sound && ctx && document.visibilityState === "visible") {
      const t = ctx.currentTime + 0.02;
      const side = () => Math.random() * 1.6 - 0.8;
      const amb = bus.ambience!;
      if (lavaNear > 0.3) {
        const n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) emit(ctx, "lava", t + i * (0.12 + Math.random() * 0.3), { intensity: lavaNear, x: side() }, amb);
      } else if (surface < 0.5) {
        if (Math.random() < 0.12) emit(ctx, "cave", t, { intensity: 1 - surface, x: side() }, amb);
        else emit(ctx, "drip", t, { intensity: 1 - surface, x: side() }, amb);
      } else if (w.weather === "clear" || w.weather === "petals") {
        if (w.time === "night") emit(ctx, "cricket", t, { intensity: surface, x: side() }, amb);
        else if (w.biome === "cherry" && Math.random() < 0.35) emit(ctx, "bee", t, { intensity: 0.5 * surface, x: side() }, amb);
        else if (w.biome !== "desert") emit(ctx, "bird", t, { intensity: surface, x: side() }, amb);
      }
    }
    scheduleNature();
  }, (lavaNear > 0.3 ? 1500 : 3000) + Math.random() * 4500);
}

function syncAmbience() {
  const w = getWorld();
  if (!w.settings.sound) {
    if (ctx && master) master.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    clearTimeout(musicTimer);
    return;
  }
  const c = audio();
  ensureLoops();
  master!.gain.setTargetAtTime(w.settings.volume, c.currentTime, 0.1);
  const lv = weatherTargets(w.weather);
  const fx = w.settings.weatherFx ? 1 : 0.4;
  // slow fades so weather changes ease in like real weather
  rainBody!.gain.gain.setTargetAtTime(dbToGain(lv.body - LOOP_UNITY.rainBody) * fx, c.currentTime, 1.6);
  rainHiss!.gain.gain.setTargetAtTime(dbToGain(lv.hiss - LOOP_UNITY.rainHiss) * fx, c.currentTime, 1.6);
  wind!.gain.gain.setTargetAtTime(dbToGain(lv.wind - LOOP_UNITY.wind) * fx, c.currentTime, 1.6);
  applySurface();
  if (!dropTimer || w.weather === "rain" || w.weather === "storm") scheduleDrops();
  if (w.lightning !== lastLightning) {
    lastLightning = w.lightning;
    thunder();
  }
  if (w.settings.music) {
    if (!musicTimer) scheduleMusic();
  } else {
    clearTimeout(musicTimer);
    musicTimer = undefined;
  }
}

function applySurface() {
  if (!ctx || !weatherBus || !muffle) return;
  weatherBus.gain.setTargetAtTime(0.25 + 0.75 * surface, ctx.currentTime, 0.4);
  muffle.frequency.setTargetAtTime(500 + 8500 * surface * surface, ctx.currentTime, 0.4);
}

/** Starts the ambient engine once; it follows world changes from then on. */
export function startAudioEngine() {
  if (engineStarted || typeof window === "undefined") return;
  engineStarted = true;
  let raf = 0;
  addEventListener(
    "scroll",
    () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        surface = Math.min(1, Math.max(0.12, 1 - (scrollY - innerHeight * 1.1) / (innerHeight * 1.4)));
        const toBottom = document.documentElement.scrollHeight - (scrollY + innerHeight);
        lavaNear = Math.max(0, Math.min(1, 1 - toBottom / (innerHeight * 0.9)));
        applySurface();
      });
    },
    { passive: true },
  );
  let prevMusic = false;
  subscribeWorld(() => {
    const s = getWorld().settings;
    if (s.music && !prevMusic) musicTimer = undefined;
    prevMusic = s.music;
    syncAmbience();
  });
  document.addEventListener("visibilitychange", () => {
    if (!ctx) return;
    if (document.visibilityState === "hidden") void ctx.suspend();
    else if (getWorld().settings.sound) void ctx.resume();
  });
  scheduleNature();
  syncAmbience();
}

/* ---------- loudness measurement (development only) ---------- */
async function loudest100ms(build: (c: OfflineAudioContext, dest: AudioNode) => void, seconds: number) {
  const sr = 44100;
  const oc = new OfflineAudioContext(1, Math.ceil(sr * seconds), sr);
  // K-weighting: a +4 dB shelf above ~1.7 kHz and a high-pass at ~38 Hz
  const shelf = oc.createBiquadFilter();
  shelf.type = "highshelf";
  shelf.frequency.value = 1681.97;
  shelf.gain.value = 4;
  const hp = oc.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 38.13;
  hp.Q.value = 0.5;
  shelf.connect(hp).connect(oc.destination);
  build(oc, shelf);
  const d = (await oc.startRendering()).getChannelData(0);
  const win = Math.round(sr * 0.1),
    step = Math.round(sr * 0.01);
  let sum = 0,
    best = 0;
  for (let i = 0; i < d.length; i++) {
    sum += d[i] * d[i];
    if (i >= win) sum -= d[i - win] * d[i - win];
    if (i >= win && i % step === 0) best = Math.max(best, sum / win);
  }
  return Math.round((10 * Math.log10(best || 1e-12) - 0.691) * 10) / 10;
}

async function measure() {
  const res: Record<string, number> = {};
  for (const kind of Object.keys(UNITY) as SoundKind[]) {
    let total = 0;
    for (let run = 0; run < 4; run++)
      total += await loudest100ms((c, dest) => {
        out = dest;
        pm = 1;
        render(c, kind, 0.01, "stone");
        out = null;
      }, kind === "thunder" || kind === "cave" || kind === "note" || kind === "emerge" || kind === "explode" || kind === "wither" ? 4 : 1.6);
    res[kind] = Math.round((total / 4) * 10) / 10;
  }
  for (const k of Object.keys(LOOPS) as (keyof typeof LOOPS)[])
    res[`loop:${k}`] = await loudest100ms((c, dest) => {
      const src = c.createBufferSource();
      src.buffer = noise(c);
      src.loop = true;
      let n: AudioNode = src;
      for (const f of LOOPS[k](c)) n = n.connect(f);
      n.connect(dest);
      src.start(0);
    }, 2);
  // the materials of a broken block, against the stone reference
  for (const m of ["soft", "wood", "leaves", "glass"] as Material[])
    res[`break:${m}`] = await loudest100ms((c, dest) => {
      out = dest;
      render(c, "break", 0.01, m);
      out = null;
    }, 1);
  return res;
}

if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") (window as unknown as { __sound: object }).__sound = { measure, TARGET, UNITY };
