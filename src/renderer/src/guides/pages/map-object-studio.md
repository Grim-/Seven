---
title: Map Object Studio
section: Worlds & Maps
order: 55
summary: Author reusable map objects (doors, chests, talking statues, signposts) on a zoomable tile stage with dockable Object and Pieces slates.
tags: [map objects, props, studio, collision, footprint, interaction points, states, pieces, player view, starters, recipes]
---

## Start one

Open **Data → Map Object Studio** and press **New**. Start blank or pick from the built-in starters:

- **Doors, Containers & Lore:** Locked Door, Chest, Talking Statue, Signpost, Inscribed Plaque
- **Travel, Floors & Bridges:** Cave Entrance, Stairs / Ladder, Building Entrance, Planar Portal, Village, Wooden Bridge
- **Rest, Shops & Flames:** Campfire, Inn Bed, Merchant Stall, Torch / Brazier
- **Switches, Traps, Shrines & Obstacles:** Wall Lever, Pressure Plate, Arcane Shrine, Breakable Barrel, Destructible Barricade, Monster Nest / Ambush
- **Diegetic Devices & Vessels:** World Map, Sending Stone, Command Table, Sailing Vessel, Soul Jar / Sealing Vessel

Starters are made only from real pieces and visual states. An object with a **Description** (even with zero pieces, like **Inscribed Plaque**) automatically offers **Examine** in Play to open an illustrated Lore Folio, while pieces like **World Map**, **Sending Stone**, **Command Table**, **Shop**, **Camp Site**, **Rest Point**, and **Container** provide their own diegetic views wherever they sit — on a placed map object, a carried item, or a character.

Right-click a card to rename, tag, duplicate, export or delete it. Inside the studio, press the **Save a copy** button in the top bar at any time to branch a copy and continue editing into it.

## Stage & Object Slate

The object sits on a pannable, zoomable `32×32px` tile stage — wheel or double-click to zoom in on fine pixel art, drag empty space to pan, and toggle **Grid** in the top bar. Everything works both directly on the stage and in the dockable **Object** Slate on the right:

- **Artwork & Dimensions:** Pick artwork in one click from **Library / Sprite**, **Tilesheet**, **Disk**, or **Generate**. Drag the right, bottom, or corner handle on the stage (Shift frees aspect ratio) or scrub exact `W` and `H` pixels in the **Object** Slate, with one-click `1×1`, `1×2`, `2×2`, `3×3`, and **Own** natural-size presets.
- **Identity, Collision & Faction:** Set the object's collision type, optional owning faction, and description right at the top of the **Object** Slate.
- **Collision Footprint:** Press **Draw footprint [C]** to drag a new box across the picture, drag its handles on the stage (snaps to drawn art; hold Alt for free placement), use **Fit to art**, **Fit to base**, or **Whole picture**, or scrub exact `X / Y` and `W / H` percentages.
- **Interaction Points:** Press **Add point [I]** (or **Drop on stage**) to place diamonds where characters stand to use the object. Pick each point's action (`Any action`, piece verbs, `approach`, `interact`, `storyboard`, `inspect`, or a custom key) and scrub its `ΔX / ΔY` pixel offset.

## States

Use the state chips at the top-left of the stage or the **Visual States** section in the **Object** Slate to add flag-driven looks (such as an open door, a looted chest, or a hidden trap). Click a state to preview and edit its picture, collision, opacity, and visibility while **Base** returns to the default look. The top matching state wins; right-click a state to reorder or delete it.

## Traits & Pieces

Assign passive **Traits** and gameplay **Pieces** (such as a lock, container, mind, shop, or **Run Board**) either inside the **Traits & Pieces** section of the **Object** Slate or by opening the dedicated **Pieces** Slate on the left so you can configure multi-piece objects side by side with the stage.

## Placing & configuring on a map

When placed in **Map Studio** or **World Studio**, selecting the object opens the unified **Inspector** Slate with the same collapsible sections — scrub `X / Y` coordinates or click **Map** to place directly on the canvas, scrub `Scale`, `Turn`, and `Alpha` in one compact row, pick interaction points directly on the map, and configure visual states, traits, pieces, place entrances, flag visibility, and signal wires in one place.

## See it as a player does

Press **Player view** (or **P**) to test the object with Play's own hover card and verbs on a scratch copy without touching any world. If it has a mind, **Its mind** shows what its agent knows about itself, and you can pick a character sheet to test its actions live. Press **P** or **Esc** to return to editing.

## Share starters in a Module

A Module can add starters: list `.mapobjectrecipe` files under `mapObjectRecipes` in its `module.json` `editorExtensions`. They show in **New** while the Module is on.
