# Chat & Tabletop

> *(NYD — move to `documentation/tour/` when ready; relative paths below are already set for `documentation/tour/`.)*

What goes here:
- Default, **Tabletop** (floating, stackable, edge-snapping slates on a live canvas with custom backdrops), and **Cinema** chat modes (`Shift+V`).
- Interactive chat elements, agent UI cards, weather/ambience overlays, checkpoints, context caching, and global/RAG search (`Ctrl+K`).

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Chat view & modes (Default, Tabletop, Cinema) | [`src/renderer/src/views/ChatView.tsx`](../../src/renderer/src/views/ChatView.tsx) · [`src/renderer/src/views/chat/`](../../src/renderer/src/views/chat/) |
| Chat engine & checkpoints | [`src/engine/chat/`](../../src/engine/chat/) · [`src/engine/checkpoints/`](../../src/engine/checkpoints/) |
| Interactive agent UI cards | [`src/modules/ui/`](../../src/modules/ui/) |
