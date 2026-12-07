# Conversions & Vault Migrations

All one-time persisted data migrations and format upgraders MUST use Seven's native framework in `src/engine/conversions/` (never ad-hoc flags or silent mutations inside `.list()`).
Register each migration via `registerConversion(...)` in `src/engine/conversions/defs/<name>.ts` and import it in `src/engine/conversions/index.ts`.
The framework enforces vault-lock safety, automatic pre-conversion `.zip` backups, on-disk verification before retiring legacy files, ledger tracking (`src/shared/conversions.ts`), and renderer UI feedback (`components/conversions/`, `store/conversions.ts`).
See `.agents/skills/seven-data-conversion/SKILL.md` for the full authoring procedure.
Works with: `vault-data-and-kinds.md`, `architecture-and-ipc.md`.
