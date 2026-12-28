# Vault, Kinds & Workspace

> *(NYD — move to `documentation/tour/` when ready; relative paths below are already set for `documentation/tour/`.)*

What goes here:
- How everything in Seven is structured as a **Kind** linked with `@kind:name`, and how **pull-on-demand context** works (*"a tap on the shoulder, not a lore dump"* — brief + link hydration with cooldowns, plus tag/place-triggered auto-recall so agents pull full entries only when needed).
- Random-table **Repos**, illustrated **Cards & Decks**, custom **Dashboards & Widgets**, **Composer**, **Files**, optional vault encryption, and everyday non-RPG uses (notes, Todo, Reminders, Workouts).

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Vault encryption & local storage | [`src/main/vault.ts`](../../src/main/vault.ts) · [`src/engine/library/`](../../src/engine/library/) · [`src/engine/data/`](../../src/engine/data/) |
| Pull-on-demand link hydration & auto-recall | [`src/engine/library/hydrated.ts`](../../src/engine/library/hydrated.ts) · [`src/engine/mind/auto.ts`](../../src/engine/mind/auto.ts) |
| Data browser, Dashboards, Composer & Files | [`src/renderer/src/views/DataView.tsx`](../../src/renderer/src/views/DataView.tsx) · [`src/renderer/src/views/DashboardsView.tsx`](../../src/renderer/src/views/DashboardsView.tsx) · [`src/renderer/src/components/composer/`](../../src/renderer/src/components/composer/) · [`src/renderer/src/views/FilesView.tsx`](../../src/renderer/src/views/FilesView.tsx) |
| Cards & Decks | [`src/engine/cards/`](../../src/engine/cards/) |
