# Stores & Renderer State

Renderer state lives in focused Zustand stores under `src/renderer/src/store/` (`app.ts`, `sessions.ts`, `agents.ts`, `data.ts`, `models.ts`, `avatars.ts`, `backdrops.ts`, `vfxPrefabs.ts`, `audio.ts`, `keybinds.ts`).
`bootstrap.ts` wires engine push events (`on(...)`) into stores so changes from agents, tools, or other views propagate live without manual reloads.
View layout preferences persist via `useViewPlace` (`lib/viewPlace.ts`) and `useListPrefs` (`lib/listPrefs.ts`), while transient notifications use `toasts.ts` and `problems.ts`.
Important React 19 / Zustand rule: selectors must return stable references (use module-level `EMPTY_*` constants, never inline `?? []` or `.filter()` inside `useStore(...)`).
Cross-view handoffs use lightweight stores like `chatStoryboards.ts` and `playHandoff.ts`.
Works with: `architecture-and-ipc.md`, `chat-and-sessions.md`, `views-and-navigation.md`.
