"use client";

import { useTexture } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";

export const TEX_NAMES = [
  "grass_top", "grass_side", "dirt", "stone", "sand", "water", "log_side", "log_top", "leaves", "planks",
  "coal_ore", "iron_ore", "gold_ore", "diamond_ore", "emerald_ore", "redstone_ore", "lapis_ore", "amethyst_ore",
  "glow", "cobble", "deepslate", "bedrock", "obsidian", "bookshelf", "lava",
  "char_face", "char_hair", "char_head_side", "char_hoodie", "char_pants",
  "snow", "snow_side", "ice", "sandstone", "cactus_side", "cactus_top", "spruce_log", "spruce_leaves", "cherry_log", "cherry_leaves",
  "mob_pig", "mob_pig_face", "mob_wool", "mob_sheep_face", "mob_cow", "mob_cow_face", "mob_chicken", "mob_chicken_face",
  "mob_fox", "mob_fox_face", "mob_wolf", "mob_wolf_face", "mob_cat", "mob_cat_face", "mob_rabbit", "mob_rabbit_face",
  "mob_bee", "mob_bee_face", "mob_slime", "mob_magma", "mob_bat", "mob_bat_face", "mob_parrot", "mob_parrot_face",
  "mob_scholar_face", "mob_scholar_robe", "heart",
  "mob_creeper", "mob_creeper_face", "mob_charge", "mob_dragon", "mob_dragon_face", "mob_warden", "mob_warden_face",
  "mob_wither", "mob_wither_face", "sculk", "soul_sand",
] as const;
export type TexName = (typeof TEX_NAMES)[number];

const urls = TEX_NAMES.map((n) => `/textures/${n}.png`);

export function useBlockTextures() {
  const list = useTexture(urls) as THREE.Texture[];
  return useMemo(() => {
    const map = {} as Record<TexName, THREE.Texture>;
    list.forEach((t, i) => {
      t.magFilter = THREE.NearestFilter;
      t.minFilter = THREE.NearestMipmapLinearFilter;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      t.needsUpdate = true;
      map[TEX_NAMES[i]] = t;
    });
    return map;
  }, [list]);
}

useTexture.preload(urls);

// Average colors for break particles (approximate, hand-picked from the generator palettes)
export const PARTICLE_COLORS: Record<string, string[]> = {
  grass: ["#5fa83a", "#8a5a35", "#4c8a2a"],
  dirt: ["#8a5a35", "#6b4224", "#a06e45"],
  stone: ["#7f7f7f", "#6b6b6b", "#909090"],
  sand: ["#dccf9e", "#cbbd85"],
  water: ["#3d74d9", "#4a82e6"],
  log: ["#6b5232", "#4d3a22"],
  leaves: ["#3f8a2a", "#2c6a1c"],
  planks: ["#b48a55", "#6e5230"],
  coal_ore: ["#7f7f7f", "#2b2b2b"],
  iron_ore: ["#7f7f7f", "#d8af93"],
  gold_ore: ["#7f7f7f", "#fbe34a"],
  diamond_ore: ["#7f7f7f", "#5ee8e0"],
  emerald_ore: ["#7f7f7f", "#3ddc6f"],
  redstone_ore: ["#7f7f7f", "#e3261e"],
  lapis_ore: ["#7f7f7f", "#2b54d6"],
  amethyst_ore: ["#7f7f7f", "#b07cf0"],
  glow: ["#f7d27a", "#ffe9a8"],
  cobble: ["#8c8c8c", "#555555"],
  snow: ["#ffffff", "#e8eff7", "#8a5a35"],
  ice: ["#9cc8f5", "#d8ecff"],
  sandstone: ["#e0cf98", "#c9b27a"],
  cactus: ["#3e9c37", "#1f5a20"],
  spruce_log: ["#46301c", "#2e1f12"],
  spruce_leaves: ["#2d5a3a", "#f4f8fc"],
  cherry_log: ["#3b2030", "#2a1520"],
  cherry_leaves: ["#f6b8d6", "#e389b6"],
};
