# Characters & Avatars

Characters exist as vault Character Sheets (`src/engine/library/sheets.ts`) and World NPCs (`src/engine/worlds/npcs.ts`, `src/shared/worldNpcs.ts`), unified through `src/engine/actors/sheets.ts`.
Each sheet carries bio fields, RPG stats/ECS `game` record, `story`, `mind`, `relationships`, portrait flips, non-destructive `portraitCrop`, per-mood `expressions`, and `avatarLook`.
Avatars (`src/shared/avatars/`, `src/renderer/src/components/avatars/`) render live reactive portraits (`LiveAvatar`, `PictureAvatar`) with breathing motion, pointer lean, mood tint, scanline, and stackable shader treatments (`TreatmentStackEditor`).
`CharacterStudioView.tsx` projects sheets into `LiveAvatar` via `sheetAvatar.ts`, reuses Avatar Studio's `SettingControls`/`TreatmentStackEditor`/`MoodPad`, adds camera-to-crop framing, and embeds a live Agent Co-Pilot Slate (`character_set_expression`).
Works with: `chat-and-sessions.md`, `storyboards-and-vn-stage.md`, `play-view.md`, `portability-and-exports.md`.
