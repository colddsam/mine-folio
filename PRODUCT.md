# Product

<!-- impeccable:product-schema 1 -->

Inferred from the owner's requests in the build conversation and the existing codebase (no separate interview was held; the owner delegated design decisions: "go with your design and UI/UX choice completely").

## Platform

web

## Users

Recruiters, hiring managers and prospective clients evaluating a full-stack developer and creative technologist; secondarily fellow developers and the owner's YouTube/blog audience. They arrive from a link (CV, social, video description) and want to judge craft, see projects, read writing, and make contact within a few minutes, on desktop or phone.

## Product Purpose

A personal portfolio for Samrat Kumar Das that proves craft by being a playable block-game world: every section is an interaction, not a page of cards. Success: a visitor remembers the experience, finds projects/writing/contact quickly, and gets in touch.

## Positioning

The portfolio is itself the work sample — a voxel world with a live 3D island, biomes, weather, mobs, and section-specific mini-interactions (redstone logic, crafting, bookshelf, chest loot) that a template site cannot imitate.

## Capabilities and Constraints

- Next.js 16 (App Router) + Tailwind 4 + React Three Fiber/drei + GSAP + Lenis; all textures and sounds are generated in code.
- All content lives in `src/data/portfolio.ts`; entries marked SAMPLE are placeholders.
- Contact uses `mailto:` (no backend).
- Must work on phone, tablet, laptop and very large screens; reduced motion respected; keyboard reachable.
- Original art only: no Mojang textures, names or logos; footer carries a non-affiliation note.

## Brand Commitments

- Block-game (Minecraft-like) world is binding: pixel type (Pixelify Sans) with Onest for body, block textures, game UI conventions (hotbar navigation, inventory panels, advancement toasts, options screen).
- Owner rejected: the World Tree; backgrounds filled edge-to-edge with block mosaics ("odd and awful", "too heavy").
- Owner asked for: interactive reveals instead of block backgrounds (redstone logic), a chest-opening scene for achievements, a bookshelf of books for publications, inventive treatments for projects, skills and contact; clear foreground/background separation so text always reads.

## Evidence on Hand

- Real: name, role, location are the owner's; the site itself.
- SAMPLE (must not be presented as real): projects, publications, achievements, videos, clients, stats, email. Do not invent further claims.

## Product Principles

1. The interaction is the content: every section expresses its data through a game mechanic, never through a generic card grid.
2. Content is never locked: mechanics reveal and celebrate, but everything stays readable and reachable without playing.
3. Calm ground, vivid figure: backgrounds recede; the focal object of each section carries the color and motion.
4. Every mechanic works by touch, mouse and keyboard, and degrades gracefully under reduced motion.

## Accessibility & Inclusion

WCAG AA contrast for text; full keyboard operation of every mechanic; `prefers-reduced-motion` honored; no flashing above safe thresholds.
