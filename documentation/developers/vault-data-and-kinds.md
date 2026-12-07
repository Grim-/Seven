# Vault, Data & Kinds

All user content is persisted in the local/encrypted vault (`src/engine/vault.ts`, `src/engine/data/`), organized into typed Pages (`data.pages`), Folders, and binary Assets (`data.assets`).
`src/engine/library/` registers every Data Kind (`sheet`, `world`, `map`, `avatar`, `deck`, `repo`, `vfx`, game defs, etc.) with search, link resolution (`@kind:id`), and CRUD ops.
Kinds can be hidden from the Data Rail (`inKindList: false`) while staying linkable and portable (e.g. `src/engine/vfx/kind.ts`).
The renderer browses and edits Kinds through `DataView.tsx` + `src/renderer/src/components/data/` and mirrors page/asset metadata in `store/data.ts`.
Works with: `conversions-and-migrations.md`, `portability-and-exports.md`, `stores-and-state.md`.
