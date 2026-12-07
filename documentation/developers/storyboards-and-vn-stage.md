# Storyboards & Visual Novel Stage

Storyboards (`src/shared/game/storyboards/`, `StoryboardsView.tsx`, `components/worlds/`) are reusable, caller-agnostic visual node graphs built on `NodeGraphEditor` with composites, conditions, stage beats, agent turns, and sub-graph overrides.
`StoryboardEngine.ts` + `StoryboardRunner.tsx` execute boards in Chat, Play View, or headless triggers and emit a universal `StoryboardRunResult` (including `chat_handoff` target view, session agent/user character overrides, atmosphere, and chronicle).
`VisualNovelDirector.tsx` (`components/worlds/vnDirector/`) authors multi-beat `scene_line` scripts with live stage camera framing, 6-slot cast standees, expression/flip/crop overrides, props, VFX, SFX, and Tabletop-parity dockable/stackable tool Slates.
Works with: `chat-and-sessions.md`, `play-view.md`, `characters-and-avatars.md`, `vfx-backdrops-and-audio.md`, `ui-slates-and-graphs.md`.
