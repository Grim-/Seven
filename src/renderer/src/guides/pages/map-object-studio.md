---
title: Map Object Studio
section: Worlds & Maps
order: 55
summary: Make reusable map objects (doors, chests, talking statues, signposts) by drawing their footprint and points on the picture.
tags: [map objects, props, studio, collision, footprint, interaction points, states, pieces, starters, recipes]
---

## Start one

Open **Data → Map Object Studio** and press **New**. Start blank or pick a starter:

- Locked Door, Chest, Talking Statue, Cave Entrance, Campfire
- Merchant Stall, Village, Signpost, Breakable Barrel

Starters are made only from real pieces. Some need one thing from you: Cave Entrance needs the map it goes to, Merchant Stall and Breakable Barrel need a loot table, and Signpost needs its text.

Right-click a card to rename, tag, duplicate, export or delete it. Select several cards to delete them together.

## Click the thing you want to change

The object fills the studio on the map's tile grid, so you can see how many tiles it covers. Everything is set on the thing itself: click it and its chips appear right on it. Right-click gives the same choices.

- **The picture:** **Picture** changes it (a Seven picture or a sprite-sheet frame, a tilesheet tile, a file from disk, or a generated one). Drag its right or bottom edge to resize it; it keeps its shape (hold Shift to stretch) and snaps to tiles. **Own size** puts it back.
- **The footprint** (dashed): its chips set how it blocks movement (Solid, Passable, Bridge or Water) and fit it: **Fit to art** trims see-through margins, **Fit to base** takes the lower part of the art so characters can walk up to it, **Whole picture** covers it all. Drag it to move it, its handles to shape it; it snaps to the art (hold Alt to place it freely).
- **A point** (diamond), where a character stands to use it: its chip picks which action it is for. Drag it to move it; Delete removes it.

Use **Draw footprint [C]** to drag a new footprint across the picture, and **Add point [I]** to drop a point. Esc goes back to Select.

## States

The chips at the top left are its states. **+** adds one, such as an open door or an empty chest. Click a state to see it: its **When…** chip sets the flag it waits for, and while it is picked, changing the picture or the footprint's collision changes that state. **Base** goes back to the object's own look. The first state that matches wins; right-click a state to move it earlier or later.

## Pieces, storyboard and links

The row along the bottom shows what it does:

- **Pieces:** what it does in play, such as a lock, a mind, a shop or a way to another map. Click one, or **+**, to open the Pieces drawer beside the object; drag its edge to widen it, and Esc closes it.
- **Storyboard:** what happens when it is used.
- **Link:** the page or sheet it opens.

Every change saves by itself, and **Ctrl+Z** / **Ctrl+Y** undo and redo. Placing the object on a map, in Map Studio or a World, copies all of it.

## Share starters in a Module

A Module can add starters: list `.mapobjectrecipe` files under `mapObjectRecipes` in its `module.json` `editorExtensions`. They show in **New** while the Module is on.
