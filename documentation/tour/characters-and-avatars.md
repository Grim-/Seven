# Characters & Avatars

> **Living portraits, moods, visual effects, memories, and optional RPG stats — shared by both your story's cast *and* your AI agents.**

<!-- IMAGE TODO: Swap with a clean wide shot of Character Studio when ready -->
<p align="center">
  <img width="100%" alt="Character Studio example" src="../../media/storyboard/character_editor_example_alistair.gif" />
</p>

---

## Live Avatars (For Characters *and* Agents)

Both story characters and everyday AI agents use the exact same live portrait stage — with breathing motion, cursor lean, mood tinting, and optional scanlines.

### Four Avatar Styles
* **Picture** — Images, GIFs, or video clips, with per-mood expressions, non-destructive cropping, flips, and frame sequences.
* **Animated SVG** — Crisp vector art that moves and reacts live to mood and activity at any size.
* **Glyph** — Animated text / kaomoji frames (e.g. `( • _ • )`) that can even mix in images, GIFs, or video per frame.
* **Lattice** — Procedural geometric art that shifts motion and colour with state.

<table>
  <tr>
    <td align="center"><img width="190" alt="Live reactive avatar" src="../../media/avatar/avatar.gif" /><br /><sub>Live Avatar</sub></td>
    <td align="center"><img width="190" alt="Laughing Man SVG avatar" src="../../media/avatar/avatar_laughingman.gif" /><br /><sub>Laughing Man</sub></td>
    <td align="center"><img width="190" alt="Ramiel SVG avatar" src="../../media/avatar/avatar_ramiel.gif" /><br /><sub>Ramiel</sub></td>
    <td align="center"><img width="190" alt="Winter Ice SVG avatar" src="../../media/avatar/avatar_winterice.gif" /><br /><sub>Winter Ice</sub></td>
  </tr>
</table>

---

## Moods, Reactions & Visual Effects

Avatars react live to what's happening in chat, storyboards, cards, and combat:

* **Moods & Expressions** — Six core moods (**Idle**, **Happy**, **Laughing**, **Sad**, **Angry**, **Glitched**) on a 2D energy/warmth pad. Attach separate expression art per mood and portraits swap automatically.
* **Live Activity** — Agents visibly show when they're **listening**, **thinking**, **talking**, or **using a tool**, complete with a compact status badge.
* **Reactions & Combat FX** — One-shot **Hit**, **Heal**, and **Crit** clips paired with shake, flash, pulse, glow, wobble, and glitch animations triggered by damage, healing, cards, or errors.
* **Stackable Visual Treatments** — Layer live filters right on top of any avatar: **Broadcast**, **Chromatic**, **Glow**, **Hologram**, and **VHS**.

<!-- IMAGE TODO: Add a quick GIF/grid showing Hologram / VHS / Chromatic treatments and Hit/Heal/Crit test FX -->

---

## Inside Character Studio

Open **Data → Characters** (or **Character Studio**) to edit everything about a character in one live-saving workspace:

* **Bio & Dynamic Rolling** — Custom fields support `@` links. Put `@repo:` random tables inside fields like Hair or Traits to roll a fresh variant every time you meet them.
* **Portraits & Inline Art Gen** — Crop, flip, assign per-mood expressions, or click a portrait field to generate art locally straight from the sheet's details.
* **Mind** — Set how an agent *thinks* and *speaks* when wearing the character (reasoning style, founding memories, speaking style).
* **Story, Knowledge & Relations** — Track story threads, session history, what this character knows, and ties to other characters or factions.
* **Optional RPG Mechanics** — Turn on stats, classes, traits, abilities, spells, gear, and HP whenever you want them — shared seamlessly with World NPCs in Play View.
* **Built-In Agent Co-Pilot** — Pop open a side-pane agent inside the studio to brainstorm together or let it live-switch expressions while you build.

<details>
<summary><strong>See Mind & Reasoning Style in action</strong></summary>
<br />
<img width="100%" alt="Reasoning style for characters" src="../../media/character/reasoning_style_characters.gif" />
</details>

<!-- IMAGE TODO: Add screenshots of inline portrait generation and a Play View character standee in dialogue -->

---

## Even Objects Can Be Characters

Because Seven builds things from **Pieces**, you don't need a full character sheet to talk to something. Give a **sword, locked door, statue, or ship** a **Mind** piece and it automatically knows what it is, what faction it belongs to, and what it can do (like unlocking itself if you talk it round).

---

## What You Can Use This For

* **RPG & Visual Novel casts** with mood-swapping expressions, combat hit/heal VFX, and shared stats across Chat and Play View.
* **Expressive AI companions** with Hologram/VHS animated avatars that show when they're thinking or running tools.
* **Endless NPC archetypes** — one *"Travelling Merchant"* sheet wired to random tables that comes out fresh every session.
* **Importing existing characters** — drag in SillyTavern character cards/presets or Seven PNG cards straight onto the window.

---

## Try Some Avatar Cards

Download any PNG below and drag it straight onto Seven (more in [`importable-cards/avatars/`](../../importable-cards/avatars/)):

| Crystal Ouroboros | Armillary Sphere | Upright Grimoire | Relic Zweihander | Pixel Pet |
| :---: | :---: | :---: | :---: | :---: |
| <img width="135" alt="Crystal Ouroboros" src="../../importable-cards/avatars/avatar_crystal_ouroboros.png" /> | <img width="135" alt="Armillary Sphere" src="../../importable-cards/avatars/avatar_armillary_sphere.png" /> | <img width="135" alt="Upright Grimoire" src="../../importable-cards/avatars/avatar_upright_grimoire.png" /> | <img width="135" alt="Relic Zweihander" src="../../importable-cards/avatars/avatar_relic_zweihander.png" /> | <img width="135" alt="Pixel Pet" src="../../importable-cards/avatars/avatar_pixel_pet.png" /> |

**Related guides:** [Dynamic Characters](../../src/renderer/src/guides/pages/07-creating-characters.md) · [Stat-Driven Behaviour](../../src/renderer/src/guides/pages/08-stat-driven-behaviour.md) · [SVG Avatar Prompts](../../src/renderer/src/guides/pages/13-svg-avatar-prompt.md) · [Talking Things](../../src/renderer/src/guides/pages/talking-things.md) · [Avatars & VFX Guide](../guides/avatars_and_vfx.md) · [Dev Wiki](../developers/characters-and-avatars.md)

---

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Character Studio & sheet tabs | [`src/renderer/src/components/data/sheet/`](../../src/renderer/src/components/data/sheet/) |
| Sheets, World NPCs & actor layer | [`src/engine/library/sheets.ts`](../../src/engine/library/sheets.ts) · [`src/engine/actors/sheets.ts`](../../src/engine/actors/sheets.ts) · [`src/engine/worlds/npcs.ts`](../../src/engine/worlds/npcs.ts) |
| Avatar styles & stage UI | [`src/shared/avatars/`](../../src/shared/avatars/) · [`src/renderer/src/components/avatars/`](../../src/renderer/src/components/avatars/) |
| Visual treatments (VHS, Hologram, etc.) | [`src/shared/avatars/treatments/`](../../src/shared/avatars/treatments/) · [`src/renderer/src/components/avatars/treatments/`](../../src/renderer/src/components/avatars/treatments/) |
| Moods, activities & reaction signals | [`src/shared/moods.ts`](../../src/shared/moods.ts) · [`src/renderer/src/store/reactions.ts`](../../src/renderer/src/store/reactions.ts) |
| Frame VFX (`VfxFrame`, presets) | [`src/renderer/src/components/vfx/`](../../src/renderer/src/components/vfx/) · [`src/renderer/src/store/vfx.ts`](../../src/renderer/src/store/vfx.ts) |
| Mind piece & talking objects | [`src/shared/game/components/Mind.ts`](../../src/shared/game/components/Mind.ts) · [`src/shared/game/whatYouAre.ts`](../../src/shared/game/whatYouAre.ts) |
| SillyTavern & PNG card portability | [`src/engine/sillytavern/import.ts`](../../src/engine/sillytavern/import.ts) · [`src/engine/portability/`](../../src/engine/portability/) |
