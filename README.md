# Dig Down: a voxel portfolio

A 3D, Minecraft-inspired portfolio built with Next.js 16, Tailwind CSS 4, React Three Fiber, GSAP and Lenis.
Scrolling is digging: the page runs from the sky (hero) through grass, dirt, stone, deepslate and caves down to bedrock and lava (footer). A depth meter counts Y from 64 down to −64.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Make it yours

All content lives in **`src/data/portfolio.ts`**: name, bio, skills, projects, writing, awards, designs, photos, journey and contact links. It is real content, gathered from the résumé, LinkedIn, GitHub, Medium, Instagram and the design and certificate folders (December 2026).

- **Project previews:** `preview` on a project is a screenshot of its live site in `public/previews/` (1280 × 800, cropped to 16:10). It shows in a small browser frame beside the project and opens the site, or the code when there is no live site.
- **Designs:** images in `public/designs/`, listed in `designs` with a title, context, year and their width and height.
- **Contact form:** opens the visitor's email app with the message filled in (`mailto:`), so it needs no backend. Set `profile.email`.
- **Textures:** every block texture and the character skin are original pixel art produced by `node scripts/gen-textures.mjs` and written to `public/textures/`. Edit the palettes in that script and run it again to restyle the world.

## What's in it

| Section | Interaction |
| --- | --- |
| Hero ("Spawn") | A floating island that generates block by block. Drag to look around, click blocks to mine them (what you dig stays dug for the rest of your visit), poke the character to make it jump and wave. |
| About | Rotatable 3D character preview, stats shown as item stacks |
| Skills | A redstone logic board: three levers feed AND and XOR gates that light three lamps. Each lit lamp powers one skill group, whose ores drop in and can be mined for XP. "Solve it for me" lights them all. |
| Projects | A crafting table. Pick a project from the recipe book; its tech stack drops into the 3×3 grid as ingredients, the arrow fills, and the project lands in the output slot with its details and links. |
| Writing | A library bookshelf. The bound spines are real publications; pull one off the shelf and it opens on the desk as a two-page book with a Read link. |
| Achievements | A 3D chest built from CSS faces. Hover and the lid lifts a crack; open it and it rattles, the lid swings back on its hinge, light and sparkles rise, and the achievements arc out into the chest's 27-slot inventory. Pick one up to read about it. |
| Design | A gallery wall in the cave. Each design hangs in an oak item frame on a nail and swings when you hover it; very tall pieces show their top on the wall. Click one for a closer look, with previous and next (arrow keys or swipe). Looking at every piece unlocks "Art critic". |
| Videos | A listening room for youtube.com/@colddsamdev. Each video is a music disc; click a disc or drag it onto the jukebox. It spins, notes rise, and the screen tunes in through static to that video, with "Now playing" cycling colour. Press play to watch inline. |
| Hobby | A darkroom under a red safelight. Photos hang as prints on sagging drying lines. Hover one (or tap it on a phone) to develop it from pale to full tone; open it in a viewfinder with a shutter and an autofocus pull. Arrow keys or swipe move between photos. |
| Journey | A minecart line. Scrolling drives the cart (with me in it) down the rails; the rails behind it become powered and each milestone station lights its lamp as the cart arrives. Tap a year to ride straight there. Milestones live in `journey` in `src/data/portfolio.ts` (real milestones, 2021 to 2026). |
| Contact | A book & quill. Write on its two pages, then sign it: a redstone signal runs to a bell, the bell rings, and your email app opens with the message filled in. |

### The living world

- **Title screen (MineFolio).** A loading-world screen: "Loading world", what it is doing (preparing the spawn area, building terrain, growing trees, spawning mobs, lighting the sky) and a percentage, above a square of chunks around the spawn point. Everything starts black; each generation stage then spreads out from the centre as its own square (the first, grey, races ahead), so the map becomes a set of growing coloured squares with the finished white area growing last, ending as a white square framed by coloured rings. It always takes about four seconds so the world visibly loads. When it is done, "Enter with sound" and "Enter muted" appear; entering dissolves the dirt from the centre out.
- **Biomes:** Plains, Desert, Snowy taiga and Cherry grove. Each biome rebuilds the island with its own soil, trees (oak, cactus, spruce, cherry), pond (water or ice) and animals. The surface strip and its animals follow the biome too. Change biomes with the hero button, the Options menu, the **B** key, or by mining: every 15 blocks mined reshapes the island.
- **Weather:** rain, thunderstorm, snow, blizzard, sandstorm and petal breeze, limited to what suits the biome. It changes on its own every minute or so, every 8 blocks mined, or with **W**. Weather is drawn over the page and fades out as you dig underground. Lightning is a single soft flash, within WCAG's three-flashes rule.
- **Time of day** starts from the visitor's local clock (day, sunset or night) and changes with the sun/moon button or **T**. It affects the sky, the 3D lighting, the lamp glow, fireflies and the music scale.
- **Animals everywhere.** One shared WebGL canvas (`SceneLayer`) draws a 3D "habitat" strip into every section:
  - farm animals on the surface;
  - the builder mining ores with a pet wolf (Skills);
  - cats and a chicken in the workshop (Projects);
  - a librarian NPC (Writing);
  - a fox, sheep and rabbit (Achievements);
  - bats (Design and Videos);
  - a wolf, rabbit and chicken at the end of the line (Journey);
  - a parrot messenger (Contact);
  - magma cubes by the lava (footer).
  
  Click or tap any animal: it jumps, hearts float up, it makes its own call, and you feel a haptic tick. Poke a sheep to dye its wool.
- **Rooms** (`src/components/ui/Section.tsx`): each section below the hero is a room in an underground redstone base. The ground stays calm (a near-black slate with the layer's block texture at about 5%), so text always reads. A room sits dark until you arrive; then a signal runs down the wire from its lever, the section's block lights up as its lamp, the room warms with amber light, and its content is placed. Pull the lever to switch a room off and on. Content never waits on a puzzle: it is readable without playing.
- **Textures** (`scripts/gen-textures.mjs`) are original. They're built the way block textures are: tileable cluster noise with speckles, Voronoi cobbles and pebbles, layered deepslate, ragged grass caps, ores with shaded clusters, grooved bark and boarded planks.
- **Your photos:** drop image files into `public/photos/` and list them in `photos` in `src/data/portfolio.ts` with a title, place, year, an optional Instagram `post` link, optional camera `settings`, and their width and height (or just the ratio, like 3 and 2). The nine prints are from instagram.com/colddsam.
- **The big four.**
  - **Ender dragon:** circles the hero island's sky in front of the moon, passing behind the island and sweeping across; dragging the island to look around turns only the island, not the sky, wings beating (you can hear the beats when it passes close). Tap it: it roars, dives past and climbs back.
  - **Charged creeper:** a creeper roams every island. Tap it and its fuse hisses as it swells and flashes, then it blows up the blocks around it and the island shakes. Craters stay for the rest of the visit, and animals walk down into them. If lightning strikes during a thunderstorm, it becomes charged, with a crackling blue aura and a bigger blast.
  - **Warden:** the Contact room is the deep dark. Every click, tap and keystroke there is a vibration that lights the sculk sensors; make enough noise and the shrieker screams and the warden digs up right where the noise was. It is blind, so it walks toward each new vibration (tap on the left and it lumbers left; type in the form and it heads for the form), then stops and sniffs. Stay quiet for ten seconds and it sinks back down. Tap it for its sonic boom, a shock wave that rolls out along the ground.
  - **Wither:** at bedrock, a soul sand altar with three skull spots. Fill them and the wither forms, charging blue, then breaks free and hunts your cursor (on a phone, the spot you tap): it closes in, holds its ground, swoops to your other side and fires wither skulls straight at you. Move to dodge them. Hit it three times and it drops a nether star.
- **Mob physics:** gravity; automatic one-block step-ups onto blocks and ores; walls (trunks, water, two-block stacks, the island edge); soft collisions between animals and with the player; knockback when poked. Timelines use `performance.now()`, so pausing the hero canvas offscreen can't reset its animations.
- **Sound.** Everything is synthesized with WebAudio (no audio files). Every sound was rendered offline and measured (K-weighted, its loudest 100 ms), then given a target level by role, so no sound is too loud or too quiet next to the others: interface sounds sit under world sounds, and the surroundings sit well under both. Sounds go through separate interface, world, ambience and music buses into a glue compressor and a limiter. They follow what happens on screen: panned to where you clicked; block breaks sound like their material (stone, soil, wood, leaves, glass); poked animals land with a thump scaled by fall speed and size; the minecart clacks over rail joints at your scroll speed; the chest, jukebox, crafting table and bell are timed to their animations. The surroundings follow where you are: birds by day and crickets at night on the surface, bees in the cherry grove, dripping water and a low hum in the caves, lava bubbling at bedrock, and thunder that comes later and softer the farther the strike. In development, `window.__sound.measure()` re-measures every sound after an edit.
- **Haptics.** Short, distinct patterns from a light tick (rail joints) to a double pulse (something unlocked), with a short throttle so overlapping events never buzz continuously. Uses the Vibration API on Android and the switch-input trick on iOS 18+ (taps only). Toggle haptics in Options.
- **Options** (Esc or the gear button): a pause screen with three tabs. Sound and feel: each setting is a lever on a redstone board with a lamp that lights when it is on, plus a notched volume slider and a test note. World: biome cards, the weather that biome allows, and time of day on a sun and moon arc. Controls: every keyboard shortcut as a keycap, plus touch tips. Settings and the chosen biome are remembered.
- **Big screens.** Content, the HUD and the hero copy scale up at 1920, 2400 and 3200px.

The bottom **hotbar** is the navbar: click a slot or press **1–9**, **0** (the tenth slot) or **-** (the eleventh) to jump between sections. The XP bar above it shows scroll progress. **Advancement toasts** pop up for milestones (first block mined, lighting every lamp, opening the chest, crafting every project, reading every book, and so on). Sound effects are synthesized with WebAudio and stay off until the visitor turns them on.

Accessibility and performance: honors `prefers-reduced-motion` (no smooth scroll, intro or ambient motion); keyboard focus is visible; the 3D render loop pauses when the hero is offscreen; touch devices skip shadows and orbit dragging so page scrolling still works; blocks use instanced meshes.

Not affiliated with Mojang or Microsoft. All art is original.

### Between About and Skills

A real layer of rock to dig through. Hold a block to mine it; gravel and sand fall when nothing holds them up; ores drop coal, copper, iron and the odd diamond, which your cursor picks up.

## Security

Production responses carry a Content-Security-Policy (own files, YouTube thumbnails and the youtube-nocookie player only; no framing of this site), plus `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` and HSTS. They are set in `next.config.ts` and skipped in development, where fast refresh needs eval. There is no backend, no API key and no stored visitor data: the contact form only opens the visitor's own email app, and the browser keeps just the world settings (biome, weather, sound) in `localStorage`.
