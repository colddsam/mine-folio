"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { useEffect } from "react";
import { getLenis, setLenis } from "@/lib/scroll";
import { restoreSoundPref } from "@/lib/sound";

gsap.registerPlugin(ScrollTrigger);

export function SmoothScroll() {
  useEffect(() => {
    restoreSoundPref();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // On touch screens Lenis drives the scroll too (syncTouch). Native touch scrolling runs on the
    // compositor, a frame ahead of the shared 3D canvas, so the mob strips shook against the page;
    // driving it from the same animation frame keeps the DOM and the 3D layer in step. Nested
    // scrollers (the recipe book on phones, dialogs) keep scrolling natively.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const lenis = new Lenis({
      lerp: 0.11,
      wheelMultiplier: 0.9,
      syncTouch: touch,
      syncTouchLerp: 0.09,
      touchMultiplier: 1,
      allowNestedScroll: true,
    });
    setLenis(lenis);
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      setLenis(null);
    };
  }, []);
  // Scroll-driven animations (the Journey minecart, the About counters) measure where they start
  // and end once. Images, fonts and strips settle after that, which left the minecart running
  // ahead of the page (finishing during Hobby on phones). Re-measure whenever the page height changes.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let last = document.documentElement.scrollHeight;
    const ro = new ResizeObserver(() => {
      const h = document.documentElement.scrollHeight;
      if (h === last) return;
      last = h;
      clearTimeout(timer);
      timer = setTimeout(() => {
        getLenis()?.resize();
        ScrollTrigger.refresh();
      }, 200);
    });
    ro.observe(document.body);
    return () => {
      ro.disconnect();
      clearTimeout(timer);
    };
  }, []);
  return null;
}
