<div align="center">

# // SEVEN `1.3.0`

**A local desktop app for playing, writing, and worldbuilding with AI agents — not a coding terminal.**

[Tour of Seven](#explore-seven) · [Visuals](#a-quick-look) · [Try Cards](#try-drag-and-drop-importing) · [Getting Started](#getting-started) · [Roadmap](#roadmap)

</div>

---

Most AI tools are command lines built for writing software. Seven is trying something different.

At its heart, **you are still roleplaying and creating *with an agent*** — except now the agent has a real, emergent world to stand on. The maps, Play View, character sheets, pieces, and visual studios are all just **aides for your creativity**. Because everything is structured and live, the agent can be your **DM** (mutating the map, rolling dice, tracking consequences), your **cast** (NPCs, a talking sword, a locked door, a genie granting a wish), or your **co-editor** (*"Make a new item — I want a Zanpakutō that changes form"*).

> **Why all of this? (It isn't random feature creep, I swear.)**
> Infinite chunked maps, world layers, teleports, and visual studios can look like a lot for an AI app. Every piece exists for one reason: **giving the agent real direction and grounding without you having to type everything out manually.** Instead of writing *"I teleport to the Griffon airship docked above the burning city and talk to the captain"*, you just go there — the world tracks where you are, who's in the room, and what changed, and taps the agent on the shoulder with only what it needs to know. Play View and regular DM Chat both run on that exact same world.

<!-- IMAGE TODO: Swap with your favorite hero GIF/screenshot when ready -->
<p align="center">
  <img width="100%" alt="World meta-narrative and character presets" src="media/play/st_character_cards_presets.gif" />
</p>

---

## The Short Version

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Emergent rules, not scripts</strong><br />
      Items, abilities, NPCs, and map objects are built from swappable <strong>Pieces</strong> (Mind, Forms, Lock, Inventory, Effects) that explain themselves in plain words — to you and to the agent.
    </td>
    <td width="50%" valign="top">
      <strong>Everything links with <code>@</code></strong><br />
      Type <code>@kind:name</code> anywhere to pull character sheets, notes, random tables, maps, or worlds straight into chat, sheets, or prompts.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Visual studios + text recipes</strong><br />
      Build maps, storyboards, logic boards, VFX, and objects visually — or let an agent write plain-text <strong>recipe files</strong> mid-session <em>(Item &amp; Ability recipes coming next)</em>.
    </td>
    <td width="50%" valign="top">
      <strong>Use only what you want</strong><br />
      Turn on full tabletop RPG mechanics, or switch them all off for a quiet local notebook and writing workspace without losing data.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Theme everything, share anything</strong><br />
      Restyle 30+ surfaces live, and drag-and-drop export almost anything as a PNG card or <code>.sevenpack</code> bundle with images and dependencies packed automatically.
    </td>
    <td width="50%" valign="top">
      <strong>Local-first, fast &amp; private</strong><br />
      Built-in installers for local chat (<code>llama-server</code>) and image (<code>sd-server</code>) models, snappy prompt caching, GPU optimization packs, optional vault encryption, or plug in remote APIs.
    </td>
  </tr>
</table>

<!-- IMAGE TODO: Great spot for your Abilities / Pieces editor screenshot (Cure Wounds showing WHEN USED blocks, IN WORDS, and WHAT THE AGENT IS TOLD) -->

---

## Explore Seven

Seven has a lot of moving parts. Each Tour page below gives a plain-English look at **what exists, what you can do with it, and where the code lives**.

| Tour | What it's about |
| :--- | :--- |
| **[Characters & Avatars](documentation/tour/characters-and-avatars.md)** | Character Studio, live reactive avatars, moods, visual effects, and talking objects. |
| **[Storyboards & Visual Scenes](documentation/tour/storyboards.md)** | Turn prompts & scenarios into interactive visual novels, branching point-and-click scenes, and live chat launchers. |
| **[Logic Boards](documentation/tour/logic-boards.md)** | No-code world rules — traps, shops, weather & map mutations, factions, and `.logicrecipe` files. |
| **[Play View & Living Worlds](documentation/tour/play-and-living-worlds.md)** | 2D RPG stage, nested worlds, Pieces, pull-on-demand context, DM Chat on a Place, and Almanacs. |
| **Chat & Tabletop** *(coming soon)* | Default, Tabletop (floating slates on a live canvas), and Cinema chat modes. |
| **Studios & Recipe Files** *(coming soon)* | Map, Map Gen, Map Object, World, VFX & Sprite studios — plus agent-writable recipes. |
| **Vault, Kinds & Workspace** *(coming soon)* | Kinds, `@` linking, random tables, Cards & Decks, Dashboards, Composer, and encryption. |
| **Theming & Skins** *(coming soon)* | Live Theme Editor, 30+ skinnable surfaces, custom backdrops, and prompt-made themes. |
| **Import & Export** *(coming soon)* | Drag-and-drop PNG cards, `.sevenpack` bundles, SillyTavern & Tiled imports. |
| **Local AI, Models & Images** *(coming soon)* | One-click local runners, Hugging Face downloads, GPU packs, benchmarks, and inline art gen. |
| **Agents, Modules & Companion** *(coming soon)* | Toggleable modules, custom add-ons & extensions, permissions, and LAN companion pairing. |

<sub>Everything lives under [`documentation/`](documentation/): **Tour** (what exists) · **[Guides](documentation/guides/)** (how to use it) · **[Developers](documentation/developers/00_README.md)** (architecture maps).</sub>

---

## A Quick Look

<!-- IMAGE TODO: Swap or add screenshots/GIFs here as you capture new ones -->

<details open>
<summary><strong>Tabletop Chat — Live slates right beside the conversation</strong> (<kbd>Shift</kbd>+<kbd>V</kbd>)</summary>
<br />
<img width="100%" alt="Tabletop Chat View" src="media/storyboard/tabletop.gif" />
</details>

<details>
<summary><strong>Storyboards — Branching visual novel scenes that hand off to live chat</strong></summary>
<br />
<img width="100%" alt="Storyboard Character Selector" src="media/storyboard/storyboard_character_selector.gif" />
</details>

<details>
<summary><strong>World Building & Experimental Play View</strong></summary>
<br />
<img width="100%" alt="World building and storyboard editor" src="media/storyboard/storboard_editor.gif" />
</details>

<details>
<summary><strong>Live Theme Editing</strong></summary>
<br />
<img width="100%" alt="Live theming example" src="media/storyboard/seven_theme_example.gif" />
</details>

---

## Try Drag-and-Drop Importing

Download any card below and **drag it straight onto Seven** (or drop it into `Your_seven_install/resources/`). Almost anything in Seven can be exported the same way via **Right-click → Export** — browse more in [`importable-cards/`](importable-cards/).

| Character: Vesper | Avatar: Crystal Ouroboros | Theme: Lofi Rain | Theme: Edgerunner Vandal | Storyboard: Isekai Intro |
| :---: | :---: | :---: | :---: | :---: |
| <img width="170" alt="Vesper character card" src="https://github.com/user-attachments/assets/355d9646-43f4-47fe-b6ab-66a5dee32168" /> | <img width="170" alt="Crystal Ouroboros avatar" src="importable-cards/avatars/avatar_crystal_ouroboros.png" /> | <img width="170" alt="Lofi Rain theme" src="importable-cards/themes/theme_lofi_rain.png" /> | <img width="170" alt="Edgerunner Vandal theme" src="importable-cards/themes/theme_edgerunner_vandal.png" /> | <img width="170" alt="Isekai Storyboard" src="importable-cards/storyboards/storyboard_isekai_storyboard_test.png" /> |

---

## Getting Started

1. **Install and open Seven** — set a vault passphrase if you want your local files encrypted, or skip it for plain files.
2. **Grab the local runners (if running locally)** — head to **Settings → Helper installers** and install `llama-server` (for local chat models) and/or `sd-server` (for local image models). Skip this if you're using remote APIs.
3. **Add a model** — open **Models → Download models** to pull one straight from Hugging Face, point **Models → Folders** at an existing model directory, or configure a remote API in **Models**.
4. **Switch Chat to Tabletop** — hit the mode button on the chat bar (or <kbd>Shift</kbd>+<kbd>V</kbd>), pick **Tabletop**, and **right-click the background** to place a slate or change the surface backdrop.
5. **Explore the shortcuts** — type `@` anywhere to link Kinds, hit <kbd>Ctrl</kbd>+<kbd>K</kbd> for contextual/global search (press <kbd>Tab</kbd> to switch modes or search the RAG DB), click portraits, and right-click elements to see what they do.

---

## Roadmap

| Stage | Area | What's happening |
| :--- | :--- | :--- |
| 🟢 **Active** | **Stability & UX Polish** | Keeping the core application solid, fast, and low-friction. |
| 🟢 **Active** | **Full Localization** | Expanding language key support across the remaining UI strings. |
| 🟣 **Up Next** | **Play View (2D Top-Down RPG)** | Finishing the experimental Play mode implementation (currently testable in preview). |
| 🟣 **Up Next** | **Item & Ability Recipes** | Simple text DSL recipes for Piece-based definitions (Items, Abilities, Traits, Buffs) that can be imported, exported, and written by agents on the fly. |
| 🟣 **Up Next** | **World Integration Pass** | Playable examples putting all world-building editors to work together using mechanics that *already exist*: dynamic seasonal map mutations, fresh procedural dungeons on every entry, a full Isekai intro world (airship, talking sword, wish-granting genie in a jar, meta-narrative events), and spells that grant sentience to inanimate objects (convince a door to unlock, barter with a bomb, give a rock memories). |
| ⚪ **Down the Road** | **Android LAN Companion App** | Local network companion app connecting via QR handshake over home Wi-Fi. |

---

## Current State & Known Issues

**Seven** is an active work in progress. The goal is to build a cohesive, all-in-one space for you and AI agents to create worlds, stories, and roleplays—whether you are playing them out in PlayView, running a regular chat, or building something deeper in the world editor. It aims to put accessible tools and primitives in the hands of non-technical creators for Visual Novels, story worlds, VFX, complex editing workflows, and agentic tooling.

Because the app covers a lot of ground and evolves quickly, things occasionally break, feel slightly off, or have rough layouts.

### Highlights in `1.3.0`

<<<<<<< Updated upstream
| Status | Problem | Cause / Notes |
| :--- | :--- | :--- |

=======
| Area | What landed |
| :--- | :--- |
| **Map Generator & Mutators** | Node-graph map generation with `.maprecipe` presets for creating fresh maps *and* mutating live maps in place (freezing rivers, scorching land, flooding), wired into Storyboards and Logic Boards. |
| **Storyboard & Visual Scene Studio** | A full, free, extensible visual novel & branching scene creator — choices, character standees, atmosphere/audio cues, live agent turns, chat handoffs, and `.storyrecipe` files. |
| **Map Object Studio** | Build simple props or complex interactive templates (footprints, interaction points, Pieces like a flying airship with its own interior map), import/export via `.mapobjectrecipe`, drop into worlds, and share individually or bundled with the world. |
| **Theme Editor** | Overhauled and clean across window widths, with live surface-by-surface styling. |
| **Prompt Caching** | Proper KV/prompt cache preservation — multi-turn chats stay snappy. |
| **Tools & Chat Polish** | Streamlined visual novel scene tools, fixed chat virtualization vanishing elements, and fixed avatar decoration overlap. |
>>>>>>> Stashed changes

### Known Issues

<<<<<<< Updated upstream
| Area | Issue | Status |
| :--- | :--- | :--- |
=======
*No major blocking bugs tracked right now. If you hit a quirk or rough edge, please drop it in **Discussions** or **Issues**.*

>>>>>>> Stashed changes
---

## Notes on Development, Safety & Licensing

- **Architecture & AI-Assisted Coding:** Seven makes use of agentic coding, though I wouldn't call it vibe-coded—I've been programming long before LLMs and have applied proper modular patterns, reviewed the critical paths, and personally tested the application. What it *does* do is act as a force multiplier. That said, I'm a full-time carer building this primarily for my own use, so bugs can and do still slip through. Feedback, bug reports, and ideas are always welcome in the **Discussions** tab.
- **Free & Open Source:** Seven will always remain free, open-source, and offline-first with zero telemetry. A donation link *may* be added to the repo in the future, but it will never be required or mentioned anywhere inside the application.

> [!WARNING]
> **File Editing Tool:** Use the `edit_file` tool with care. Safeguards are in place to box destructive calls into a workspace folder, and external tool calls require permission. Even so, the module is disabled by default—leave it off unless you're sure you need it.
