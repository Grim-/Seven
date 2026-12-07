# Architecture & IPC

Seven runs a three-layer Electron split: `src/engine/` (Node main process & stores), `src/shared/` (pure TS schemas, cleaners & IPC contract), and `src/renderer/` (React UI).
All renderer-to-engine calls go through the typed `engine(channel, payload)` helper in `src/renderer/src/lib/ipc.ts` against `src/shared/protocol.ts`.
Handlers are registered in `src/engine/index.ts`, which also pushes live change events (`page.changed`, `vfx.changed`, `npcs.changed`, etc.) consumed via `on(...)`.
`src/shared/` must stay Node/DOM-free so both `tsconfig.node.json` and `tsconfig.web.json` import the exact same types, ID helpers (`src/shared/ids.ts`), and cleaners.
Key rule: verify changes with `npm run typecheck:node` and `npm run typecheck:web` rather than full packaging builds.
Works with: `stores-and-state.md`, `vault-data-and-kinds.md`, `agents-and-tools.md`.
