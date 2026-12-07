# Portability, Cards & Bundles

`src/engine/portability/` + `src/shared/portability.ts` + `components/portability/` package any Seven content into shareable **PNG Cards** (metadata embedded in image) or **`.sevenpack` Bundles** (for large/multi-item exports).
`kindPackers.ts` recursively collects and ID-remaps linked dependencies across Kinds — e.g. exporting a Character automatically pulls its expression media, items, spells, classes, storyboards, and referenced VFX prefabs (`vfx` Kind).
`portabilityStore.ts` (`openPortableExport`, `openPortableImport`) exposes 1-click export/import from Character Studio, VFX Studio, Worlds, Data editors, and Kind lists.
Legacy/single-format exporters and crypto helpers live alongside in `src/engine/exporting/` and `src/shared/exportCrypto.ts`.
Works with: `vault-data-and-kinds.md`, `characters-and-avatars.md`, `vfx-backdrops-and-audio.md`, `game-engine-and-ecs.md`.
