---
name: seven-data-conversion
description: >-
  Write and register a native one-time data migration/upgrader in Seven's
  `src/engine/conversions/` framework (with vault-lock safety, automatic `.zip`
  pre-conversion backup, disk verification before retiring legacy files, and
  store change notifications). Use whenever migrating, merging, moving, or
  retiring persisted Seven data formats.
---

# Seven Data Conversion Runbook

Seven has a built-in one-time data conversion system in `src/engine/conversions/`.
**Never** add ad-hoc `migrated*` booleans or silent file migrations inside store `.list()` methods.

## Reference Files
- Registry & contract: `src/engine/conversions/registry.ts`
- Runner, vault-lock check, backup zip & ledger: `src/engine/conversions/runner.ts`
- Registration entrypoint: `src/engine/conversions/index.ts`
- Existing examples: `src/engine/conversions/defs/worldEvents.ts`, `src/engine/conversions/defs/factions.ts`, `src/engine/conversions/defs/decisionsToStoryboards.ts`

## Steps

1. **Choose a unique `domain` and `id`:**
   - `registry.ts` enforces **at most one converter per `domain`** so migration chains cannot form.
   - If replacing an older converter for the same domain, replace it with one direct-to-current converter.

2. **Create `src/engine/conversions/defs/<name>.ts` calling `registerConversion(...)`:**
   - **`inspect()`:**
     - Read legacy files via `readJson` (guard array/object shapes defensively; never throw on empty/missing files).
     - Return `null` when no legacy records exist or nothing needs converting (the runner automatically stamps the ledger).
     - Otherwise return `{ affects: string[], options?, decisions? }` with exact item counts, destination paths, collision behavior, and retired legacy files.
   - **`collectBackup()`:**
     - Return `ArchiveFileInput[]` using `readBytes(filePath)` for every legacy source file AND every existing target file that may be touched, using clean relative archive names (e.g., `moduledata/...`, `worlds/<id>/...`, `storyboards/<id>.json`).
   - **`apply(choices)`:**
     - Write new/updated files via the target store (prefer preserving existing user-edited entries on ID collision unless the user chose otherwise).
     - **Verify every expected entry exists on disk** (re-reading via the store) and throw an `Error` if verification fails — **before** removing any legacy files.
     - Only after verification succeeds, retire superseded legacy files with `removePath(...)`.
     - Emit `'changed'` on both the target store(s) and the retired legacy store(s).
     - Return `{ summary: string }` describing what was converted.

3. **Register the converter:**
   - Add `import './defs/<name>'` to `src/engine/conversions/index.ts`.

4. **If retiring a legacy Data Kind:**
   - Set `inKindList: false` and `actionsStayWhenHidden: true` on the retired Kind definition so it leaves the Data Rail while existing links remain resolvable.

5. **Verify:**
   - Run `npm run typecheck:node; if ($LASTEXITCODE -eq 0) { npm run typecheck:web }` (0 errors).
   - Confirm no `console.*`, `switch`/`case`, or swallowed `catch {}`.
