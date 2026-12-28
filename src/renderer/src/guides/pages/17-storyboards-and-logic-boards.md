---
title: Storyboards & Logic Boards
kind: guide
section: Storyboards
order: 55
summary: Build interactive scenes with Storyboards (amber) and typed, reusable game mechanics with Logic Boards (blue).
tags: [storyboards, logic-boards, worlds, triggers, mechanics, play, scenes, choices]
---

Seven separates interactive storytelling from reusable world mechanics into two distinct, color-coded studio tabs in [Data → Storyboard Studio](seven-view:data) and inside every **World Editor**:

| | Storyboards (Amber) | Logic Boards (Blue) |
| --- | --- | --- |
| **Purpose** | Interactive visual novel scenes, branching choices, character creation, agent turns, chat handoffs | Reusable traps, locked doors, spawners, weather/map mutations, faction ripples, world automation |
| **Recipe Format** | `.storyrecipe` | `.logicrecipe` |
| **Entry & Ports** | Narrative flow (`curtain -> scene -> choice -> handoff`) | Permanent **On Trigger (`logic_root`)** root node with typed data + exec ports (`Exec`, `Triggerer`, `Source`, `Position`, `Active Map`, `World`, `Signal`) |
| **Testing** | **Run in Chat** or **Test in Play View** | **Run Live** (executes immediately on a chosen World / Active Map) or **Test Run** (side-effect-free dry-run trace) |
| **Can they call each other?** | Yes — call a Logic Board via Sub-Graph or TriggerZone | Yes — launch a Storyboard via **Invoke Storyboard** |

## 1. Storyboards (Amber)
Storyboards present interactive scenes to the player as either **Full Stage** (illustrated full-viewport stage) or **Inline Card** (compact card inside Chat). Start from any `.storyrecipe` preset on the **Storyboards** tab (**Scene / Chat Prelude**, **Branching Choice**, **Agent Character Forge**, or **Blank Storyboard**), or import a `.storyrecipe` file.

## 2. Logic Boards (Blue)
Logic Boards are typed-port visual scripts sharing the same node canvas, inline port widgets, and port-colored wires as the Map Generator and VFX Studio:

- **Permanent Root Node (`On Trigger`):** Every Logic Board begins with `On Trigger` (`logic_root`), exposing `Exec`, `Triggerer` (whoever or whatever stepped on the zone or interacted with the prop — never hardcoded to the player), `Source`, `Position` (`vec2`), `Active Map` (`mapRef`), `World`, `Signal`, and any custom board inputs.
- **Typed Port Color Legend:**
  - **Red (`Exec`):** Execution flow pulses.
  - **Cyan (`Primitives`):** `Float`, `Int`, `Bool`, `Text`, `Signal`, `Vector2/3`.
  - **Amber (`Entity`):** `Entity`, `Entities`, `Damage Type`, `Item`, `Buff`, `Creature`, `Loot Table`.
  - **Green (`World / Map`):** `Map`, `Map Graph`, `Biome`, `Weather`, `Faction`, `Place`, `World`, `Storyboard`.
- **Reusable by Design:** Wire `On Trigger.Triggerer -> Deal Damage.Target` so a trap hits any NPC, creature, or party member who triggers it. Drop **Get Player** only when you explicitly want the player. Wire `On Trigger.Active Map` into **Set Map Weather** or **Run Map Graph** to mutate the live map dynamically.
- **Properties:** Press **Properties** on the canvas toolbar for the board's own settings, the same panel the Map Generator has. Press **+** and pick any type a board can hold (a Number, Text, Item, Place, Map, Character…), or right-click a value node and choose **Make a property**. Click a property to set its name, type, default, range, section and hint; drag it onto the canvas to use its value, as many times as you like. Switch on **Exposed** and any board that runs this one with **Call Logic Board** shows it as an input, so one trap board can hit for 4 in one place and 9 in another. Storyboards keep using [variables](guide:19-storyboard-variables).
- **Maps Inside Maps:** A map that holds several maps (a town with its cellar, say) lists each of them under it in every map picker (`Town › Cellar`). Pick one to have **Get Map** read just that map, or **Run Map Graph** write onto just that one.
- **Run Live Anytime:** Click **Run Live** in the Logic Board toolbar to trigger a board directly against any World, or attach it to a **TriggerZone**, interactive prop, or **World Signal**.

## Starting and Organising Boards

Storyboards, Logic Boards, Maps and VFX share one landing page.

- **New** (on the page, or **New** in the header from anywhere) opens a picker: Blank, then every recipe grouped by category. Pick one and it opens straight away, named after the recipe.
- **Find a recipe or board:** type to search, or type `#trap` (or click a tag chip) to show only that tag. Press `/` to jump to the search, `Enter` to pick the first match.
- **Rename:** click a card's name. **Tags:** click the tag button on the card and add or remove tags; suggestions come from tags already used in that studio.
- **Select several:** click the check on a card (or `Space`), `Ctrl+click` to add one, `Shift+click` for a run, `Ctrl+A` for all shown (filter first to select just a tag). While anything is selected a click toggles. The bar at the top then tags or deletes them all at once; `Delete` deletes the selection, `Esc` clears it. Arrow keys move between cards, `Enter` opens one. The same works on the Maps, VFX and World Studio pages.
- **Inside an editor** (Storyboard, Logic Board, Map, VFX) the same name, tags and description sit at the top: click the name to rename, the tag button for tags, the page button for the description. Board renames undo with `Ctrl+Z`.
- **Saving:** A board saves every change as you make it. To keep a separate version, press the copy button beside its name in the editor (or Duplicate on its card): the copy opens, and the original stays as it was.
- **Right-click a card** for Open, Rename, Edit tags, Duplicate, Run, Copy recipe, Export and Delete. Right-click a recipe to Inspect it without making a copy.

## Working Faster on the Canvas

| Action | How |
| --- | --- |
| Add a node at your mouse | Press `Space` or right-click the canvas |
| Connect two nodes | Drag from an output port to a compatible input port |
| Cut a wire | `Alt+Click` the wire (or click the hover scissor) |
| Edit a scene's dialogue & art | Double-click the scene node (Storyboards) |
| Copy / paste / duplicate nodes | `Ctrl+C`, `Ctrl+V`, `Ctrl+D` |
| Undo / redo | `Ctrl+Z` / `Ctrl+Shift+Z` |
| Insert a board variable | Type `{{` in any text box to pick one |
| Copy as text recipe | Click **.logicrecipe** (or right-click a board card → **Copy .storyrecipe / .logicrecipe**) |

## Read Next
- [Scenes, Choices & Pickers](guide:18-storyboard-scenes-and-choices)
- [Storyboard Variables (Remembering What the Player Picked)](guide:19-storyboard-variables)
- [Launch Chat: Handing Off to an AI](guide:20-storyboard-launch-chat)
- [Using an AI Mid-Storyboard (Live Agent Turns)](guide:21-storyboard-live-agent-turns)
- [Storyboard & Logic Board Recipes (Agent Prompts)](guide:26-extend-storyboard-nodes)
