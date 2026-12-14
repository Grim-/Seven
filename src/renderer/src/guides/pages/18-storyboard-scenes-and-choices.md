---
title: Scenes, Choices & Pickers
kind: guide
section: Storyboards
order: 56
summary: The core Storyboard nodes you will actually use to build visual scenes, branching choices, character selectors, and custom pickers.
tags: [storyboards, scenes, visual-novel, story-scroll, choices, character-picker, hero-select, pick-gallery]
---

Most Storyboards are built from the same handful of stage nodes. You do not need to memorize every node in the picker — get comfortable with these six and you can build almost any intro, dating sim, RPG prelude, or interactive scene.

## Visual Novel Scene (`VN`)

Use this whenever characters are talking on screen.

- **One node, whole conversation:** You do not need to chain ten separate nodes for a ten-line exchange. Double-click a **Visual Novel Scene** node and write the entire back-and-forth inside its script list.
- **Cast & expressions:** Add your cast once, pick who speaks each line, set which side they stand on (left, center, right), and swap their avatar expression/mood line by line.
- **Dynamic text:** Type `{{` anywhere in a line to drop in a variable from earlier in the board (like a character's name or a choice the player made).
- **Interactive clickable props:** Under **Stage & FX → Props**, you can place images, SVG shapes, or text directly on the scene and make them clickable. Use this for hidden-item scenes, levers, notice boards, or secret clues: a prop can branch the graph to its own output port, trigger VFX/SFX, flip a flag (e.g., pulling a dusty lever behind the bar opens a door in the next scene), or stay on stage so players can inspect several clues before moving on.
- **Reuse a World Place Stage:** Under **Stage & FX → Art & Layers → Stage Source**, switch to **From Place (`@place`)** to inherit a World Place's backdrop, camera, VFX, music, and interactive props instead of rebuilding the same room across multiple nodes. Anything you add on the node itself layers cleanly on top as a per-scene override.

## Story Scroll (`SCROLL`)

Use this when you want an illustrated story page with branching buttons at the bottom.

- **Real branches:** Each choice you add creates its own output pin on the node, so you can wire different choices to completely different scenes, outcomes, or endings.
- **Optional checks & gates:** Individual choices can require a stat check, an item, or a flag before the player can pick them — or let the DM improvise if you leave **Allow DM Improv** on.

## Question / Input (`ASK`)

Use this when you want a quick answer from the player without building a whole branching tree.

- Pick between a **text box** (e.g. *"What's your character's name?"* or *"Describe your vibe"*), **choice pills**, or a **number slider**.
- Whatever the player enters is saved straight into the variable you name (for example `concept` or `nickname`) so later scenes, AI turns, or [Launch Chat](guide:20-storyboard-launch-chat) can use it.

## Character Picker (`PICK`)

This is your **Hero Select / Date Selector / Companion Picker** node.

- **Curate who shows up:** Show all of your Character Sheets, filter by tags (like `#dateable` or `#starter`), pin favorites to the front, or blacklist sheets you don't want appearing in this scene.
- **Optional custom creation:** You can toggle on **Custom Persona** (lets the player type a concept) or **Sheet Walkthrough** if you want players to be able to make someone new instead of picking a preset.
- **Where the pick goes (important!):** Look at **Assign Selected Character To**:
  - **Player** — sets the player's character right away.
  - **Party** — adds them to the party.
  - **Variable** — saves the picked character into a variable like `date`, `rival`, or `partner` (and automatically gives you `{{date}}.name` and `{{date}}.sheet`). That's how you pick someone now and assign them to an agent later in [Launch Chat](guide:20-storyboard-launch-chat).

## Character Sheet Walkthrough (`FORGE`)

Use this when you want the player to build a **brand-new, real Character Sheet** step by step (Identity & Portrait → Calling → Stats → Gear) right inside the storyboard.

- Just like **Character Picker**, you can assign the finished sheet to **Player**, **Party**, or a **Variable** (like `created_character`) so the rest of the board — or the chat you launch into — immediately uses it.

## Pick Gallery (`PICK`)

Think of **Pick Gallery** as a visual card picker for *anything*, not just characters.

- Build hand-made illustrated cards (with custom art, text, or `@links`), or pull a live list from any Seven Kind filtered by tags (worlds, items, factions, notes — anything).
- Stores whatever card the player clicks into a variable so you can branch on it or hand it straight to the AI.

## Quick Cheat Sheet: Which Node Do I Reach For?

| What you want | Use this node |
| --- | --- |
| Back-and-forth dialogue with portraits & backdrops | **Visual Novel Scene (`VN`)** |
| Story text + branching paths (each choice goes somewhere different) | **Story Scroll (`SCROLL`)** |
| Ask a quick text question, pill choice, or slider | **Question / Input (`ASK`)** |
| Pick a Character Sheet (hero, date, rival, companion) | **Character Picker (`PICK`)** |
| Walk the player through creating a new Character Sheet | **Character Sheet Walkthrough (`FORGE`)** |
| Pick from illustrated cards of *anything* (settings, items, vibes) | **Pick Gallery (`PICK`)** |

**Next:** Learn how to pass what the player picked from one node to the next in [Storyboard Variables](guide:19-storyboard-variables).
