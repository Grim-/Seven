# Play View & Living Worlds

> **One living world, two ways to play it — walk around a 2D stage in Play View, or run a text DM Chat pointed straight at a Place.**

Everything in a Seven World — infinite chunked maps, world layers, teleports, weather, shops, and pieces — exists to give your AI agent **real direction without you having to narrate every detail**. Instead of typing *"I teleport to the Griffon airship above the burning city and talk to the captain"*, you just go there. The world tracks where you are, who's in the room, and what happened, and hands the agent only what it needs.

<p align="center">
  <img width="100%" alt="Talking to an NPC in Play View" src="../../media/play/play_talk_in_place.gif" />
</p>

---

## How a World Is Structured

A **World** is a self-contained box holding its own maps, factions, lore, events, and saves. Space nests naturally from the big picture down to a single room:

```text
World  →  World Layers (e.g. Overworld / Underground)
          →  Maps (chunked for large or infinite worlds)
             →  Regions
                →  Places (a town)
                   →  Nested Places (the tavern → the cellar)
```

A **Place** isn't just a map pin. Each Place knows **what's happening right now**, **what happened here recently** (via the World Pulse), and **who's currently here** (auto-linked to their character sheets), with its own optional backdrop, weather, and interactive props.

---

## Play View vs. DM Chat (Same World Underneath)

Because the **agent** is the real engine underneath, you don't *have* to use Play View to use a World.

| Mode | What it feels like |
| :--- | :--- |
| **Play View** | An illustrated 2D RPG stage — walk the map, talk to NPCs face-to-face, open floating windows (`[C]` Character, `[E]` Equipment, `[I]` Inventory, `[L]` Classes, `[K]` Spellbook), play cards, shop, rest, and fight turn-based battles without ever leaving the stage. |
| **DM Chat on a Place** | Point a regular chat window at a specific Place (like *The Rusty Anchor Tavern*). The agent immediately knows where you are, who's in the room, and what's going on — and can query NPCs, recent in-story or meta history, roll combat, open shops, advance time, or move you to another place, all in chat. |

---

## Pulling Info on Demand (No Lore Dumps)

Most AI apps cram a massive lorebook into every prompt and hope the model remembers it. Seven taps the agent on the shoulder instead:

| System | How it works |
| :--- | :--- |
| **Brief + Link** | Top-level `@` links arrive in full once (with cooldown tracking so unchanged entries aren't resent). Nested links inside them arrive as a short brief + link so the agent pulls the full entry only if it needs it. |
| **Auto-Recall** | Memories, character knowledge, and relationships trigger off tags, prompt keywords, and your current Place — giving the agent a quick snippet plus the tool to read the full memory if it matters. |
| **World Pulse** | A running feed of recent events (tagged by place, actor, and whether it came from you, an agent, a storyboard, or world sim). Agents skim short summaries first and pull full details on any beat they care about. |

---

## Pieces — Anything Can Become Anything

Items, abilities, characters, and map objects aren't hardcoded types — they're built from swappable **Pieces** (Body, Mind, Lock, Inventory, Forms, Traits, Effects). Every Piece describes itself in plain words to both you and the agent.

<!-- IMAGE TODO: Drop in your Abilities / Pieces editor screenshot (Cure Wounds showing WHEN USED blocks, IN WORDS, and WHAT THE AGENT IS TOLD) -->

Give a **locked gate, sword, or statue** a **Mind** piece and Seven tells the agent what it is, who owns it, and what its Pieces let it do. Right now, voiced map objects can already invoke their own Piece acts in chat (like a `Lockable` door unlocking itself if you convince it). Deeper Piece actions — like **Forms** transformations, sealing beings, bonds, and genie wishes — are already built in the engine and Play View verbs, and are being wired up as agent tools across all entities next.

---

## Diegetic World Tools, Travel & Persistence

* **In-world UI (only when you have the item):** Carry a **Sending Stone** to message NPCs from afar, or carry/consult a **World Map** (`[N]`) to view the atlas — alongside in-world **Command Tables**, **Containers**, **Lore Folios**, **Camp/Rest**, and **Shops**.
* **Portals & Crossing:** Step through a **Map Portal** on a Place or door to cross between maps or world layers, or let an agent/board teleport characters (`send_to`) — complete with refusal/redirect hooks and undo (`take_back_send`).
* **Real consequences & Almanacs:** Every save is its own world. The dead stay where they fell unless brought back through story, magic, or the agent. Your **Almanac** records session chronicles, printable **Broadsheets**, and a World Codex that survives even if you archive or delete the original world.

<details>
<summary><strong>Play View Dialogue & Meta-Narrative Screens</strong></summary>
<br />
<table>
  <tr>
    <td><img width="100%" alt="Play View dialogue" src="../../media/play/play_dialogue.png" /></td>
    <td><img width="100%" alt="Play View meta-narrative" src="../../media/play/play_meta_narrative.png" /></td>
  </tr>
</table>
</details>

---

## Related Guides

* [Worlds & Maps](../../src/renderer/src/guides/pages/05-worlds-and-maps.md) · [Place Stages & World Pulse](../../src/renderer/src/guides/pages/22-place-stages-and-world-pulse.md) · [Place Entrances](../../src/renderer/src/guides/pages/place-entrances.md) · [Talking Things](../../src/renderer/src/guides/pages/talking-things.md)
* Dev Wiki: [Play View](../developers/play-view.md) · [Worlds & Almanacs](../developers/worlds-and-almanacs.md) · [Game Engine & ECS](../developers/game-engine-and-ecs.md)

---

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Play View stage, HUD & floating windows | [`src/renderer/src/views/PlayView.tsx`](../../src/renderer/src/views/PlayView.tsx) · [`src/renderer/src/components/play/screens/`](../../src/renderer/src/components/play/screens/) |
| Pieces (ECS components) & "What you are" | [`src/shared/game/components/`](../../src/shared/game/components/) · [`src/shared/game/whatYouAre.ts`](../../src/shared/game/whatYouAre.ts) |
| Voiced objects, Forms, Sealing & Genie Wishes | [`src/engine/worlds/voicing.ts`](../../src/engine/worlds/voicing.ts) · [`src/engine/worlds/forms/index.ts`](../../src/engine/worlds/forms/index.ts) |
| World Layers, Chunked Maps & Crossings/Portals | [`src/engine/worlds/worldLayers.ts`](../../src/engine/worlds/worldLayers.ts) · [`src/shared/mapLayers/chunkGrid.ts`](../../src/shared/mapLayers/chunkGrid.ts) · [`src/engine/worlds/crossing/index.ts`](../../src/engine/worlds/crossing/index.ts) |
| Diegetic Piece Views (Sending Stone, World Map, etc.) | [`src/shared/game/views/defs/`](../../src/shared/game/views/defs/) |
| Pull-on-demand Hydration, Auto-Recall & World Pulse | [`src/engine/library/hydrated.ts`](../../src/engine/library/hydrated.ts) · [`src/engine/mind/auto.ts`](../../src/engine/mind/auto.ts) · [`src/engine/worlds/worldPulse.ts`](../../src/engine/worlds/worldPulse.ts) |
| DM Chat Place Stage & World/Game Agent Tools | [`src/engine/worlds/chatWorld.ts`](../../src/engine/worlds/chatWorld.ts) · [`src/modules/world/index.ts`](../../src/modules/world/index.ts) · [`src/modules/game/tools.ts`](../../src/modules/game/tools.ts) |
| Worlds & Almanacs | [`src/engine/worlds/`](../../src/engine/worlds/) · [`src/engine/almanac/`](../../src/engine/almanac/) |
