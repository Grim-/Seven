# Import, Export & Portability

> *(NYD — move to `documentation/tour/` when ready; relative paths below are already set for `documentation/tour/`.)*

What goes here:
- Exporting almost *anything* in Seven as a drag-and-drop **PNG Card** or **`.sevenpack` bundle** — automatically bundling linked assets, images, maps, and dependencies.
- Importing **SillyTavern** character cards & presets, Tiled maps, starter/content packs, and dropping files straight into `resources/` or onto the Seven window.

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| PNG cards, `.sevenpack` bundles & dependency packing | [`src/engine/portability/`](../../src/engine/portability/) · [`src/engine/exporting/`](../../src/engine/exporting/) |
| SillyTavern importer (engine & UI) | [`src/engine/sillytavern/`](../../src/engine/sillytavern/) · [`src/renderer/src/views/StImportView.tsx`](../../src/renderer/src/views/StImportView.tsx) |
