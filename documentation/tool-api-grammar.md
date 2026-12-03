# Tool API Grammar & Copy Rules

Reference for why Seven formats tool definitions, results, and errors the way it does. Keep existing working tools intact — apply these rules when tightening copy, fixing dead-end errors, or adding new tools.

---

## Why

- **Tool responses sit inside the model's working memory.** An agent treats tool outputs and errors as part of its own loop while solving a task. Conversational prose and scolding waste tokens and blur what to do next.
- **Unstructured errors drift into dead ends.** Without a fixed grammar, each tool invents random strings (`"No X"`, `"Done"`) that tell the model *that* something failed, not *how* to recover.
- **Concrete examples poison smaller models.** Fake names in schemas and errors (`recipes/pancakes`, `Valerius`, `demon OR fiend`, `Buy milk`) get hallucinated verbatim or go stale.
- **Hardcoded inline strings don't scale.** Scattering error/result text across modules guarantees drift, duplication, and zero localization path.

---

## 1. Split Intent from Execution

- **`ToolDef.intent` = the goal.** One or two lines stating *what* the tool accomplishes and *when to reach for it*. No parameter mechanics.
- **`params` = structural contract only.** Types, enums, null/omit behavior, and abstract format patterns (`<folder>/<page>`, `@kind:<id>`). Never invent domain examples.
- **Never lie or assume disabled modules.** Always use real tool names (`read_kind`, not `read`) and never suggest another tool (`add_to_board`, stage, etc.) unless it is enabled for the agent.

---

## 2. The Four-Frame Response Grammar

Every tool response uses flat `key: value` lines in one of four frames so models learn the shape once and immediately see the recovery move.

### `error` — call failed (self-healing)
```text
error: <param or target + exact reason>
closest: <nearest real match(es)>          # when near matches exist
valid: <allowed or existing values>        # capped list when bounded/small
default: <behavior when omitted / null>    # when null has a useful default
fix: <concrete next call or valid retry>   # REQUIRED — no dead-end errors
```

### `blocked` — harness stopped the call (repeat limit, vault locked, user stop)
```text
blocked: <why the call did not run>
fix: <what to do instead>
```

### `empty` — call succeeded, zero exact matches
```text
empty: <what was searched and missed>
nearest:                                   # optional relaxed/closest hits
  <hit lines>
fix: <how to broaden, relax filters, or list all>
```
Always return `empty: true` on `ToolOutput` so struggle detection works across every lookup tool.

### `ok` — call succeeded
```text
ok: <past-tense outcome + exact id and @kind:id link>
<payload, if any>
note: <only real constraints: truncated, offset=N, already on screen>
```
Never return a bare acknowledgement (`"Done"`, `"None."`, `"Shown."`). State what changed, its id/link, or what the user now sees.

---

## 3. Lookups & Self-Healing Rules

- **Normalize via `toId`.** Every lookup by name or id compares through `toId` (`src/shared/ids.ts`), so `Some Character` and `some_character` always resolve identically.
- **Atomic before mutate.** Validate inputs and resolve targets before writing state so retries are safe.
- **No silent drops.** Don't silently ignore bad enum values, out-of-range levels, or unmatched `resolve_thread` targets — fail with `valid:` / `closest:` / `fix:`.

---

## 4. Central Language Key File (`src/shared/lang/`)

- **Single source of truth:** `src/shared/lang/en.json` holds all tool error, harness, and result templates; `src/shared/lang/index.ts` exposes `t(key, vars)` across engine, modules, main, and renderer via `@shared/lang`.
- **What goes where:**
  - **In `en.json`:** tool errors, harness blocks/prompts, empty-search fallbacks, and result templates.
  - **On `ToolDef`:** `intent` (and parameter schemas) stay on the tool definition.
- **Naming:** flat dot-namespaced keys — reuse `tool.error.*` and `tool.result.*` first; add `tool.<module>.error.*` / `tool.<module>.result.*` only for domain-specific copy. Single-pass `{var}` placeholders only.
- **Extensibility:** future locales or add-ons register via `registerLang(locale, entries)` and `tDynamic(key, vars)` with automatic per-key fallback to `en`.

---

## 5. Adding to the Grammar

- **Prefer the existing 4 frames and shared keys.** Consistency beats cleverness — a new phrasing for the same failure mode weakens the grammar.
- **When to add a new slot or frame:** only when agents hit a distinct recurring signal that the 4 frames cannot express cleanly (e.g., partial mutation vs. atomic rollback).
- **How to add one:**
  1. Add the slot/frame definition to this file with its exact purpose.
  2. Add its key(s) to `src/shared/lang/en.json`.
  3. Enforce it in `src/engine/tools/reply.ts` so every tool emits the exact same shape instead of hand-formatting strings.

---

## 6. Migrating Another Module (Handoff Checklist)

Use **Core** (`src/modules/core/tools.ts`, `schemaTool.ts`, `characterTools.ts`) as the reference implementation. Do not change working tool names, parameter names, or working behavior unless fixing a real bug.

1. **Add `category` & `intent` on each `ToolDef`:**
   - Replace `description` with `intent` (1–2 lines stating the *goal*).
   - Add `category` on dense modules (e.g., `world`) so the UI (`ToolCategoryToggles`, `ToolApiList`, `Toolsets`) automatically groups and toggles sections via `offTools`. Skip `category` on tiny 1–3 tool modules.
2. **Clean `params`:** strip invented concrete examples; keep only types, enums, null/omit behavior, and abstract formats (`@kind:<id>`, `<folder>/<page>`).
3. **Normalize lookups:** match names/ids through `matchById` / `toId` and pass `closest: closestIds(...)` + `valid: [...]` on misses.
4. **Move error & result copy to `src/shared/lang/en.json`:** reuse `tool.error.*` / `tool.result.*` first; add `tool.<module>.*` only for module-specific wording.
5. **Emit only the 4 frames via `src/engine/tools/reply.ts`:**
   - Failures → `toolFail({ error, closest?, valid?, onNull?, fix })` (`fix` is required).
   - Empty lookups → `toolEmpty({ empty, nearest?, fix })` (automatically sets `empty: true`).
   - Successes → `toolOk({ ok, body?, note?, view?, images? })` (include exact `id` and `@kind:id` link; never advertise tools that may be disabled).
6. **Verify:** `npm run typecheck:node` and `npm run typecheck:web` (0 errors), and update module progress in `docs/plans/02_tool-api/README.md`.

