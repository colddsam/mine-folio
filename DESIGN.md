# Design

Documented from the code after the rooms revamp (December 2026). Product truth lives in PRODUCT.md; this file is the visual and interaction system.

## Thesis

The page is a dig. The hero is the surface: a floating 3D island in the sky. Every section below it is a room in an underground redstone base. Rooms sit dark until a signal reaches them; then the lamp lights and the room's one mechanic carries its content. Backgrounds stay calm, and the colour lives in the light and in the mechanic.

Rejected by the owner, do not reintroduce: the World Tree; backgrounds filled edge to edge with block mosaics.

## Colour

| Role | Value | Use |
| --- | --- | --- |
| Room ground | `rgb(19 20 24)`; per layer: dirt `24 18 14`, stone `20 21 24`, deep `17 18 24`, cave `14 13 20`, obsidian `18 14 24`, bedrock `14 14 16` | Section backgrounds (`.room-*`). The layer's block texture shows through at about 3 to 5%. |
| Redstone signal | `#ff3b2f` on, `#4a140f` / `#3a0f0b` off | Wires, lever knobs, logic-gate borders. Glow: `drop-shadow(0 0 3px rgb(255 59 47 / .7))`. |
| Lamp amber | `#ffc86a`, glow `rgb(255 190 100 / .15–.55)` | Lit lamps, the room glow, "Powered" labels. |
| GUI panel | `#c6c6c6` bevelled (`.mc-panel`, `.mc-slot`) | Interactive game surfaces: crafting table, chest inventory. |
| Dark panel | `#18181d` / `#1b1b20` with a 3px black outline | Readouts next to a mechanic (project details, award details, the board). |
| Paper | `#efe4c8` / `#f3ead3`, ink `#2d241a`, rule `#b8a67e` | Open books: the Writing reader and the Contact book & quill. |
| Print paper | `#eceae4`, peg `#c19a62` | Darkroom prints. |
| Safelight | `rgb(255 46 30 / .16)` | The Hobby room glow instead of lamp amber. |
| Body text on rooms | `#e6e2da` (primary), `#d7d3cc` (lead), `#bdb8b0` (secondary) | Never translucent white over texture. |
| Rarity | common `#fff`, rare `#5ee8e0`, epic `#d6a6ff`, legendary `#ffd84a` | Project titles. Tiers reuse rare/epic for goal/challenge. |

## Type

- **Pixelify Sans** (`font-display`): headings, labels, buttons, item names. Section titles `clamp(2.1rem, 5.4vw, 4rem)` with the hard pixel shadow.
- **Onest**: body copy, 15–16px, lines kept under about 62ch.
- No all-caps labels, no eyebrow kickers above headings.

## Room anatomy (`src/components/ui/Section.tsx`)

1. Heading row: **lever → wire → the section's block (its lamp) → title**, with the lead on the right from `md` up.
2. Arrival powers the room once (IntersectionObserver at 18% visible, 250ms delay). The lever switches it off and on; once touched, arrival no longer overrides it.
3. Powering on: the signal runs the wire (`steps(6)`, 400ms), the lamp lights after 400ms, the amber glow fades in, and `[data-place]` items rise in with a 60ms stagger.
4. `PowerCtx` / `useRoomPower()` lets a mechanic wait for power (the crafting table only crafts in a lit room; the bookshelf opens its first book).
5. An optional habitat strip of 3D mobs closes the room; `Y <depth>` sits bottom left.

## Mechanics

| Room | Mechanic | Rules |
| --- | --- | --- |
| Skills | Logic board | Lamp 1 = A, Lamp 2 = A AND B, Lamp 3 = B XOR C. Unpowered groups still list every skill as plain chips. "Solve it for me" sets A, B on and C off. |
| Projects | Crafting table | Each tag maps to a stable ingredient block (hash of the name). Ingredients follow a fixed pattern per count, drop in with a 120ms stagger, the arrow fills in 8 steps, then the result and details land. |
| Writing | Bookshelf and reader | Real books are coloured by kind (Paper violet, Article blue, Tutorial green) and shuffled among plain spines with a fixed seed. The reader is two paper pages. |
| Achievements | 3D chest | CSS 3D body (14 × 10 × 14 texture pixels) and lid (14 × 5 × 14) hinged at the lid's back-bottom edge; `--open` 0 to 1 drives a 100° swing. Open: rattle, latch crack, swing with a small overshoot, interior glow and light beam, sparkles, then loot arcs into 27 slots. Close: lid drops, the chest squashes once. Hover peeks the lid at 7%. The rig leans toward the pointer. A closed chest keeps a screen-reader list. |
| Design | Gallery wall | Designs hang in oak item frames (planks texture border, nail on top) in CSS columns: 2 on phones, 3 on tablets, 4 on desktop. Frames tilt a little and swing on hover; pieces taller than 2:3 are cropped to their top on the wall so the columns stay even. The viewer shows the whole piece. A cobweb with its spider hangs in the room’s top right corner (see Cobweb). |
| Hobby | Darkroom | Prints share one height (`--print-h`), width from their ratio, pegged on lines that sag (`4 + 34 × 4t(1 − t)` px). Undeveloped prints are pale and flat (`.print-img`), developing over 2.2s. Mouse hover or keyboard focus develops; on touch the first tap develops and the second opens. The viewfinder fires a shutter and a stepped focus pull on every frame. Three per line from `lg`; swipeable rows below. |
| Contact | Book & quill | Name and email on the left page, message on ruled paper on the right. Signing runs the wire to a bell, then opens `mailto:`. Validation copy names the fix. |

## Motion

- Game motion is **stepped**: levers `steps(3)`, wires `steps(6)`, the crafting arrow `steps(8)`, the book opening `steps(5)`, the lid `steps(3)`, the bell `steps(6)`.
- Content reveals use `expo.out`. Bounces are kept to item pops (`back.out`).
- `prefers-reduced-motion`: no transitions or keyframes on the redstone parts, reveals are skipped, and the crafted result shows at once.

## Sound and haptics

`fx(sound, haptic)` pairs every action: `lever`, `chime` (lamp warms up), `craft`, `page`, `chest`, `thud`, `pop`, `levelup`, `disc`, `eject`, `shutter`. Sounds stay off until the visitor enables them.

## Responsive

- Section titles sit under the lever, wire and lamp on phones, and stay on one line from `sm`.
- The hotbar holds eleven slots (26px under 360px wide, 30px under 400px, 33px on larger phones); keys 1–9, 0 and -.
- The title screen paints a solid dirt ground in the server HTML, so the site never shows before the loading screen.
- Two-column rooms from `lg`. The Skills board pairs with its lamps from `md` (board capped at 420px).
- On phones the recipe book becomes a horizontal snap strip, and the crafting slots shrink to 44px so the grid, arrow and output fit on one row.
- Grids that sit beside scrollers use `grid-cols-[minmax(0,1fr)]`, so wide children can't stretch the page.
- Hero island: the camera is framed in the right half on desktop (`setViewOffset(-0.22w, +0.06h)`); stacked layouts use the distance by aspect ratio, kept clear of the hotbar.

## Hero sky and light

- Clouds are placed by screen position (`CLOUDS` in `HeroScene.tsx`, fractions of the canvas) and stay put while the island is dragged; they only drift sideways and shrink on narrow screens.
- At night the moon light comes from in front of the island (upper left on screen), and a warm lantern light in front of the builder fades in, so the face stays readable.
- No scrollbars are drawn anywhere; every area still scrolls by wheel, touch and keys.

## Journey and Options

- **Journey** replaces Clients. A rail line (oak ties, iron rails) runs down the centre on desktop and the left edge on phones; stations alternate sides from `md`. A ScrollTrigger (`top 60%` to `bottom 60%`) writes `--p`; powered rails (gold with a redstone core) fill to `--p` and the minecart sits at `--p`, above the station lamps. Passing a station lights its lamp and plays a chime; the year buttons scroll the cart to that station.
- **Options** is a pause screen: title, a status line (biome, weather, time) and "Back to portfolio" on the dark backdrop, then creative-inventory tabs over a bevelled `#c6c6c6` panel with dark text. Toggles are levers on a dark redstone board; choices are pressed-in grey buttons with an amber ring when selected. Tabs use arrow keys and short labels on phones.
- **Hero world controls** (biome and weather) sit in the page flow between the copy and the island on phones and tablets, never over the island; on desktop they float at the island's lower right.

## Sound and loading

- **Loudness tiers** (dB, K-weighted, loudest 100 ms): hover -40; interface -26 to -28; world and animals -21 to -25; rail clacks -31; surroundings -31 to -38; rain -36 (storm -32); music notes -30. `TARGET` holds them in `src/lib/sound.ts`; `UNITY` holds each sound's measured level, and the gain applied is the difference.
- **Sound follows the scene**: pan from screen position, pitch from body size and speed, material-specific breaks, animation-timed delays (`play(kind, { x, intensity, pitch, delay, material })`).
- **Loading screen (MineFolio)**: logo and "A portfolio you can play", the percentage, then a 31 × 31 chunk map, then the current step. Every chunk starts black (`#0c0c0c`); each of 11 later stages spreads out from the centre as a square: the first (grey `#a8a8a8`) at 2.2× speed, the others trailing 0.55 apart, so the map reads as nested coloured squares with the white finished area growing last. The inner rings finish white; the outer six rings stop at earlier stages. Paced to at least ~4 s. The map is a 31 × 31 canvas (one pixel per chunk) scaled up pixelated, so it has no seams at any size. The whole title block is measured and scaled down to fit the window (logo, splash, map, buttons and note always visible), with two columns on short landscape screens.

## Phones

- Portrait (375 and 390 px): every section checked; nothing runs off either edge (measured element by element).
- On their side (`max-height: 520px` and landscape): the title screen switches to two columns (logo and buttons left, block right) and never needs scrolling, down to 568 × 320; the hotbar drops its name label and uses 36 px slots; the 3D chest uses `--u: 7px` and the darkroom prints `--print-h: 150px`, so both fit between the top bar and the hotbar.

## The big four

- All four follow the room rules: they live in the 3D scenes (hero island, habitat strips), never over text, and every one is something you do, not something that happens to you.
- **Ender dragon** (hero): an oval around the island (12 × 9 units, ~7.5 up), a faint purple sheen (`#2a1844`) so it reads on a night sky, a large invisible tap target. Tap: roar, a 3.2 s dive.
- **Creeper** (hero island, first in the mob list so phones keep it): tap lights a 1.5 s fuse (swell, white flashes), then a blast of radius 2 (3.2 if charged) breaks island blocks through `lib/boom.ts`; they regrow on the usual 7 s timer. Lightning in a storm charges it (scrolling blue `mob_charge` shell).
- **Warden** (Contact, a sculk strip): five vibrations within three seconds summon it where the noise was; it walks (1.1 blocks/s, heavy footsteps, turned about 50° so its glowing chest stays visible) toward each new vibration, measured from the tap position or the field being typed in, then faces front and sniffs. Ten quiet seconds send it back. Sonic boom: it faces you, its chest charges, then a round cyan ring.
- **Wither** (footer, `headroom={1.6}`, full size): the riddle card above the strip (`AltarRiddles`, shared state in `lib/altar.ts`) earns the skulls: three questions from three different parts of the portfolio, each with a "Look in …" link to its section. Tapping the altar itself only nudges the card and focuses its first answer. Three skulls fill the altar; it forms for 2.2 s, then hunts the cursor (a tap counts for 3 s on touch). It flies on a damped spring (k 7, damping 4.6, max 7 blocks/s): it closes in to 2.6 blocks to one side of you and 0.8 above, holds its ground when you come at it, and swoops to your other side every 6 to 9 s. Each head tracks you. It fires along the line from a head to the cursor every 1.6 to 2.3 s (1.1 to 1.8 s, all three heads at once, after two hits). Skulls fly straight with no gravity, as in the game, at 8 blocks/s (blue skulls: 15%, 4 blocks/s, bigger blast). They burst on the ground, leaving a scorch mark that fades over 6 s, on the cursor, or on the walls and ceiling of the strip. Each shot kicks it back. Hits register on press (it moves, so a release may miss) and knock it away from the side you hit. After three hits it dies over 1.6 s; the nether star drops under gravity, bounces (restitution 0.45) and floats until taken.
- Hidden 3D objects still catch taps, so anything not currently in play is unmounted rather than hidden.

## Layers and persistence

- **Sky order (back to front):** sky colour and stars, the sun or moon (`z-0`), then the 3D canvas (`z-[1]`) with clouds, dragon and island. A clear button over the sun or moon (`z-[3]`) keeps it tappable; its look is a separate `aria-hidden` layer that scales on `peer-hover`.
- **Sky things ignore the drag:** clouds and the dragon are posed against the camera's resting position, so dragging the island turns only the island.
- **Broken blocks stay broken** for the visit (mined or blown up). A broken top block lowers that column in the island's height map, so animals step down into holes.
- **Strip headroom:** `Habitat headroom={n}` shows n extra blocks of sky. The deep-dark strip uses 2.2 with a taller strip (`h-56 sm:h-72`) so the warden keeps its full size; its sonic boom is a round ring capped at 4.5× so it stays inside.
- **CSS comments must not contain straight apostrophes:** the stylesheet parser in this toolchain reads them as the start of a string and silently drops the next rule. Use ’ instead.

## Strip sky (nothing cut off)

- Every habitat strip has extra sky above its ground (`Habitat` adds `paddingTop`: 56 px, plus 90 px per unit of `mobScale` above 1). It sits in the page flow, so it never covers text, and animals keep their size: the scene is sized from the strip minus that sky.
- Measured clearance: scale-1 strips show 3.2 to 3.4 blocks above the ground (a poked animal plus its hearts reach about 2.9); the 1.5× Hobby strip shows 4.2 (needs 3.4); the 1.7× bat strip shows about 4.8 (needs up to 4.7).
- Hearts rise at 0.6× speed in the strips (`HeartsProvider rise`), full speed on the island.
- The 3D library only reacts to clicks whose target is the strip box itself, so the strip box must keep pointer events.

## The layer between About and Skills (`Strata`)

- Three rows of blocks on a canvas (40 px; 32 px under 640 px wide), the same seeded layout every visit: dirt and gravel on top, stone and ores below, a diamond every 29 columns.
- Hold to mine. Time to break is the block's hardness (dirt 0.4 s, stone 0.9 s, ores 1.1 to 1.6 s). A crack grows pixel by pixel, with a hit sound and tick haptic every 0.22 s. Sliding onto another block starts over on it, as in the game.
- Gravel and sand fall (20 blocks/s²) when the block under them goes; the whole column falls and lands bottom up, with a thud. Dirt and stone stay where they are.
- Ores drop items that pop out, bounce (restitution 0.35), bump into the underside of blocks and settle. The cursor pulls them in within 1.6 blocks once they are half a second old; a tap picks one up on touch. A diamond unlocks “Diamonds!”.
- The cursor over the layer is the pointer (hand), like every other interactive thing on the page.
- Keyboard: the canvas takes focus, arrow keys move the outline, Space or Enter mines. It only animates while on screen.
- Mobs (block units, the same solid blocks, the band floor, and the top of the canvas as a ceiling; 37 blocks/s²):
  - Slime (0.6 blocks): hops every 0.9 to 2.3 s toward the cursor, up to 1.25 blocks but never higher than the space above it. So it can leave a one-block hole but not a two-block one. It squashes on landing and stretches on take-off. A tap splits it into two 0.32 halves thrown apart; a tap on a half leaves a slimeball. A new slime drops in 18 s after the last one is gone.
  - Silverfish: wander at 1.5 blocks/s and run at 3.2 from a cursor within 1.6 blocks. On meeting stone they burrow into it (35%) and hide there. Some stone already hides one (seeded, 12% of the lower rows); it breaks in 0.45 s and lets the silverfish out.
  - A falling block that lands on a mob lifts it onto the block.

- The Wither’s strip is a closed box measured from the camera each frame (its ceiling and side walls on the plane it flies in). The body is kept 1.45 blocks from the walls and 2.95 below the ceiling (heads, hover bob and firing jolt included), and bounces off them (restitution 0.3). A knock into the ceiling sends it back down.
- The loading screen title (`TitleLogo`) is drawn once on a canvas in the style of a block-game title, with our own 7-row pixel capitals for MINEFOLIO. It has a cobblestone face (Voronoi stones with dark cracks), lighter toward the top, with a bright top bevel and darker bottom and right edges. A 9-pixel dark extrusion drops below the letters and leans toward the middle (perspective), and a 1-pixel black outline runs around everything. It is drawn at 4× and shown smaller, so it stays sharp. Its width is `min(clamp(17rem, 62vw, 36rem), 70svh)`, and the real word stays in the `h1` for screen readers.
- The splash is centred near the right end of the letter faces, low down (86% across, 70% down the drawing, since the extrusion fills the bottom third), as in the game. It overlaps only the bottom of the last letters and runs a little past the word.

## Scroll performance rules

- Never write CSS variables, classes or styles to `<html>` or `<body>` on scroll or per frame: every element inherits from the root, so each write restyles the whole page (the weather fade did this and dropped About to 16 fps). Set the value on the few elements that use it, and skip writes when the value hasn't changed.
- Scroll-driven animations (the Journey minecart, the About counters) re-measure whenever the page height changes (`ScrollTrigger.refresh()` from a ResizeObserver in `SmoothScroll`), so late-loading images never leave the cart running ahead.
- The warden only hears taps and keys made inside the Contact room, not anything that happens to be on screen with it.
- Phones: Lenis drives touch scrolling too (`syncTouch`), so the page and the shared 3D canvas (all mob strips, the About character) move in the same animation frame; native touch scrolling ran a frame ahead and made the strips shake. The shared canvas is `100lvh` tall so the address bar never resizes it. Nested scrollers (the recipe book on phones, dialogs) scroll natively (`allowNestedScroll`). Anything dragged by touch must opt out: the jukebox discs carry `data-lenis-prevent-touch`; the hero island and the About character carry `data-lenis-prevent-horizontal`, so a sideways swipe turns them and an up-down swipe scrolls the page.
- The hero island rotates by touch as well as by mouse. On touch screens the tilt range is narrow, and `.hero-canvas canvas` keeps `touch-action: pan-y` (three's OrbitControls would otherwise set `none` and trap the page).
- The hero's island canvas pauses once less than 40% of the hero is on screen (it keeps showing its last frame), so it never renders at the same time as the page's shared 3D layer for long.

## Room seams: the floor meets the next room

A room with a mob strip has no bottom padding: its ground sits directly on the next room's top edge. The ground is two blocks deep (dirt under grass and snow, the same block otherwise), because the strip's tilted camera sees below the first layer. The room's depth readout ("Y -32") sits at its top-left in those rooms, and at the bottom-left in rooms without a strip.

## Narrow screens: nothing wider than the screen

- Hobby (darkroom): below 1024 px the prints no longer scroll sideways on a shared line. Each hangs from its own short sagging cord with two nails, and they wrap: one per row on phones, two on tablets. Desktop keeps the shared line. A print’s height is `min(var(--print-h), (100vw − 96px) × h / w)`, so no photo shape can be wider than the screen.
- Writing shelf: the grid column is `minmax(0, 1fr)` and the decorative filler books may shrink (to 3 px), so the shelf fits a 320 px phone with every real book at full size.
- Hotbar: slots are 29 px under 360 px wide (32 px from 360, 36 px from 400).
- Checked: page width equals screen width at 320, 375, 414 and 768 px.

## Cobweb (Design room)

- `Section decor` renders a layer at room level, outside the content column, inside the room’s `PowerCtx`. The Design room uses it for `fx/Cobweb.tsx`.
- The web is spun in the top right corner between ceiling and wall: 12 radials, a continuous spiral with a few broken pieces, and a frame thread, all springs (Verlet, 8 passes at 120 Hz). It is drawn as crisp pixel threads on a small canvas scaled up pixelated (2 px cells, 3 px from a 190 px web).
- **Never over text:** its size and the spider’s drop are measured from the room on every resize. If the margin beside the content is at least 150 px, the web fills it (up to 300 px). Otherwise it fits the room’s top padding. The spider drops only to 18 px above the first heading or content box in its column, and below the heading line it swings at most 12 px either side (or across the whole margin when there is one). Checked from 320 to 2560 px wide: no overlap, and the page is never wider than the screen.
- **Play:** a mouse brushing through bends the threads around it, and each ring plays its own pentatonic note, so a sweep strums the web like a harp. A tap plucks the nearest thread; the spider feels it, runs out along that radial, bites, and walks back to the hub (the first catch unlocks “Web designer”). Tap the spider and it drops on its silk with a yo-yo bounce, dangles, then climbs back. Drag it to swing it. Left alone, it now and then strolls out along a thread or lowers itself a little.
- **Light:** in an unpowered room the silk is faint and only the red eyes glow. Once the room is lit, the silk warms and dew on the spiral glints amber.
- **Keyboard:** “Pluck the cobweb” plucks a random thread; the spider button drops it or calls it back up. Under reduced motion the web is still, and the spider simply hangs or sits on the hub.
- The loop runs only while the web is on screen, and sleeps once everything is still.
- **More webs:** `<Cobweb side="left" />` hangs a second web in the top left corner, only where the left margin is at least 150 px wide (it hides itself otherwise). Threads that would cross the depth readout (`[data-depth]`) are left out, so the web is spun around “Y -24” and the spider only runs along threads that are actually there.
- **Dangling spiders** (`fx/Danglers.tsx`): 2 on phones, 3 under 1100 px, 4 above, each on its own thread from the ceiling. A spider hangs only where the column below it is measured clear of text and content, never under a corner web, and at least 70 px from the next one. It bobs slowly. A cursor or finger nearby sends it zipping up its thread (facing up), and it lowers itself back down after 2 to 4 s. A tap on one gives a tiny pop. These are decorative (`aria-hidden`), and they hang still under reduced motion.
- Checked pixel by pixel from 320 to 2560 px wide: no drawn web, thread or spider pixel lands on text, a heading item, the depth readout or the gallery.
- Gallery frames swing with `overwrite: "auto"`. With `true`, hovering a frame while the room was still lighting up killed its fade-in and left it stuck nearly invisible.
- The Design room’s floor strip is slimes on lamplit cobblestone. Before, it matched the Videos strip below it (bats on deepslate), so the same mobs showed twice in a row.

## Corner webs and fireflies (Design room, floor)

- `fx/Fireflies.tsx`, through `Section decor`. A web in each bottom corner, where the cave wall meets the floor, each with its spider waiting at the hub. The floor line comes from the mob strip camera (the top of the ground blocks sits about 1.2 blocks above the strip bottom), so the webs stand on the cobblestone. Each web is sized to the empty space in its corner (up to 240 px, at least 70 px, or it is left out), so it never covers text or a poster. `spin()` in `Cobweb.tsx` builds these upward from a floor line.
- Fireflies in lamp amber drift about the floor below the gallery (3 on phones, 4 on tablets, 6 on wide screens), pulsing, and slide out of any line of text. They are drawn to a cursor or finger, like moths to a light, so you can lead one into a web or away from it.
- A firefly that touches a thread sticks and struggles, and the web shakes. The spider feels it, runs out along the radial and wraps it in silk. Wrapped ones stay in the web as small silk bundles, and a new firefly drifts in from the side. Tap a stuck firefly before the spider gets there to free it: the thread snaps, the firefly escapes upward, and “Firefly rescuer” unlocks. The spider later walks out and spins the broken thread again. Brushing the threads with a mouse plays soft notes. Tapping a spider sends it off for a look around.
- For keyboards, a button that shows itself only when focused sends a firefly toward a web, or frees the one that is caught.
- Checked at 320, 375, 768, 1024, 1366, 1920 and 2560 px: no drawn pixel over text or a poster, and no sideways scroll. The loop runs only while the floor is on screen.

## Garden (Hobby room)

- `fx/Garden.tsx`, through `Section decor`. Flowering vines are Verlet chains (9 px links, 12 px from 1024 px wide) hanging from the ceiling in measured gaps (3, 4 or 5 of them), plus a long vine down each side margin that is at least 90 px wide. Each one hangs only to 16 px above the first heading item or content in its column. A wind gust passes every 6 to 11 s.
- A mouse brushing through pushes the links aside, with a soft leaf rustle. Buds open in three stepped stages (bud, half, full) on hover or tap, and most open on their own, one after another, when the safelight comes on. Tapping an open flower drops its petals and closes it. Colours: hibiscus red, pink, white, yellow, violet.
- Butterflies (3 on phones, 4 under 1100 px, 6 above) are DOM buttons with pixel SVG wings that flap in `steps(2)` (fast in flight, slow at rest). They fly between empty spots, chosen away from text and photos, and settle on open flowers. They may cross a photo but are slid out of any line of text. Holding the pointer or a finger still in an empty spot for about 1 s brings one to land on it. A fast pass close by startles them.
- **Photographing:** tapping a butterfly fires the viewfinder snap (white corner brackets and a flash, `steps(6)`) and the shutter, and logs its species. The five are butterflies found around Kolkata: plain tiger, blue tiger, common jezebel, lime butterfly and common grass yellow. All five unlock “Wildlife photographer”. Next to “Develop all”, `ButterflyNotes` shows the count and has a “Photograph a butterfly” button for keyboards (it takes the one nearest the middle of the screen).
- Checked from 320 to 2560 px: no vine or flower pixel on text or prints, and no butterfly centre over text in 570 samples. The vines and butterflies run only while the room is on screen.
