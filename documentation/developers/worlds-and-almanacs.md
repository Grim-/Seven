# Worlds & Almanacs

Worlds (`src/engine/worlds/`, `src/shared/world.ts`, `components/worlds/`) hold setting-specific Atlas maps (Land/Water Voronoi regions, places, links), World NPCs, factions (`src/engine/factions/`), world events, triggers, and per-World Storyboards.
Inside the Worlds workbench, `WorldMapView.tsx` runs in `mode="editor"` (authoring) or `mode="player"` (read-only Player Codex) — distinct from live Play View.
Almanacs (`src/engine/almanac/`, `src/shared/almanac.ts`, `components/almanac/`) track campaign calendars, clocks, cast, chronicles, and archived chat logs tied to a world or standalone story.
World knowledge, whereabouts, and timelines (`src/engine/timeline/`) feed directly into agent context and Play View state.
Works with: `maps-and-sprites.md`, `play-view.md`, `storyboards-and-vn-stage.md`, `chat-and-sessions.md`.
