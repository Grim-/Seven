# Seven 1.2.5

> **Seven is a local desktop app for running AI agents at home — built for roleplay, writing, worldbuilding, and visual/interactive workflows, not coding.**

Almost every agent tool out there is a terminal wrapper built for writing software. Seven is purposely not that. I built it primarily for myself because I wanted somewhere to actually *do* things with agents visually — having character sheets, notes, cards, random tables, maps, storyboards, and images sitting right there on screen where both you and the agent can see and edit them, all saved locally on your own machine.


<details open>
<summary><strong>World Meta-Narrative & Character Presets</strong></summary>
<br />
<img width="100%" alt="World meta-narrative and ST character card presets" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/play/st_character_cards_presets.gif" />
</details>

---

## Why I Built This (User-First, Not Dev-First)

Most AI tools today feel like corporate coding shells or force you to micromanage massive, fragile prompt templates just to keep a story straight. If a character changes clothes or learns a secret, you shouldn't have to dig through raw text blobs to update it manually.

Seven works a bit like Obsidian or Notion, but built directly for structured AI interaction:

* **Everything is a Kind, and you can link anything:** Pages, files, character sheets, cards, decks, repos (random tables for names, concepts, palettes, etc.), storyboards, maps, almanacs, and worlds are all structured **Kinds** in your local vault. Type `@kind:name` (e.g., `@page:noir_style` or `@world:rusty_anchor_tavern`) pretty much anywhere — chat, pages, agent prompts, image prompts — to pull structured data straight in for both you and the agent's tools to read and edit.
* **Use what you want, ignore what you don't:** Every module in Seven is optional. Want a full tabletop campaign with dice rolls, maps, turn-based combat, and stat tracking? Turn them on. Just want a quiet local markdown notebook to track workouts or notes with an AI summarizer? Switch all the roleplay tools off without deleting any of your data.
* **Local-first with smart hardware helpers:** Seven manages downloading models and installing/updating local inference backends (`llama-server` and `sd-server`) right inside the app, and includes **Optimization Packs** that detect your hardware and apply one-click presets for smaller GPUs—or you can plug in remote APIs (Claude, Gemini, etc.) instead.

---

## What's Different About It

### Three Ways to Use Chat (Try Tabletop)
Chat splits the agent's side at the top and yours at the bottom, and you can flip between three view modes anytime using the button on the chat bar (or <kbd>Shift</kbd>+<kbd>V</kbd>):

| Mode | Description |
| :--- | :--- |
| **Default** | Clean conversational layout with rich visual outputs, weather effects, and inline context caching stats. |
| **Tabletop** | **The one to try.** Chat sits over a live canvas where you can drop, stack, and edge-snap **slates** (character sheets, pages, cards, images, boards) right next to the conversation. Edit them yourself, or watch them update live as the agent modifies them. Right-click the canvas to place a slate or change the background. |
| **Cinema** | Fullscreen, out-of-the-way view when you just want to read and immerse yourself. |


<details open>
<summary><strong>Table Top Chat View</strong></summary>
<br />
<img width="1920" height="1050" alt="tabletop" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/storyboard/tabletop.gif" />
</details>



### Interactive Worlds, Storyboards & Almanacs
* **Storyboards:** Build node-graph visual novel scenes (openings, branching choices, atmosphere/audio cues, skill checks, and handoffs into live chat) that can be played manually or triggered by agents (`run_storyboard`).
* **Worlds & Almanacs:** Build structured settings (locations, factions, events, rumors, rules) paired with an **Almanac** story ledger that tracks session chronicles, story threads, and printable **Broadsheet** dispatches—even if you delete or swap the underlying world. Meta-narrative events can even reshape the map and state.
* **Weather & Ambience:** Toggleable weather effects across chat and play views, animated SVG agent avatars, and agent-controlled mood lighting.

<details open>
<summary><strong>Storyboards</strong></summary>
<br />
<img width="1920" height="1050" alt="tabletop" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/storyboard/storyboard_character_selector.gif" />
</details>


<details>
<summary><strong>World building, with experimental Play View</strong></summary>
<br />

<img width="1920" height="1050" alt="storyboard_editor" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/storyboard/storboard.gif" />

</details>



<details>
<summary><strong>Customization</strong></summary>
<br />
<img width="1920" height="1050" alt="world_wolf_bacon_2" src="https://github.com/Grim-/Seven/raw/refs/heads/main/media/storyboard/seven_theme_example.gif" />
</details>



---

## Getting Started

1. **Install and open Seven** — set a vault passphrase if you want your local files encrypted, or skip it for plain files.
2. **Grab the local runners (if running locally)** — head to **Settings → Helper installers** and install `llama-server` (for local chat models) and/or `sd-server` (for local image models). Skip this if you're using remote APIs.
3. **Add a model** — open **Models → Download models** to pull one straight from Hugging Face, point **Models → Folders** at an existing model directory, or configure a remote API in **Models**.
4. **Switch Chat to Tabletop** — hit the mode button on the chat bar (or <kbd>Shift</kbd>+<kbd>V</kbd>), pick **Tabletop**, and **right-click the background** to place a slate or change the surface backdrop.
5. **Explore the shortcuts** — type `@` anywhere to link Kinds, hit <kbd>Ctrl</kbd>+<kbd>K</kbd> for contextual/global search (press <kbd>Tab</kbd> to switch modes or search the RAG DB), click portraits, and right-click elements to see what they do.

---

## Exploring Further

* **Drag-and-Drop Cards & Packs:** Almost anything in Seven can be exported and shared as a Seven card or `.sevenpack` bundle. Drag a card straight onto the Seven window (or drop it into `Your_seven_install/resources/`) to import it.
* **Inline Image Generation:** If you have `sd-server` set up with an image model, clicking image fields (such as on a character sheet) can pass the sheet's fields straight into generation and assign the resulting portrait automatically.
* **Built-in Guides & Theme Cards:** Check out the **Guides** view inside Seven (or browse [`documentation/guides`](https://github.com/Grim-/Seven/tree/main/documentation/guides)) for walkthroughs on using different Kinds. You can also grab ready-to-import theme cards and extra animated avatars from [`importable-cards`](https://github.com/Grim-/Seven/tree/main/importable-cards).

### Try Drag-and-Drop Importing

Download any card below and drag it directly into Seven to import it. You can create these yourself using the export and import buttons present in the top right of most displays for that *thing*, just as you can right click -> Export most things in Seven.

| Character: Vesper | Avatar: Crystal Ouroboros | Theme: Lofi Rain | Theme: Edgerunner Vandal | Storyboard: Isekai Story Intro |
| :---: | :---: | :---: | :---: | :---: |
| <img width="180" alt="Vesper character card" src="https://github.com/user-attachments/assets/355d6946-43f4-47fe-b6ab-66a5dee32168" /> | <img width="180" alt="Crystal Ouroboros avatar" src="https://github.com/Grim-/Seven/raw/refs/heads/main/importable-cards/avatars/avatar_crystal_ouroboros.png" /> | <img width="180" alt="Lofi Rain theme" src="https://github.com/Grim-/Seven/raw/refs/heads/main/importable-cards/themes/theme_lofi_rain.png" /> | <img width="180" alt="Edgerunner Vandal theme" src="https://github.com/Grim-/Seven/raw/refs/heads/main/importable-cards/themes/theme_edgerunner_vandal.png" /> | <img width="180" alt="Isekai Storyboard" src="https://github.com/Grim-/Seven/raw/refs/heads/main/importable-cards/storyboards/storyboard_isekai_storyboard_test.png" /> |





## Roadmap

### Active
- **Stability & UX Polish** — Keeping the core application solid, fast, and low-friction.
- **Full Localization** — Expanding language key support across the remaining UI strings.

### In Testing
- **Map Generator Graphs** — Rich graph-based map generators replacing the existing generation flow, integrated directly with the storyboard and logic graphs.

### Up Next
- **World Integration Pass** — Putting all of the world-building editors (Storyboard, Logic Board, VFX, Map Editor, Map Generators, and World Editor) to work together across a series of playable examples (these to be clear, in-game implementations of mechanics that *already exist*):
  - **Seasonal World Mutations:** A logic board that applies dynamic seasonal changes to the main world map.
  - **Procedural Dungeons:** A location that generates a random dungeon you can enter, explore, clear, and loot—then exit and re-enter for a fresh layout.
  - **Isekai World:** A full intro story featuring character creation mechanics, an airship, a talking sword, a wish-granting genie in a jar, overarching meta-narrative events, and random world/roleplay encounters.
  - **Example spells using the pieces systems:** A spell that grants sentience to inanimate objects and lets agents roleplay them using the same mind modules as characters. Give a rock a memory if you *really* want to, convince a door to open itself, barter with a bomb *not* to detonate, or tame a random chimera with a solid business proposal.
- **Play View (2D Top-Down RPG)** — Finishing the experimental Play mode implementation (currently testable in preview).

### Down the Road
- **Android LAN Companion App** — Local network companion app connecting via QR handshake over home Wi-Fi.

---


## Current State & Known Issues

**Seven** is an active work in progress. The goal is to build a cohesive, all-in-one space for you and AI agents to create worlds, stories, and roleplays—whether you are playing them out in PlayView, running a regular chat, or building something deeper in the world editor. It aims to put accessible tools and primitives in the hands of non-technical creators for Visual Novels, story worlds, VFX, complex editing workflows, and agentic tooling.

Because the app covers a lot of ground and evolves quickly, things occasionally break, feel slightly off, or have rough layouts. Nothing in the polish list below should stop core functionality, and everything here will be resolved with time and iteration.

### Known Bugs
*Functional issues with a known cause that are actively being fixed.*

| Status | Problem | Cause / Notes |
| :--- | :--- | :--- |
| 🟡 **Fix Incoming** | Chat elements vanish in certain situations | Caused by UI virtualization changes. Switching the chat view mode restores them. |

### Rough Edges & Polish Queue
*Known layout quirks, minor visual hiccups, and non-blocking issues.*

| Area | Issue | Status |
| :--- | :--- | :--- |
| **UI / Layout** | Decorations can overlap AgentAvatars in the ChatView's | Ongoing polish |
| **General** | Theme Editor UI is too busy and scales poorly down on small widths | Tracked / iterative |

---


## Notes on Development, Safety & Licensing

- **Architecture & AI-Assisted Coding:** Seven makes use of agentic coding, though I wouldn't call it vibe-coded—I've been programming long before LLMs and have applied proper modular patterns, reviewed the critical paths, and personally tested the application. What it *does* do is act as a force multiplier. That said, I'm a full-time carer building this primarily for my own use, so bugs can and do still slip through. Feedback, bug reports, and ideas are always welcome in the **Discussions** tab.
- **Free & Open Source:** Seven will always remain free, open-source, and offline-first with zero telemetry. A donation link *may* be added to the repo in the future, but it will never be required or mentioned anywhere inside the application.


> [!WARNING]
> **File Editing Tool:** Use the `edit_file` tool with care. Safeguards are in place to box destructive calls into a workspace folder, and external tool calls require permission. Even so, the module is disabled by default—leave it off unless you're sure you need it.
