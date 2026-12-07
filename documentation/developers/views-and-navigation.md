# Views & Navigation

Top-level views are registered in `src/renderer/src/views/registry.ts` (`MAIN_VIEWS`) and rendered inside `<main id="seven-main-workspace">` in `src/renderer/src/App.tsx`.
The main `TitleBar` + `Taskbar` frame is permanent: studio overlays (`VfxStudioHost`, `SheetExpressionsModal`) must portal inside `#seven-main-workspace`, never over the navbar.
Non-Kind studios and libraries (`Character Studio`, `VFX Studio`, `Sprite Library`, `Storyboards`) live in the `Data` navbar hover submenu (`MAIN_VIEWS` `data.menu`), not the Kind Rail.
Keep Seven's four map/world/play surfaces distinct (see `docs/views-and-editors-architecture.md`): Blueprint `MapScreen`, World Editor, World Player Codex, and live `PlayView`.
Works with: `ui-slates-and-graphs.md`, `vault-data-and-kinds.md`, `play-view.md`.
