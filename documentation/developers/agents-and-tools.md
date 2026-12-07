# Agents, Modules & Tools

Agents (`src/engine/agents/`, `AgentsView.tsx`, `store/agents.ts`) combine a persona prompt, model, reasoning style, linked character sheet(s), look/avatar, permissions, and enabled modules.
Tool capabilities live in modular plugins under `src/modules/` (e.g. `core`, `story`, `world`, `play`, `image`, `backdrop`, `board`, `cards`, `dnd`, `ui`, `web`, `python`, `shell`).
Interactive agent UI prompts (choices, rolls, pickers) reuse `UiAccess.ask()` in `src/modules/ui/` paired with `src/renderer/src/components/uiRequests/`.
Supporting automation systems include reusable `skills.ts`, scheduled `routines/` & `reminders/`, and per-agent `toolsets/` and `permissions/`.
Works with: `chat-and-sessions.md`, `local-models-and-servers.md`, `characters-and-avatars.md`.
