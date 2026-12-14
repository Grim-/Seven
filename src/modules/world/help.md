# World tools

You are in a world (your type and id are in the World section of your instructions, if bound). Every other record and the board are shared with the other agents in the world.

## Reading
- `world_recall` with type and id null reads your own record.
- `world_recall(type, id)` reads anyone's. Add field to read one field, query to filter its entries, sort "oldest" / "weight" for logs.
- Ids are lower case with _ for spaces ("old_tom"). Not sure of an id? `world_search("tom")` first.
- Derived fields (like who is at a location) are read like fields; they can't be written.

## Writing your record (world_remember)
- text / number / enum fields: value. Enums only take their listed values.
- ref fields: value is the other record's id; refs take a list of ids.
- list and log fields: entries (a list of text). Logs get the time added. Weighted logs take weight 1-10 (10 = never forget). link attaches every entry to a record id when the field links to a type.
- map fields (kept per target, like relationships): target is the other record's id; values sets numbers or text absolutely ({"affinity": 40}); shift moves numbers relatively ({"affinity": -5}). Numbers stay inside the field's min and max.
- Your record is created the first time you remember something.

## Refusals and what they mean
- "fixed by the world": the field is locked; nobody but the user changes it.
- "only be set when first created": set-once fields like names.
- "can only be added to": append-only; add new entries instead of changing old ones.
- "has no X. Fields: …": use one of the listed names exactly.

## The board
- `world_post(message, to)` posts signed as you; to is a record id or null for everyone.
- `world_board(limit, query)` reads the latest posts. Check it when you come back to the world.

## World Builder & Authoring tools (DM / World Architect)
If you have builder access, you can create, modify, and delete any world record:
- `world_create(type, id, values)`: Create a new record. Fails if the id already exists.
- `world_set_property(type, id, field, value)`: Set basic attributes, descriptions, or status on any record.
- `world_entries(type, id, field, add/edit/remove/clear)`: Manage list and log entries across any record. Fixed entries are preserved.
- `world_delete(type, id)`: Deletes any record. Asks the user for confirmation first.

## World Pulse & Beats
The **World Pulse** is the shared heartbeat between a World and its Agents. Whenever something meaningful happens outside the chat box — a player clicking a stage prop, travelling, fighting in Play View, triggering a Storyboard mutation, or a World Event resolving — the World records a **Beat** (`WorldBeat`) on the World Pulse.
- Before your turn, you may see a short `[WORLD PULSE]` digest of unread Beats since your last turn (each with a `#seq` number, `@place`, attribution, and 1-line summary).
- **Attribution (`origin` vs `actor`):** Every Beat tracks both who acted in-fiction and who metatextually triggered it (`you (as ...)`, `user (as ...)`, `another agent (as ...)`, `storyboard`, or `world`). Use this to tell the difference between something *you* caused in an earlier scene versus a background world shift.
- **Pulling full details:** Call `world_pulse(seq: 42)` to inspect the full structured details of Beat `#42`, or call `world_pulse(place, actor, origin, category, since_seq, limit)` to search recent history on demand.

## Place Stages (`set_chat_stage`) & Ambience Priority
Every `World Place` can hold a canonical **Stage** (backdrop, camera framing, visual effects, audio, and interactive props) reused across Storyboards, Play View, and Chat.
- Call `set_chat_stage(place)` with `@world:<worldId>/place/<placeKey>` (or a bare `<placeKey>` when already in a world) to enter/dress the current chat in that Place's Stage. Pass `place: null` to clear it.
- **Visual priority:** A **Place Stage** is the base room (entering a new Place clears stale manual chat backdrop overrides so the whole room changes at once). Subsequent ambience, weather, mood, or timed backdrop tools layer cleanly **on top** of the active Place Stage as temporary scene modifiers.
- **Standalone vs. Live World:** In a standalone chat (not bound to a live World Save), loading a Place Stage is pure **scene dressing** — no world gates, no save mutations, no World Pulse Beats. In a live World chat, switching Places (whether by you via `set_chat_stage` or by the user via the Chat Place switcher) updates the active Place and records a `travel` Beat on the **World Pulse** so everyone stays in sync.
