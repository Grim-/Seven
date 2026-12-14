---
title: Storyboards & Logic Boards
kind: guide
section: Storyboards
order: 55
summary: How to build interactive scenes with Storyboards and behind-the-scenes game rules with Logic Boards — all in the same visual editor.
tags: [storyboards, logic-boards, worlds, triggers, mechanics, play, scenes, choices]
---

Storyboards let you connect scenes, choices, dice rolls, AI agent turns, and world changes on a visual canvas. Open them from **World Editor → Storyboards**, [Data → Storyboards](seven-view:data), or the Storyboard menu inside [Chat](seven-view:chat).

## Storyboards vs. Logic Boards

Seven uses **one editor** for two kinds of boards, and automatically tells them apart based on what you put on the canvas:

```mermaid
flowchart LR
  Start["Player action, trigger, or chat"] --> Board["Your Board"]
  Board --> HasScreen{"Shows a scene, choice, roll, or shop?"}
  HasScreen -- "Yes" --> Story["Story Board (Default)\nOpens a screen or card for the player"]
  HasScreen -- "No" --> Logic["Logic Board\nRuns silently in the background"]
```

### 1. Storyboards (Default)
Any board that shows something to the player — a visual novel scene, a branching choice, a dice/skill check, a cutscene, a shop, or a dialogue screen — is a **Story board**.

- **Interactive:** It pauses for the player to read, choose, roll, or shop, then continues down whichever path they picked.
- **Choose how it appears:**
  - **Full Stage:** Takes over the screen with illustrated backdrops, character art, and transitions — ideal for preludes, cutscenes, shops, and big story moments.
  - **Inline Card:** Appears as a compact interactive card right inside your Chat thread so you never leave the conversation.

### 2. Logic Boards (for Game Mechanics)
Any board that **doesn't** open a screen — only checks, branches, timers, and world/character changes — is automatically a **Logic board**.

- **Completely silent:** Runs instantly in the background without popping up a window or interrupting Play or Chat.
- **Easy to spot:** Marked with a cyan cog icon (**Logic board**) in the switcher and trigger pickers, where you can filter by **All**, **Story**, or **Logic**.
- **Built for game mechanics:** Use Logic boards for traps, locked doors, levers, enemy spawners, faction reputation shifts, quest flags, weather/time effects, and reusable rules.

| | Storyboard (Default) | Logic Board |
| --- | --- | --- |
| **What's inside** | Scenes, choices, dice checks, shops, dialogue | Checks, branches, variables, world & character changes |
| **What the player sees** | A Full Stage screen or an Inline Chat Card | Nothing — runs silently behind the scenes |
| **Great for** | Story beats, conversations, character creation, shops | Traps, triggers, doors, spawners, quest flags, game rules |
| **Can they work together?** | Yes — call a Logic board at any point | Yes — launch a Storyboard when a condition passes |

## Starting Quickly with Templates

Click **+ New** in the board switcher to start from a ready-made layout:

- **Scene / Prelude:** Opening curtain, visual scene, and handoff into Chat or Play.
- **Agent Character Forge:** Loads a model, has an agent build a character sheet, shows the live sheet, and hands off to Chat or Play.
- **Branching Choice:** Illustrated choice card with multiple outcomes.
- **Action / Skill Check:** Roll against a difficulty with Pass and Fail paths.
- **Trap / Hazard:** Saving throw, damage, status effect, and feedback.
- **Portal / Travel:** Send the party to another map, place, or world.
- **Merchant Shop:** Open a shop stocked from your world's catalog.
- **Event Fallout:** Update world flags, faction standings, and the chronicle.
- **Blank Canvas:** Start fresh with a single beat.

## What You Can Build With

- **Flow & Branching:** Run steps in order (`Sequence`), pick the first matching path (`Selector`), route by a variable (`Switch`), roll random paths (`Random Selector` / `Shuffle Bag`), or call another board (`Sub-Graph`).
- **Checks:** Test quest flags and variables, stats and health, items in inventory, current location, time of day, weather, or roll a skill check.
- **Story & AI Moments:** Multi-line visual novel scenes with character standees, branching choices, **Agent Turns** (let an AI agent narrate or decide mid-scene), Play dialogue, and merchant shops.
- **World & Game Mechanics:** Move the party, advance the clock, change region or map object flags, toggle map layers, spawn enemies or NPCs, control spawners, shift faction reputation, reveal lore, and log events to the Chronicle.

## Connecting Boards to Your World

Open **Board Settings** to decide when and where a board runs:

- **Target World:** Pick **Active / Running World** so a reusable board works in whichever world you're currently playing, or lock it to one **Specific World**.
- **Automatic Triggers:** Run a board automatically on **New Save**, **Enter Place**, **Arrive at Port**, **Enter Region**, **Voyage Segment**, or **When Flag Set** — or attach it directly to a map trigger, door, or object in the World Editor.
- **Reusable Sub-Graphs:** Add **Input Parameters** to a board (like a trap's damage, a shop's owner, or a flag name) so you can reuse the same Logic board or Storyboard in dozens of places with different values instead of copying it over and over.

## Working Faster on the Canvas

| Action | How |
| --- | --- |
| Add a node at your mouse | Press `Space` and start typing |
| Connect two nodes | Drag from an output dot to an input dot |
| Cut a wire | `Alt+Click` the wire (or double-click it) |
| Edit a scene's dialogue & art | Double-click the scene node |
| Copy / paste / duplicate nodes | `Ctrl+C`, `Ctrl+V`, `Ctrl+D` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Insert a board variable | Type `{{` in any text box to pick one |

## Read Next
- [Scenes, Choices & Pickers](guide:18-storyboard-scenes-and-choices)
- [Storyboard Variables (Remembering What the Player Picked)](guide:19-storyboard-variables)
- [Launch Chat: Handing Off to an AI](guide:20-storyboard-launch-chat)
- [Using an AI Mid-Storyboard (Live Agent Turns)](guide:21-storyboard-live-agent-turns)
