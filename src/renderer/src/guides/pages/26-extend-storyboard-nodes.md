---
title: Storyboard & Logic Board Recipes and Nodes
kind: prompt
section: Add-ons & Extending Seven
order: 70
summary: Generate `.logicrecipe` Logic Boards, `.storyrecipe` Storyboards, or custom board nodes with an agent. Includes live lists of every Logic node, Storyboard node, and recipe in your Seven.
tags: [extensions, storyboards, logic boards, nodes, recipes, prompt, agent, logicrecipe, storyrecipe]
---

Use the prompts below to have an AI agent write ready-to-import **`.logicrecipe`** (blue, typed-port game mechanics) or **`.storyrecipe`** (amber, interactive scenes) files, or register custom nodes in `extension.json` (`contributes.logicRecipes`, `contributes.storyRecipes`, or `contributes.nodes`).

## Prompt 1: Build a Logic Board (`.logicrecipe`)

Copy this prompt to generate a reusable, typed-port Logic Board that you can import directly via **Import Logic Board** or drop into an extension's `contributes.logicRecipes`:

```prompt:Seven_Logic_Recipe_Builder
You are writing a `.logicrecipe` file for Seven's Logic Board Studio. Output ONLY a single `.logicrecipe` document.

Rules:
- ALWAYS start `[nodes]` with `root: logic_root "On Trigger"`. Never emit floating single-node graphs.
- Wire `root.exec` into your first action/flow node, and wire `root.triggerer` into `target` inputs so the board works for any entity (NPC, creature, or player) — only use `logic_get_player` when the user explicitly asks to target only the player.
- Wire `root.activeMap` and `root.position` into map/weather/spawn/VFX nodes so the board works on whichever map it fires on.
- Set inline unwired input values using `in:<portId>=<value>` (e.g. `in:dc=13`, `in:formula="2d6"`, `in:weather=blizzard`).
- Wire explicit ports in `[edges]` using `fromNode.outPort -> toNode.inPort`.

Format:
[meta]
id = my_logic_board
name = "Readable Name"
category = mechanics # mechanics | events | hazards | travel | automation
dmCallable = true
signals = optional_signal_a, optional_signal_b
description = "One sentence explaining what this Logic Board does."

[nodes]
root: logic_root "On Trigger"
roll: logic_dice_roll "Roll 2d6" in:formula="2d6"
dtype: logic_damage_type "Piercing" in:value=piercing
mk: logic_make_damage "Make Damage"
dmg: logic_deal_damage "Spring Trap"

[edges]
root.exec -> dmg.exec
root.triggerer -> dmg.target
roll.total -> mk.amount
dtype.value -> mk.type
mk.damage -> dmg.damage

Available Logic Board nodes in this Seven installation:
{{insert:logicNodes}}

Existing Logic Recipes (do not reuse their IDs):
{{insert:logicRecipes}}
```

## Prompt 2: Build a Storyboard (`.storyrecipe`)

Copy this prompt to generate an interactive narrative Storyboard that you can import via **Import Storyboard** or drop into `contributes.storyRecipes`:

```prompt:Seven_Story_Recipe_Builder
You are writing a `.storyrecipe` file for Seven's Storyboard Studio. Output ONLY a single `.storyrecipe` document.

Format:
[meta]
id = my_story_board
name = "Readable Story Title"
presentation = stage # stage | inline
trigger = manual
description = "One sentence explaining this interactive scene."

[nodes]
curtain_1: curtain "Opening" curtainMode=fade_black durationMs=800 caption="Mist curls across the cobblestones…"
scene_1: scene_line "Arrival" text="A lantern sways above the inn door."
  line "A lantern sways above the inn door." id=l_1
choice_1: story_scroll "First Move" subtitle="Decision" text="How do you approach?"
  choice c_knock "Knock boldly" outcome="The heavy latch clicks open."
  choice c_peek "Peer through the window" check=perception dc=12 outcome="You spot two hooded figures inside."

[edges]
curtain_1 -> scene_1
scene_1 -> choice_1

Available Storyboard nodes in this Seven installation:
{{insert:boardNodes}}

Existing Story Recipes (do not reuse their IDs):
{{insert:storyRecipes}}
```
