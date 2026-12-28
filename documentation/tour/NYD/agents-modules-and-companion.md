# Agents, Modules, Extensions & Companion

> *(NYD — move to `documentation/tour/` when ready; relative paths below are already set for `documentation/tour/`.)*

What goes here:
- 30+ optional, toggleable **Modules** (turn on RPG, Weather, VFX, Dice, Web, Python, Reminders, Workout — or turn them off without losing data), plus agent memory, routines, and tool permissions/sandboxing.
- Installable **Add-on Modules** & **Editor Extensions** (`module.json`, custom nodes, recipes, and canvas tools) and the **LAN Gateway / Android Companion** (QR pairing over home Wi-Fi with device permission levels).

## Where the Code Lives

| Part | Path |
| :--- | :--- |
| Built-in toggleable modules | [`src/modules/`](../../src/modules/) |
| Agents, tools & permission safeguards | [`src/engine/agents/`](../../src/engine/agents/) · [`src/engine/tools/`](../../src/engine/tools/) · [`src/engine/permissions/`](../../src/engine/permissions/) |
| Add-on & editor extension registries | [`src/engine/extensions/`](../../src/engine/extensions/) · [`src/shared/extensions/`](../../src/shared/extensions/) |
| LAN Gateway & Android companion app | [`src/main/network/`](../../src/main/network/) · [`android/`](../../android/) |
