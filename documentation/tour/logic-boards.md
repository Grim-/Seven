# Logic Boards

> **Storyboards tell a story. Logic Boards make the world *react*.**

Think of a Logic Board like a row of dominoes for your world:

**Something happens** *(step on a trap, talk to a shrine, winter arrives)* **→ check a condition → change the world.**

You snap blocks together visually — no coding — and the same board can be attached to props, map zones, buttons, world events, or fired live by an AI agent.

<p align="center">
  <img width="100%" alt="A Logic Board shifting faction power, advancing the clock, and logging the event to the Almanac" src="../../media/Map%20Studio/worldstudio_factionchangeexample.png" />
  <br />
  <sub><em>World Event / Fallout</em> — When triggered, shift the Undead Legion's power, advance time by 5 hours, and record it in the Almanac.</sub>
</p>

---

## Three Real Examples (Built Right In)

You don't even have to build from scratch — Seven ships with ready-to-use boards you can drop onto any map or inspect and tweak:

* **Spring Trap** — Someone crosses a tripwire → roll `2d6` → deal piercing damage to *whoever* stepped on it → play a spike VFX burst at that exact spot.
* **Cold Front** — Winter hits → switch the map to falling snow → run a map mutation that freezes rivers solid → log the freeze in the Almanac.
* **Locked Vault / Cursed Shrine** — Check for a key or roll a skill check → unlock a secret door, roll loot, trigger an ambush, or launch a Storyboard scene.

---

## Build Once, Reuse Everywhere

* **Works on anyone, not just the player.** Every board starts with **On Trigger**, which automatically knows *who* triggered it, *where* they stood, and *which map* they're on. Wire your trap to `Triggerer` and it works on a goblin, an NPC, or a party member just as naturally as on the player.
* **Expose custom settings.** Mark any value (like damage, loot table, or cooldown) as an exposed property — now one trap board can be a `2d6` dart trap in one room and a `6d6` fireball trap in another.
* **Attach anywhere on your map.** Wire a Logic Board to a campfire, chest, doorway, trigger zone, or world signal right inside World Studio.

<p align="center">
  <img width="100%" alt="Attaching a Logic Board preset to a campfire in World Studio" src="../../media/Map%20Studio/worldstudio_linklogicboard.png" />
  <br />
  <sub>Picking a Logic Board preset to attach directly to an object in World Studio.</sub>
</p>

---

## Storyboards vs. Logic Boards

| | Storyboards *(Amber)* | Logic Boards *(Blue)* |
| :--- | :--- | :--- |
| **Job** | Interactive scenes — dialogue, choices, portraits, narration, handing off to live chat. | World mechanics — traps, shops, loot, weather, map changes, factions, spawners, combat. |
| **Work together?** | Can run a Logic Board when you pick a choice. | Can launch a Storyboard when a rule fires. |

---

## What You Can Snap Together

Color-coded wires show what connects where (**Red** = flow, **Cyan** = numbers/text/flags, **Amber** = characters/items/buffs, **Green** = maps/weather/factions/worlds):

* **Ask & Check** — Has item, trait, or tag? Pass a skill check? Who's in radius? What time is it?
* **Flow & Dice** — Branch (`if/else`), run once, cooldowns, loops, dice rolls (`2d6`), random chance.
* **Change the World** — Damage, heal, buffs, loot, open shops, shift factions, start combat, play VFX, change weather, mutate maps, spawn enemies, advance the clock, log to the Almanac.
* **Chain Everything** — Call another Logic Board, emit a World Signal, or launch a Storyboard.

---

## Safe to Test — And Agents Can Write Them Too

* **Test Run** lets you dry-run a board and trace every step without touching your save. **Run Live** fires it right now on any world or map.
* **`.logicrecipe` files:** Every Logic Board can also be copied, shared, or saved as a tiny plain-text recipe. You never *have* to read it — it exists so an **AI agent can write a brand-new trap, weather shift, or spell mid-session and run it straight away**.

<details>
<summary><strong>Peek at a real <code>.logicrecipe</code> (the Spring Trap — 15 lines)</strong></summary>

```ini
[meta]
id = trap
name = "Reusable Spring Trap"
tags = trap, damage, piercing

[nodes]
root: logic_root "On Trigger"
roll: logic_dice_roll "Roll 2d6" in:formula="2d6"
dmg: logic_deal_damage "Spring Trap" in:type=piercing
vfx: logic_play_vfx "Spike Burst" in:prefab=slash_arc in:intensity=1.4

[edges]
root.exec -> dmg.exec
root.triggerer -> dmg.target
roll.total -> dmg.amount
dmg.next -> vfx.exec
root.activeMap -> vfx.targetMap
root.position -> vfx.position
```

</details>

<!-- IMAGE TODO: Optional short GIF of clicking "Run Live" on Cold Front and watching the map freeze in real time -->

---

## Related Guides

* [Storyboards & Logic Boards Guide](../../src/renderer/src/guides/pages/17-storyboards-and-logic-boards.md) — controls, properties, shortcuts, and testing
* [Extending Nodes & Recipes](../../src/renderer/src/guides/pages/26-extend-storyboard-nodes.md) — writing custom `.logicrecipe` boards and nodes
* [Storyboards & VN Stage Dev Wiki](../developers/storyboards-and-vn-stage.md)

---

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Logic Board editor UI | [`src/renderer/src/components/boards/LogicBoardEditor.tsx`](../../src/renderer/src/components/boards/LogicBoardEditor.tsx) |
| Node definitions (Actions, Info, Logic, Math, Boards) | [`src/shared/game/logicBoards/nodes/defs/`](../../src/shared/game/logicBoards/nodes/defs/) |
| Typed ports (Entity, Map, Faction, Weather, Signal…) | [`src/shared/game/logicBoards/ports/defs/`](../../src/shared/game/logicBoards/ports/defs/) |
| Built-in `.logicrecipe` presets | [`src/shared/game/logicBoards/recipes/builtin/`](../../src/shared/game/logicBoards/recipes/builtin/) |
| Recipe text parser & DSL | [`src/shared/graphTypes/logicRecipeDsl.ts`](../../src/shared/graphTypes/logicRecipeDsl.ts) |
| Board evaluator, live runner & dry-run trace | [`src/shared/game/logicBoards/evaluate.ts`](../../src/shared/game/logicBoards/evaluate.ts) · [`src/engine/logicBoards/runner.ts`](../../src/engine/logicBoards/runner.ts) · [`src/shared/boards/logicDryRun.ts`](../../src/shared/boards/logicDryRun.ts) |
