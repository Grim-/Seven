# Storyboards & Visual Scenes

> **Love roleplay prompts and scenarios? Now you can make them interactive, visual, reusable — and wire them straight into live AI chat or Play View.**

A Storyboard turns a static text prompt into a playable **Visual Novel scene**, a **branching point-and-click adventure**, or a **reusable scenario launcher** — complete with character standees, choices, skill checks, audio/VFX cues, live AI interjections, and automatic handoffs into Chat or Play View. Run them **Full Stage** (illustrated full-screen VN stage) or as a compact **Inline Card** right inside Chat.

<p align="center">
  <img width="100%" alt="Storyboard character selector and visual scene" src="../../media/storyboard/storyboard_character_selector.gif" />
</p>

---

## Real Example: Turning a Prompt Into "Fight Night"

Instead of copy-pasting a giant setup prompt every time you want to run a duel, you build one 4-node Storyboard and replay it forever with any cast:

| Step | What happens on screen |
| :--- | :--- |
| **1. Who Are You?** | Pick your character from tag-filtered Character Cards, walk through a guided sheet builder, or let an AI prompt forge someone new — saved to `{{player.sheet}}`. |
| **2. Who Are They?** | Pick your opponent the exact same way — saved into a board variable like `{{chosen_opponent}}`. |
| **3. Set the Scene** | Pick your opening move — e.g. *"Walk straight in"* or *"Observe quietly (DC 11)"*, which rolls a real check and splits into **Pass** and **Fail** branches. |
| **4. Launch Chat** | Opens a fresh **Tabletop Chat**, automatically sets **the agent's persona to `{{chosen_opponent}}`** and **yours to `{{player.sheet}}`**, feeds in your custom directive (*"You are roleplaying a duel between `{{player.sheet}}` and `{{chosen_opponent}}`"*), and loads a **World Place Stage** with backdrop, VFX, and audio. |

<!-- IMAGE TODO: Drop in your two "Fight Night" Storyboard Studio screenshots (Character Picker → Launch Chat with {{chosen_opponent}} and {{player.sheet}}) -->

---

## Live AI Right Inside the Storyboard

The agent doesn't have to wait until the storyboard ends — drop an **Agent Turn** node anywhere in the graph to let the AI interject, improvise, or actually build things live mid-scene.

The built-in **Agent Character Forge** recipe does this in 6 nodes: it warms up your model, asks you to pitch a character concept, has the agent call `sheet_write` to create a real character sheet on the spot, unveils them on a full splash **Character Card**, and lets you jump straight into Chat or a brand-new Play View adventure playing as them.

---

## What You Can Build With It

Storyboards come with a full **Visual Novel Director** (drag-to-place character standees, per-beat mood swaps, timeline scrubber) plus 80+ snap-together nodes:

| Category | What's in the box |
| :--- | :--- |
| **Visual Novel & Staging** | Multi-line dialogue scenes, curtains/fades, title cards, comic panels, location banners, Hades-style character splash cards, item spotlights, mood/atmosphere scopes, audio & VFX cues. |
| **Choices, Checks & Branching** | Branching choices with optional DC skill/stat/save checks, player text input, option pickers, random/shuffle-bag branches, variables (`{{var}}`), flags, and reusable **Sub-Storyboards**. |
| **Live Agent & Handoffs** | Mid-scene **Agent Turns** (with tool access & follow-ups), DM improv options on choice scrolls, and **Launch Chat / Play View** handoffs that bind personas, prompts, chronicles, and Place Stages automatically. |
| **RPG & World Hooks** | Card draws & swaps, combat triggers, damage/heal/buffs/loot/shops, inventory/XP/party changes, faction shifts, map mutations, world events, Almanac logging, and calling **Logic Boards**. |

<details>
<summary><strong>See the Visual Scene Node Editor & Isekai Storyboard Example</strong></summary>
<br />
<table>
  <tr>
    <td><img width="100%" alt="Visual Scene Node Editor" src="../../media/storyboard/storyboard_visual_scene_node_editor.gif" /></td>
    <td><img width="100%" alt="Isekai Storyboard example" src="../../media/storyboard/storyboard_isekai_example.gif" /></td>
  </tr>
</table>
</details>

---

## Shareable as PNG Cards & `.storyrecipe` Files

Export any Storyboard as a drag-and-drop **PNG card** (art, cast, and variables bundled) or copy its plain-text **`.storyrecipe`** — easy to share, version, or let an AI agent draft a new branching intro for you.

<details>
<summary><strong>Peek at a real <code>.storyrecipe</code> (World Opening: Awakening — 16 lines)</strong></summary>

```ini
[meta]
id = world_opening
name = "World Opening: Awakening"
presentation = stage
trigger = new_save
once = true

[nodes]
curtain_start: curtain "Fade From Black" curtainMode=fade_black durationMs=900
narration_wake: scene_line "First Light" text="You wake slowly, eyes blurring against morning light." moodPreset=hearth
char_setup: character_setup "Who Are You?" allowPresets=true allowAgentSynthesis=true
opening_scroll: story_scroll "First Steps" text="Voices rise from the yard below." allowDmImprov=true
  choice c_listen "Listen at the door" check=perception dc=12 outcome="You catch hurried whispers about a dispute."
  choice c_step_out "Step straight outside" outcome="You shoulder your pack and push open the door."

[edges]
curtain_start -> narration_wake
narration_wake -> char_setup
char_setup -> opening_scroll
```

</details>

### Try a Ready-to-Import Storyboard Card
Download either card below and drag it straight onto Seven ([`importable-cards/storyboards/`](../../importable-cards/storyboards/)):

| Isekai Story Intro | Dating Scenario Test |
| :---: | :---: |
| <img width="170" alt="Isekai Story Intro card" src="../../importable-cards/storyboards/storyboard_isekai_storyboard_test.png" /> | <img width="170" alt="Dating Test card" src="../../importable-cards/storyboards/storyboard_dating_test.png" /> |

---

## Related Guides

* [Storyboards & Logic Boards](../../src/renderer/src/guides/pages/17-storyboards-and-logic-boards.md) · [Scenes, Choices & Pickers](../../src/renderer/src/guides/pages/18-storyboard-scenes-and-choices.md) · [Storyboard Variables](../../src/renderer/src/guides/pages/19-storyboard-variables.md) · [Launch Chat Handoff](../../src/renderer/src/guides/pages/20-storyboard-launch-chat.md) · [Live Agent Turns](../../src/renderer/src/guides/pages/21-storyboard-live-agent-turns.md) · [Custom Nodes & Recipes](../../src/renderer/src/guides/pages/26-extend-storyboard-nodes.md)
* Dev Wiki: [Storyboards & VN Stage](../developers/storyboards-and-vn-stage.md)

---

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Visual Novel Director & interactive stage | [`src/renderer/src/components/worlds/vnDirector/`](../../src/renderer/src/components/worlds/vnDirector/) |
| All 80+ Storyboard node definitions | [`src/shared/game/storyboards/nodes/defs/`](../../src/shared/game/storyboards/nodes/defs/) |
| Built-in `.storyrecipe` presets | [`src/shared/game/storyboards/recipes/builtin/`](../../src/shared/game/storyboards/recipes/builtin/) |
| `.storyrecipe` parser & DSL | [`src/shared/graphTypes/storyRecipeDsl.ts`](../../src/shared/graphTypes/storyRecipeDsl.ts) |
| Storyboard engine store & runtime | [`src/engine/storyboards/`](../../src/engine/storyboards/) · [`src/engine/worlds/runStoryboard.ts`](../../src/engine/worlds/runStoryboard.ts) |
