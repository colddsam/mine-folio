"use client";

import { fx } from "@/lib/feedback";
import { profile, sections } from "@/data/portfolio";
import { scrollToId } from "@/lib/scroll";
import { Habitat } from "../three/Habitat";

export function Footer() {
  return (
    <footer id="bedrock" className="room room-bedrock relative">
      {/* lava pool */}
      {/* heat glow rising into the layer above */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-40 z-[1] h-40 bg-gradient-to-t from-[#ff6a12]/30 to-transparent" />
      <div
        aria-hidden
        className="relative z-[2] -mt-6 h-24 overflow-hidden sm:h-28"
        style={{
          clipPath:
            "polygon(0 16px,8% 16px,8% 0,14% 0,14% 24px,27% 24px,27% 8px,39% 8px,39% 0,52% 0,52% 16px,61% 16px,61% 4px,73% 4px,73% 20px,86% 20px,86% 8px,100% 8px,100% 100%,0 100%)",
        }}
      >
        <div className="lava-flow absolute inset-0" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#ffe08a]/35 to-transparent mix-blend-screen" />
      </div>
      <div className="relative pt-6 pb-40 sm:pb-36">
        <p className="content-scale relative z-[2] mx-auto mb-2 max-w-[1240px] px-5 text-[14px] text-[#b8b0c8] sm:px-8">
          A soul sand altar with three empty skull spots. Fill them and see what wakes up.
        </p>
        <Habitat
          mobs={["magma", "magma"]}
          ground={{ top: "bedrock", side: "bedrock" }}
          decor={[
            { x: -0.92, block: "lava", glow: "#ff8a3a" },
            { x: -0.8, block: "lava", glow: "#ff8a3a" },
            { x: 0.88, block: "lava", glow: "#ff8a3a" },
          ]}
          wither
          headroom={1.6}
          label="Magma cubes beside the lava at bedrock, and a soul sand altar waiting for three wither skulls"
          className="relative z-[2] mb-10 h-52 sm:h-64"
        />
        <div className="content-scale relative z-[2] mx-auto grid max-w-[1240px] gap-10 px-5 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="font-display text-[28px] text-white pixel-shadow">{profile.name}</p>
            <p className="mt-2 max-w-[38ch] text-[15px] text-white/65">{profile.role}. You reached bedrock, which means you&apos;ve seen everything.</p>
            <button
              type="button"
              onClick={() => {
                fx("levelup", "success");
                scrollToId("spawn");
              }}
              className="mc-btn mt-6"
            >
              Back to the surface
            </button>
          </div>
          <nav aria-label="Footer">
            <p className="font-display text-[15px] text-white/50">Sections</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-[15px]">
              {sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToId(s.id);
                    }}
                    className="text-white/80 transition-colors hover:text-[#ffff55]"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <div>
            <p className="font-display text-[15px] text-white/50">Elsewhere</p>
            <ul className="mt-3 space-y-2 text-[15px]">
              {profile.socials.map((s) => (
                <li key={s.label}>
                  <a href={s.href} target="_blank" rel="noreferrer" className="text-white/80 transition-colors hover:text-[#ffff55]">
                    {s.label}
                  </a>
                </li>
              ))}
              <li>
                <a href={`mailto:${profile.email}`} className="text-white/80 transition-colors hover:text-[#ffff55]">
                  Email
                </a>
              </li>
            </ul>
          </div>
        </div>
        <div className="relative z-[2] mx-auto mt-14 flex max-w-[1240px] flex-col gap-2 border-t-[3px] border-black/60 px-5 pt-6 text-[13px] text-white/45 sm:flex-row sm:justify-between sm:px-8">
          <p>
            © 2026 {profile.name}. Y −64.
          </p>
          <p>Original voxel art made in code. Not affiliated with Mojang or Microsoft.</p>
        </div>
      </div>
    </footer>
  );
}
