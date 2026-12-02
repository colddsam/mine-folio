import type { CSSProperties } from "react";
import type { BlockName } from "@/data/portfolio";

type FaceTex = BlockName | "camera_top" | "camera_body" | "camera_side";
type Faces = { top?: FaceTex; side?: FaceTex; bottom?: FaceTex; front?: FaceTex };

// Some blocks look different on top / bottom.
const PRESETS: Partial<Record<BlockName, Faces>> = {
  grass_side: { top: "grass_top", side: "grass_side", bottom: "dirt" },
  grass_top: { top: "grass_top", side: "grass_side", bottom: "dirt" },
  log_side: { top: "log_top", side: "log_side", bottom: "log_top" },
  bookshelf: { top: "planks", side: "bookshelf", bottom: "planks" },
  snow_side: { top: "snow", side: "snow_side", bottom: "dirt" },
  cactus_side: { top: "cactus_side", side: "cactus_side", bottom: "cactus_side" },
  spruce_log: { top: "log_top", side: "spruce_log", bottom: "log_top" },
  cherry_log: { top: "log_top", side: "cherry_log", bottom: "log_top" },
  camera: { top: "camera_top", side: "camera_body", front: "camera_side", bottom: "camera_body" },
};

const url = (b: string) => `url(/textures/${b}.png)`;

/** A real 3D cube built from six CSS faces — light, crisp, and no WebGL needed. */
export function CssBlock({
  block,
  faces,
  size = 72,
  spin = false,
  className = "",
  style,
}: {
  block?: BlockName;
  faces?: Faces & { custom?: Partial<Record<"f" | "b" | "l" | "r" | "t" | "d", string>> };
  size?: number;
  spin?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const p: Faces = { ...(block ? (PRESETS[block] ?? { top: block, side: block, bottom: block }) : {}), ...faces };
  const side = p.side ?? "stone";
  const custom = faces?.custom ?? {};
  const bg = (k: "f" | "b" | "l" | "r" | "t" | "d", fallback: string) => ({ backgroundImage: custom[k] ?? url(fallback) });
  return (
    <div className={`cube-scene ${className}`} style={{ width: size, height: size, ...style }} aria-hidden>
      <div className={`cube ${spin ? "cube-spin" : ""}`} style={{ "--s": `${size}px` } as CSSProperties}>
        <i className="f" style={bg("f", p.front ?? side)} />
        <i className="b" style={bg("b", side)} />
        <i className="r" style={bg("r", side)} />
        <i className="l" style={bg("l", side)} />
        <i className="t" style={bg("t", p.top ?? side)} />
        <i className="d" style={bg("d", p.bottom ?? side)} />
      </div>
    </div>
  );
}

export const headFaces = {
  custom: {
    f: url("char_face"),
    t: url("char_hair"),
    b: url("char_hair"),
    l: url("char_head_side"),
    r: url("char_head_side"),
    d: url("char_face"),
  },
};
