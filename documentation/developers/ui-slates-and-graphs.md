# UI Primitives, Slates & Node Graphs

Shared UI primitives live in `src/renderer/src/components/ui/` and strictly follow semantic theme tokens (`tone-panel-*`, `tone-well-*`, `text-ink`, `text-dim`, `text-accent`, `border-line`, zero raw hex — see `docs/ui-ux-rules.md`).
Prefer rich searchable pickers over basic `<Select>`: `BrowsePick` (grouped + searchable), `SheetSelect` (characters + avatars), `VfxPicker`, `Segmented`, `TilePicker`, and `AudioAssetTilePicker`.
All canvas/studio editors must use Tabletop-parity Slates (`GraphCanvasSlate` + `GraphSlateStackProvider` in `components/nodeGraph/GraphCanvasSlate.tsx`): edge-snap docking, drag-to-stack tabs, header-click collapse, resize, fullscreen, and hide.
Visual graphs (`Storyboards`, `VFX Studio`) reuse `NodeGraphEditor` (`components/nodeGraph/`) with wire cutting, pan/zoom, and searchable node pickers.
Works with: `views-and-navigation.md`, `storyboards-and-vn-stage.md`, `vfx-backdrops-and-audio.md`, `characters-and-avatars.md`.
