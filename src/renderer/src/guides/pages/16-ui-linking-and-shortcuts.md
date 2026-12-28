---
title: Using the UI, Character Sheets & Linking
section: Start Here
order: 15
summary: Getting around Seven, giving an agent a character sheet, and linking your characters, worlds, notes, and files anywhere you write.
tags: [ui, shortcuts, keybinds, linking, references, characters, roster, commands]
---

Seven keeps everything one click or keystroke away. Here is how to move around the app, give an agent a character to play, and link anything from your library right inside your text.

## Getting Around Seven

### The Bottom Bar
- **Your workspaces (left):** Switch between [Chat](seven-view:chat), [Play](seven-view:play), [Dashboards](seven-view:dashboards), [Data](seven-view:data), [Files](seven-view:pages), [Agents](seven-view:agents), [Tools](seven-view:tools), [Models](seven-view:models), and [Settings](seven-view:settings). If your window is narrow, extra tabs tuck neatly into the overflow menu on the left.
- **Search (`keybind:app.search`):** Press `keybind:app.search` from anywhere to jump straight to a chat, character, world, file, note, or remembered fact.
- **Quick controls (right):** Adjust music and voices, switch themes (or click **Edit theme live…** to tweak your theme while looking at the real app), check or switch your loaded model, open floating windows, approve agent requests from Notifications, or lock your vault.
- **Work:** The pulse mark beside the floating-windows button lights up while Seven is busy (loading map chunks, finding the way, filling, painting large areas, saving, generating, baking, making cells, importing, exporting, converting, downloading content packs and models, installing helpers, loading models, making pictures, benchmarking), with how many things are running and a bar of how far along they are. Click or right-click it to see each one: what it is, how far it got, what it is doing now, how long it has run, and **Cancel** for work that can stop. Map Studio, World Studio and the generator show the work on their own map in their top bar. Finished bakes, generated maps, made cells and imports stay in the list until you **Dismiss** them, with **Open** to go to the map or world they changed. Work that failed stays too, with **Show in Problems**. Anything else (loading, saving, finding the way) leaves the list a few seconds after it ends, and running the same work again replaces its old line.

### Chat Modes & Floating Windows
- **Switch chat layouts:** Press `keybind:chat.cycleMode` (or hover the **Chat** tab) to switch between **Default**, **Tabletop** (floating windows over a scene), and **Cinema** (`keybind:chat.cinema` jumps straight into Cinema).
- **Floating windows (Tabletop):** Press `keybind:tabletop.surfaceSwitcher` to see all your tabletop surfaces, and hover any window and press `keybind:tabletop.focusSlate` to maximize it or shrink it back down.

### Useful Shortcuts

These show your current keys from [Settings](seven-view:settings) — if you rebind any of them, this list updates automatically.

| Shortcut | What it does |
| --- | --- |
| `keybind:app.search` | Search everything and jump anywhere |
| `keybind:app.playMode` | Switch between **Play** and **Chat** |
| `keybind:app.plainLook` | Quickly switch to the default Seven theme and back |
| `keybind:chat.cycleMode` | Switch between Default, Tabletop, and Cinema chat |
| `keybind:chat.cinema` | Enter or leave full-screen Cinema chat |
| `keybind:chat.stop` | Stop the agent mid-reply |
| `keybind:tabletop.surfaceSwitcher` | Open the Tabletop surface switcher |
| `keybind:tabletop.focusSlate` | Maximize or restore the window under your mouse |
| `keybind:files.parentFolder` | Go up one folder in Files |
| `keybind:files.selectAll` | Select everything in the current folder |
| `keybind:tactical.targetTalk` / `keybind:tactical.targetApproach` / `keybind:tactical.targetAttack` | Play view: **Talk** / **Move to** / **Attack** your selected target |
| `keybind:tactical.dodge` / `keybind:tactical.disengage` / `keybind:tactical.parley` | Play view combat: **Dodge** / **Disengage** / **Parley** |
| `keybind:play.endTurn` / `keybind:play.nextTarget` | Play view combat: **End turn** / **Next target** |
| `keybind:story.next` / `keybind:story.back` | Stories and visual novels: **Next** / **Back** a line |
| `keybind:story.hideUi` / `keybind:story.log` | Visual novels: **Hide the text box** / **Story log** |

## Giving an Agent a Character Sheet

By default, an agent is a plain assistant. Assign it a **Character Sheet** and it speaks in character — with that character's portrait, name, mood expressions, stats, and its own memories.

1. Open [Agents](seven-view:agents) and click the agent you want to edit (or click **New agent**).
2. Right under **Identity**, open **Character Roster**.
3. Click **+ Assign character…** and pick a character from your library.
4. Need one agent to play a cast of characters? Just pick **+ Add another character…** as many times as you like.
5. The **first** character in the list is who the agent speaks as by default. Click the **up arrow** on any other character to make it the primary one, **Open** to view or edit its sheet, or **×** to remove it from the agent (your character sheet stays safe in your library).

You can also assign or swap characters directly from an agent's card in Chat, inside a floating window, or from Chat Settings. See [Agents, Worlds & Characters](guide:14-agents-worlds-characters) for how characters and worlds work together.

## Linking Things with `@`

Anywhere you write in Seven — chat messages, agent instructions, notes, character sheets, image prompts, or storyboards — you can link directly to anything in your library by typing `@`.

### How to Insert a Link
1. Type `@` to open the picker.
2. Pick what kind of thing you want (for example `@sheet:` for a character, `@world:` for a world, `@file:` for a picture or file, `@note:` for a note).
3. Keep typing to filter by name, then use the keys below:

| Key | What it does |
| --- | --- |
| `ArrowUp` / `ArrowDown` | Move through the suggestions |
| `Tab` or `Enter` | Insert the highlighted link |
| `Escape` | Close the popup |
| `/` | Look inside a folder or world to pick something inside it |
| `#` | Pick a single section of that entry (like a character's appearance) or `#random` |
| `:` | Run an action on the link (such as `:roll` to draw from a table or deck) |
| `{{` | Insert a variable in a Storyboard or template |

### Practical Examples

| What you type | What it does |
| --- | --- |
| `@sheet:mira` | Links Mira's character sheet so the agent can read it |
| `@sheet:"Lady Mira"` | Links an entry whose name has spaces |
| `@file:maps/harbor.png` | Links a file inside a folder |
| `@sheet:mira#appearance` | Pulls just Mira's appearance (great inside image prompts!) |
| `@table:encounters#random` | Picks a random entry when you send |
| `@deck:tarot:roll` | Draws a card and puts the result right into your text |

When you click outside a text box, your links turn into **clickable chips**. Click a chip to peek at or open what it points to, or click the text box to edit it again.

### What Happens When You Send
- **In Chat:** Seven automatically shares the linked entries with the agent for that message, and rolls any `#random` or `:roll` links once as you send.
- **In Agent Instructions:** Seven reads your linked notes and sheets when a chat starts, so your agent knows them from the very first message.
- **In Image Prompts:** Linking `@sheet:mira#appearance` pulls Mira's latest description right when you generate the picture.

## Quick Commands with `/`

Type `/` at the start of a chat message to pick a slash command:
- Press `Tab` or `Enter` to pick the command.
- If the command takes inputs, they appear as clickable chips right inside the chat box.
- Press `Tab` (or `Shift+Tab`) to jump between chips, `Enter` to send, or `Escape` to edit it as plain text.
