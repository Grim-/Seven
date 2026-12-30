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

### Roll dice and go two ways
1. Right-click the canvas and add **Dice Check**. Wire `On Trigger.Exec` into it.
2. Set **Dice** (`1d20`), **To Reach** (`12`) and, if you like, a **Bonus**.
3. Drag from **Pass** to what happens on a good roll, and from **Fail** to what happens on a bad one.

**Total** and **Passed** can be wired on too, for example to deal the rolled total as damage. Use **Skill Check** instead when a character's own skill should count.

### Every question has a path for each answer
A check runs one output or the other, so you don't need a **Branch** after it. The answer also comes out as a Bool, for when you want to combine several with **And** or **Or**.

| You want | Use |
| --- | --- |
| Something to happen 30% of the time | **Chance** (**Yes** / **No**) |
| One of several paths, at random | **Random Path**, with a weight on each path |
| Every path once, in a random order, before any repeats | **Shuffle** |
| A path for each of several words | **Switch** (**Otherwise** runs when none match) |
| To know if someone has an item (and enough of it), tag or component | **Has Item**, **Has Tag**, **Has Component** |
| To charge gold, an item or both, and only when they have it all | **Pay** (**Paid** / **Can't Pay**) |
| The whole party to roll together | **Group Check**, passed by half, anyone or everyone |
| To compare numbers or text | **Compare**, **In Range**, **Compare Text** |
| To know if a setting was filled in | **Is Set** |
| Something to happen only the first time, or not too often | **Once**, **Cooldown** |
| Something to happen at the tenth wolf | **Count To** |
| Levers or runes used in the right order | **In Order** |
| A lever that goes on and off | **Toggle Flag** |
| Less damage further away, or any number turned into another range | **Map Range** |
| To open and close a path from elsewhere | **Gate** |
| To do something several times | **Repeat**, **Repeat While**, **For Each Character**; **Stop Loop** ends one early |

### Start from a recipe and set it up
Every Logic Board recipe has its own settings, so you can use one without touching its nodes.

1. On the Logic Boards page, look through **Start from**. Each card lists the settings you can change and what they start as. `empty` means there is nothing picked yet.
2. Click a recipe to open it. It is not saved, so look around as much as you like and press **Back to Studio** to leave it.
3. Press **Properties** and set what you like: the damage, the buff, the price, the message. A hint that starts with **Pick** is one the board needs.
4. Press **Save Copy to Studio** to keep it as a board of your own.
5. Attach the board to a trigger or prop. Each place you attach it can have its own values, so one chest board can fill every chest in your World. The list you pick a board from has the recipes too: picking one opens it unsaved, and **Save & Select** saves it and attaches it.

If several places share a board that remembers something (a chest opened once, say), give each its own **Remembered As** or flag, or opening one opens them all.

Recipes under **Blocks** are small ones for other boards to run with **Call Logic Board**: give a reward, bless the party, flip a switch.

### Act on anything
- **Every game piece and condition is a node.** Whatever a spell, item or lever can do, or a condition can ask, you can add to a board, including the ones your add-ons bring.
- **Targets are not only characters.** Wire a door, chest, lever or place into **Target** the same way as a creature.
- **A whole Group at once:** wire a Group, such as **Get Party**, straight into **Target** to damage, heal, buff, reward or move everyone in it. **Rolls** on the node says whether dice and loot are rolled again for each of them (**one for each target**) or once for everyone (**the same for all**). **Pay**, **Start Combat** and a few rolls take one target only.
- **Flags of one thing:** wire something into **On** on **Set Flag**, **Get Flag** or **Clear Flag** and the flag belongs to that thing, so each lever can have its own `open`. Leave it empty for a flag of the whole World.
- **Which map:** with no map set, a node uses the World's [main map](guide:05-worlds-and-maps). A board run by something on a map gets that map from `On Trigger.Active Map`. To use the map a player is on, wire the map output of **Get Player**.
- **Weather on one map:** **Set Map Weather** changes its **Target Map** and leaves the others alone, so it can snow in the pass while the harbour stays clear. Switch on **Whole World** to set the weather for every map that has none of its own, and use **Follow World Weather** to give a map the World's weather back. In a Storyboard, a World Mutation's **Atmosphere** can name a map too.
- **Signals:** **Emit Signal** runs every board that listens for that signal.

### Choose what a run starts with
- **Who sets it off:** pick any character, NPC or object in the World. Left empty, **Run Live** uses the player and **Test Run** uses a stand-in.
- **Flags that are on** (**Test Run** only): the flags this board uses are listed first, then the World's. Pick as many as you like, or type a new one. Your World's own flags are not changed.

### See what a run did
After **Test Run** or **Run Live**, the board shows the run:

- **The path it took is lit** and everything else is dimmed. A node that ran has a mark in its header; hover over the mark to read what it did. `×5` means it ran five times.
- **Wires say what they carried:** a number, a name, or `1d20 → 14` for dice that were rolled on the way. Hover over a wire to read a long value in full.
- **Results are listed in order** in a window on the canvas, problems first. Click one to go to its node.

If you change the board, the window says **Changed since this run**. Close the window to put the board back to normal.

### When something can't be done
A node that could not do its job says why, and the board carries on. After a run the problems are listed first, above what the board did. Those of **Run Live** are in **Problems** too.

A node that no longer exists (it was removed from Seven, or the Module it came from is off) stays on the board with its settings and wires, marked as missing. It works again once its Module is back on. Until then a Logic Board skips it and everything wired after it, and names it; a Storyboard goes on through **Next**.

## Starting and Organising Boards

Storyboards, Logic Boards, Maps and VFX share one landing page.

- **New** (on the page, or **New** in the header from anywhere) opens a picker: Blank, then every recipe grouped by category. Pick one and it opens straight away, named after the recipe. Recipes open unsaved: nothing is kept until you press **Save Copy to Studio** (Storyboards and Logic Boards) or **Create Map** (Maps).
- **Find a recipe or board:** type to search, or type `#trap` (or click a tag chip) to show only that tag. The names of a recipe's settings are searched too: `debuff` finds every one with a debuff to set. Press `/` to jump to the search, `Enter` to pick the first match.
- **Rename:** click a card's name. **Tags:** click the tag button on the card and add or remove tags; suggestions come from tags already used in that studio.
- **Select several:** click the check on a card (or `Space`), `Ctrl+click` to add one, `Shift+click` for a run, `Ctrl+A` for all shown (filter first to select just a tag). While anything is selected a click toggles. The bar at the top then tags or deletes them all at once; `Delete` deletes the selection, `Esc` clears it. Arrow keys move between cards, `Enter` opens one. The same works on the Maps, VFX and World Studio pages.
- **Inside an editor** (Storyboard, Logic Board, Map, VFX) the same name, tags and description sit at the top: click the name to rename, the tag button for tags, the page button for the description. Board renames undo with `Ctrl+Z`.
- **Saving:** Once saved, a board saves every change as you make it. To keep a separate version, press the copy button beside its name in the editor (or Duplicate on its card): the copy opens, and the original stays as it was.
- **Right-click a card** for Open, Rename, Edit tags, Duplicate, Run, Copy recipe, Export and Delete.

## Working Faster on the Canvas

| Action | How |
| --- | --- |
| Add a node at your mouse | Press `Space` or right-click the canvas |
| Connect two nodes | Drag from an output port to a compatible input port |
| Add a node already wired (Logic Boards, Map Generator, VFX) | Drag from an output port to empty canvas and pick one. Only nodes the wire fits are listed, each with the input it goes into; **Show all nodes** lists the rest |
| Put a node in the middle of a wire (Logic Boards, Map Generator, VFX) | Drag a node with no wires onto the wire and let go when it lights up, or click the wire and then **Insert Node** |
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
