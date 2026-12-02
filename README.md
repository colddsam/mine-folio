# MineFolio — A 3D Voxel Portfolio

An interactive, Minecraft-inspired 3D portfolio for **Samrat Kumar Das** ([colddsam](https://github.com/colddsam)), built with **Next.js 16**, **React 19**, **Tailwind CSS 4**, **React Three Fiber**, **GSAP**, and **Lenis**.

Scrolling is digging: the page descends from the sky (`Y = 64`) through grass, dirt, stone, deepslate, and underground caves down to bedrock and lava (`Y = -64`). Every section is an interactive game mechanic rather than a static card grid, while keeping all content readable and accessible without playing.

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack, React Compiler), React 19, TypeScript 5
- **Styling:** Tailwind CSS 4, Pixelify Sans & Onest fonts
- **3D & Motion:** Three.js, React Three Fiber, `@react-three/drei`, GSAP, Lenis smooth scroll
- **Audio & Textures:** 100% procedural WebAudio synthesizer (zero audio files) and procedural pixel-art textures (`scripts/gen-textures.mjs`)

---

## Getting Started

```bash
npm install
npm run dev      # Starts dev server at http://localhost:3000
```

Other useful scripts:

```bash
npm run build    # Production build
npm start        # Start production server
npm run lint     # Run ESLint
node scripts/gen-textures.mjs  # Regenerate procedural block & skin textures
```

---

## Sections & Interactions

Sections are ordered from surface to bedrock and mapped to the bottom **hotbar** (keys `1`–`9`, `0`, `-`):

| Hotbar | Section | Depth / Mechanic |
| --- | --- | --- |
| `1` | **Spawn (Hero)** | A floating 3D island generated block by block. Drag to orbit, click blocks to mine them (dug blocks stay dug for your visit), and poke the character to make it jump and wave. |
| `2` | **About** | Rotatable 3D character preview with bio, status-effect traits, and stats displayed as item stacks. |
| — | **Strata** | A diggable rock layer between About and Skills. Hold a block to mine it; unsupported gravel and sand fall; ores drop coal, copper, iron, and occasional diamonds collected by your cursor. |
| `3` | **Skills** | A redstone logic board where three levers feed `AND` and `XOR` gates to light three lamps. Each lit lamp powers a skill group (`AI and ML`, `Web`, `Ship and design`) whose ores drop in and can be mined for XP. Includes a **"Solve it for me"** toggle. |
| `4` | **Projects** | A crafting table. Pick a project from the recipe book; its tech stack drops into the 3×3 grid as ingredients, the progress arrow fills, and the project lands in the output slot with details, live preview, and repo links. |
| `5` | **Writing** | A library bookshelf of real IEEE papers and Medium articles. Pull a bound spine off the shelf to open it on the desk as a two-page book with a read link. |
| `6` | **Achievements** | A 3D CSS-face chest. Hover to crack the lid; open it to rattle, swing the lid on its hinge, emit sparkles, and arc achievements into a 27-slot inventory. |
| `7` | **Design** | A cave gallery wall of typographic posters and lettering in oak item frames that swing on hover. Click to inspect with keyboard/swipe navigation (viewing all unlocks *"Art critic"*). |
| `8` | **Videos** | A jukebox listening room for `youtube.com/@colddsamdev`. Click or drag a music disc onto the jukebox to spin it, emit notes, and tune the screen through static to play inline. |
| `9` | **Hobby** | A red-safelight darkroom with photography prints hanging on sagging drying lines. Hover or tap to develop prints from pale to full tone, and open them in a viewfinder with shutter & autofocus pull. |
| `0` | **Journey** | A minecart rail line from 2021 to 2026. Scrolling drives the cart down the rails, powering tracks behind it and lighting milestone station lamps. Tap any year to ride straight there. |
| `-` | **Contact** | A book & quill in the deep dark. Write on its two pages and sign it: a redstone signal runs to a bell, rings it, and opens your email client pre-filled (`mailto:`). |
| — | **Bedrock (Footer)** | Lava level at `Y = -64` featuring a soul sand altar and the **Wither** boss fight. |

---

## The Living World

- **Title Screen (`MINEFOLIO`):** A ~4-second chunk-loading visualization around spawn (preparing spawn area, terrain, trees, mobs, sky lighting) with **"Enter with sound"** and **"Enter muted"** options that dissolve the dirt overlay from the center out.
- **Biomes (`B`):** Plains, Desert, Snowy Taiga, and Cherry Grove. Switching biomes rebuilds the island soil, trees (oak, cactus, spruce, cherry), pond (water or ice), and surface mobs. Every 15 blocks mined also reshapes the island.
- **Weather (`W`):** Rain, thunderstorm, snow, blizzard, sandstorm, and petal breeze (scoped to each biome), fading out as you dig underground. Cycles automatically, every 8 blocks mined, or via **W**. Lightning uses a single soft flash compliant with WCAG thresholds.
- **Time of Day (`T`):** Initializes from the visitor's local clock (day, sunset, night) and toggles via the HUD or **T**, updating sky colors, 3D lighting, lamp glow, fireflies, and music scale.
- **Animals & Habitats:** A shared WebGL canvas (`SceneLayer`) renders living 3D habitats across sections—farm animals on the surface, a pet wolf in Skills, cats and a chicken in Projects, a librarian NPC in Writing, a fox/sheep/rabbit in Achievements, bats in Design and Videos, a parrot messenger in Contact, and magma cubes by the lava. Click any animal to make it jump, emit hearts, play its call, and trigger a haptic tick (poke a sheep to dye its wool).
- **The Big Four (Bosses & Hazards):**
  - **Ender Dragon:** Circles the hero sky in front of the moon; tap it to make it roar and dive past.
  - **Charged Creeper:** Roams the island; tap it to trigger its hiss and blast craters into the terrain (which persist for the visit). Lightning strikes during thunderstorms charge it with a blue aura and a larger blast.
  - **Warden:** Lurks in the deep-dark Contact room. Clicks, taps, and keystrokes trigger sculk sensors; enough noise summons the Warden, which tracks vibrations and sinks back after 10 seconds of quiet. Tap it for a sonic boom.
  - **Wither:** At bedrock, the altar asks three questions about me, built from `src/data/portfolio.ts` (projects, achievements, papers, journey, photos, lettering), so every answer is somewhere on the site and each question links to the section that holds it. Each right answer sets a wither skull on the soul sand; wrong ones grey out. Three skulls summon the Wither. Dodge its wither skulls and hit it three times to drop a nether star; the altar then rebuilds with new questions.
- **Mob Physics:** Gravity, automatic one-block step-ups, solid block/wall collisions, soft entity collisions, and knockback using `performance.now()` timelines so offscreen pausing never resets animations.
- **Procedural WebAudio & Haptics:** All SFX and ambient soundscapes are synthesized in-browser, LUFS/K-weighted and balanced across separate interface, world, ambience, and music buses through a glue compressor and limiter, with spatial panning and material-matched block sounds. Haptics use the Vibration API on Android and switch-input taps on iOS 18+.
- **HUD, Options (`Esc`) & Advancements:** Includes a scroll-linked XP bar, depth meter, hotbar navigation, advancement toasts for milestones, and a 3-tab Options menu (Sound & feel, World, Controls). Preferences are saved in `localStorage`.

---

## Make It Yours

All portfolio content lives in **[`src/data/portfolio.ts`](src/data/portfolio.ts)** — profile, bio, skills, projects, publications, achievements, designs, videos, photos, journey milestones, and contact details.

- **Project previews:** Drop 16:10 screenshots (`1280 × 800`) into `public/previews/` and reference them via `preview` on each project.
- **Designs & Photos:** Add images to `public/designs/` and `public/photos/` and register them in `designs` and `photos` in `src/data/portfolio.ts` with dimensions or aspect ratios.
- **Contact form:** Uses `mailto:` (no backend required). Update `profile.email` in `src/data/portfolio.ts`.
- **Textures:** Original pixel-art block textures and character skins are generated by `scripts/gen-textures.mjs` into `public/textures/`. Edit the palettes there and re-run the script to restyle the world.

---

## Accessibility, Performance & Security

- **Accessibility:** Honors `prefers-reduced-motion` (disables smooth scroll, intro, and ambient motion), maintains visible keyboard focus, supports full keyboard and touch interaction, and scales cleanly up to `3200px` wide displays.
- **Performance:** Uses instanced meshes for voxel blocks, pauses the 3D hero render loop when offscreen, and skips heavy shadows/orbit dragging on touch devices to keep scrolling smooth.
- **Security:** Production responses set `Content-Security-Policy` (self-hosted assets, YouTube thumbnails, and `youtube-nocookie.com` embeds only), `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` in [`next.config.ts`](next.config.ts). There is no backend, no API keys, and no visitor tracking.

---

## License

Licensed under the [MIT License](./LICENSE).

> **Disclaimer:** Not affiliated with Mojang or Microsoft. All textures, 3D models, and synthesized audio are original works created for this project.
