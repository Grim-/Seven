# VFX, Backdrops & Audio

Seven's GPU particle engine (`src/renderer/src/vfx/`, `src/shared/vfx/`, `src/engine/vfx/`) runs PixiJS v8 emitters, ribbons, glows, sub-emitters, 42 procedural GPU primitives (`VfxTextureCache`), custom images, and tilesheet crops.
`VfxStudioView.tsx` (`Data → VFX Studio` or `openVfxStudio(...)` inside `#seven-main-workspace`) edits multi-output VFX prefabs with `NodeGraphEditor`, tabbed `VfxInspectorPanels`, and live preview.
`VisualEffectsLayer.tsx` + `ParticleEffectHost.tsx` render split-pass lighting (`MoodGlow`), continuous atmosphere/custom `vfx:<id>` particles, lens effects, stage props, and one-shot impacts across Chat, Play, and Storyboards.
`Backdrop.tsx`, `AtmosphereControl.tsx`, and 3-channel stage audio (`src/shared/audio.ts`, `store/audio.ts`, `AudioCuePanel.tsx`) unify weather, mood glow, music, ambience, and SFX.
Works with: `maps-and-sprites.md`, `storyboards-and-vn-stage.md`, `chat-and-sessions.md`, `portability-and-exports.md`.
