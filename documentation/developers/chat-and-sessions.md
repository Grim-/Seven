# Chat & Sessions

Chat sessions (`src/engine/sessions/`, `store/sessions.ts`, `ChatView.tsx`) drive interactive roleplay and assistant conversations across three modes: **Default**, **Tabletop**, and **Cinema** (`lib/chatViewMode.ts`).
`src/engine/chat/context.ts` builds the live system prompt from the agent, linked character sheet(s), user character, session `SessionSceneBinding` (`src/shared/almanac.ts`), world/almanac state, and active memories.
`sessions.setScene` supports explicit per-session overrides (`agentSheetMode`, `playerSheetMode`) so storyboards or scenes can switch/unset active characters cleanly.
Supports inline `ChatElements`, attachments, checkpoints/branching (`src/engine/checkpoints/`), context compaction, and live atmosphere backdrops.
Works with: `agents-and-tools.md`, `storyboards-and-vn-stage.md`, `cards-decks-and-tabletop.md`, `vfx-backdrops-and-audio.md`.
