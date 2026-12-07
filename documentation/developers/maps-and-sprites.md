# Maps & Sprite Library

Reusable Blueprint Maps (`src/engine/maps/`, `src/shared/maps.ts`) are authored in `MapScreen.tsx` (`Data → Map Editor`) with Wang terrain painting, collision layers, Tiled import, prop templates (`src/engine/mapObjects/`), zones, and spawners.
Blueprint Maps are placed inside World Places and loaded at runtime by Play View's `ExploreScene.ts`.
`TilePicker.tsx` (`components/game/TilePicker.tsx`) slices sprites/tiles directly from vault tilesheet assets and is shared across Maps, Worlds, VFX Studio, Character Studio, and the Sprite Library.
`SpriteLibraryPage.tsx` (`Data → Sprite Library`) provides a filterable, paginated browser (sidepanel filters by source, format, SVG toggle, origin, folder, sort) over all 42 built-in GPU primitives and vault images.
Works with: `worlds-and-almanacs.md`, `play-view.md`, `vfx-backdrops-and-audio.md`.
