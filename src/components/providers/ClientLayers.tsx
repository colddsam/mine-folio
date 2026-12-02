"use client";

import dynamic from "next/dynamic";
import { useEffect, useSyncExternalStore } from "react";
import { hydrateWorld } from "@/lib/world";
import { WeatherOverlay } from "../fx/WeatherOverlay";
import { TitleScreen } from "../title/TitleScreen";

const SceneLayer = dynamic(() => import("../three/SceneLayer"), { ssr: false });

const noop = () => () => {};
let webglCache: boolean | null = null;
function hasWebGL() {
  if (webglCache === null) {
    try {
      const c = document.createElement("canvas");
      webglCache = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      webglCache = false;
    }
  }
  return webglCache;
}

/** Page-wide client layers: title screen, the shared 3D canvas for mob strips, and weather. */
export function ClientLayers() {
  const webgl = useSyncExternalStore(noop, hasWebGL, () => false);
  useEffect(() => {
    hydrateWorld();
  }, []);
  return (
    <>
      <TitleScreen />
      {webgl && <SceneLayer />}
      <WeatherOverlay />
    </>
  );
}
