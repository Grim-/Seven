# Play View (Live RPG Stage)

`PlayView.tsx` (`Play` tab → `WorldPlay.tsx` + `PlayStage.tsx` + `ExploreScene.ts`) is Seven's live RPG gameplay surface operating on a `GameSave` (separate from Worlds Editor/Codex and Chat View).
Styled as an illustrated comic/RPG stage (see `docs/play-ui-design-guide.md`): `StageBackdrop`, edge-feathered `CharacterStandee` art, `ShellFace` cards, unified bottom `PlayCardHand` (Abilities, Items, Story Deck), BG3-style `MovablePartyHud`, and story-first `MovableTargetHud`.
Modular floating Slate windows (`Character [C]`, `Equipment [E]`, `Inventory [I]`, `Classes [L]`, `Spell book [K]`) stay strictly inside Play View — never redirecting to Chat View.
Overworld camera is free by default (`cameraFollow: false`), and live DM/NPC dialogue stays decoupled inside Play View's lower comic plaques.
Works with: `game-engine-and-ecs.md`, `worlds-and-almanacs.md`, `storyboards-and-vn-stage.md`, `vfx-backdrops-and-audio.md`.
