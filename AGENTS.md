# Seven — Mandatory Agent Rules

These rules are **always on** and apply to every change in this repository. Violating any of them is unacceptable.

---

## 1. Strict Scope — Never Touch Unrequested Things
- **ONLY change what the user explicitly asked for.** Do not alter, move, remove, restyle, or rewire unrelated UI, interactions, hotkeys, or flows.
- **Never regress existing functionality or customizability.** Before modifying any component, read its current behavior and preserve every working entry point (left-click, right-click menus, hotkeys, drag-and-drop, paging, resizing, locking).
- **Never break existing interaction wiring** (e.g., right-clicking a token and selecting `Talk to …` must always open the dialogue screen, never just toggle target selection).
- **Never create mockups** unless the user explicitly asks for a mockup.

---

## 2. UI Sizing, Density & Space Discipline (No Bloated Web-UI Slop)
- **Fixed vs. flexible sizing must match the content:**
  - Icon slots (Action Bar slots, Backpack grid cells, Equipment slots) MUST use **strictly fixed square pixel dimensions** (`repeat(cols, Npx)`). Never let filled slots stretch horizontally for text labels or distort empty cells in the same grid.
  - Never stretch short inputs (like Name fields) across the full container width when a compact width fits.
  - Never put 3–6 character values (Attributes, AC, Initiative, Speed, Carry, Belt, Recovery) in huge, empty 40%-width cards. Pack them into tight, properly proportioned grids.
  - Never give a tiny utility control (like a row stepper `− 2R +` or 2–4 small icons) its own tall, mostly empty side column. Fold bar chrome into the slim rail cleanly.
  - Never place duplicate identical icons (such as two unlock icons) next to each other.
  - Never ship overlapping HUD panels or floating elements.
- **Follow Seven theme tokens strictly** (see [docs/ui-ux-rules.md](docs/ui-ux-rules.md)):
  - Use semantic tokens only (`tone-panel-*`, `tone-well-*`, `text-ink`, `text-dim`, `text-faint`, `text-accent`, `border-line`, `tint-*`).
  - Zero raw hex colors, `rgb()`, `text-white`, `bg-black`, `console.*`, `switch`/`case`, or swallowed `catch {}`.

---

## 3. First-Class Game UI Requirements (Artwork & Descriptions)
- **Artwork and Descriptions are mandatory on all game definitions** (Items, Abilities/Spells, Traits, Buffs, Classes/Specializations, Stats, Skills/Checks, Slots, Damage Types, Characters, Creatures).
- **Always visible in editors:** In `GameDefEditor`, the Description field must ALWAYS be visible (never hidden behind a toggle icon). Artwork must sit top-left beside a compact Name/ID and Description header — never pushed down into a separate empty section below.
- **Always visible at runtime with catalog fallback:** Every runtime card, inspector, Action Bar slot, Shop row, and hover tooltip must display artwork (`GameArtTile`) and descriptions, resolving instance params first and falling back to `catalog.template(...)` so existing saved entities display them immediately.

---

## 4. Play View HUD & Screen Architecture
- **Never leave Play View:** Zero `openEntry`, `openChat`, or `setView('chat')` redirects from Play View (dialogue, map objects, lore plates, shops, meta narrative events, and character sheets all stay in Play View).
- **Zero fake or unsolicited defaults:**
  - NPCs have **zero** built-in default dialogue choices unless configured on that NPC or pushed dynamically by the DM agent.
  - Never fabricate lore, spell slots, focus counts, or placeholder stats. Display only real entity/catalog/save state.
- **Action Bar:**
  - Strictly fixed square slots (never expanding width).
  - Multi-page paging (`1–4` via arrows, mouse wheel, `Shift+1..4`).
  - Resizable sections (`Common | Abilities | Items`) with live draggable column dividers.
  - Compact controls (row stepper `1R–4R`, config, single unified lock toggle, collapse) on the slim bottom rail — no bloated right-hand overhang column.
  - **NEVER put Character/Inventory/Spellbook buttons (`[C][I][K]`) inside the Action Bar** — keep them out of the way in a bottom corner.
- **Party & Target HUD Plates:**
  - Must be **independently movable, lockable, and viewport-clamped** — NEVER attached to or trapped underneath the Action Bar.
  - **Target HUD has ZERO inline action buttons** (actions are accessed via right-click context menu).
  - **Both Party and Target plates MUST show ALL live resource pools** (`resourcesOf(entity)` — Health, **Mana**, **Stamina**, and any custom resource stats with their catalog colours and `cur/max`) **AND all active Buffs with rich hover tooltips**. Never show HP-only when other resources exist.
- **Character, Inventory & Spellbook Windows:**
  - Must be **movable (drag header) and resizable**, non-blocking, with persisted position/size.
  - **Equipment (Paperdoll + Utility Belt) MUST live on the Character Screen directly beside Stats & Attributes** so gear changes visibly update stats in real time.

---

## 5. Build & Verification Rules
- **NEVER run `electron-vite build`** or production packaging commands (the user runs builds themselves).
- **Always verify TypeScript changes** with `npm run typecheck:node` and `npm run typecheck:web` (0 errors).
- On Windows PowerShell 5.1, never chain commands with `&&` (use `; if ($LASTEXITCODE -eq 0) { ... }`), and never issue concurrent `edit_file` calls to the same file.
