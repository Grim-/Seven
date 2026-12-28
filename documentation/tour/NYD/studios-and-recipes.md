# Studios & Recipe Files

> *(NYD — move to `documentation/tour/` when ready; relative paths below are already set for `documentation/tour/`.)*

What goes here:
- **Map Studio & Map Generator Graphs** — Terrain painting, Tiled import, and node-graph `.maprecipe` files that both **generate new maps** *and* **mutate live maps in place** (freezing rivers, scorching terrain, flooding).
- **Map Object Studio** — Build simple props or complex interactive templates (footprints, interaction points, Pieces like a sailing/flying Vessel with its own interior map), import/export `.mapobjectrecipe` files, drop them into worlds, and share them solo or bundled with the whole world. *(Great spot for the Griffon Sailing Vessel screenshot!)*
- **World Studio, VFX Studio & Sprite Studio** + how plain-text **recipe files** (`.maprecipe`, `.storyrecipe`, `.logicrecipe`, `.vfxrecipe`, `.mapobjectrecipe`) let both creators and agents build and share fast — linking out to [Storyboards & Visual Scenes](storyboards.md), [Logic Boards](logic-boards.md), and [Characters & Avatars](characters-and-avatars.md).

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Recipe DSLs & shared graph types | [`src/shared/graphTypes/`](../../src/shared/graphTypes/) |
| Map Studio & Map Generator recipes/mutators | [`src/engine/maps/`](../../src/engine/maps/) · [`src/shared/mapGen/`](../../src/shared/mapGen/) |
| Storyboards, VFX & Map Object recipes | [`src/engine/storyboards/`](../../src/engine/storyboards/) · [`src/shared/game/storyboards/`](../../src/shared/game/storyboards/) · [`src/shared/vfx/`](../../src/shared/vfx/) · [`src/shared/game/mapObjectRecipes/`](../../src/shared/game/mapObjectRecipes/) |
| VFX Studio & Sprite Studio UI | [`src/renderer/src/views/VfxView.tsx`](../../src/renderer/src/views/VfxView.tsx) · [`src/renderer/src/views/SpriteLibraryPage.tsx`](../../src/renderer/src/views/SpriteLibraryPage.tsx) · [`src/engine/vfx/`](../../src/engine/vfx/) |
