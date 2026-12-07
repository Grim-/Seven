# Game Engine & Data-Defined ECS

Seven's RPG mechanics live in `src/shared/game/` and follow a strict pure data-defined Entity-Component-System (zero hardcoded keyword/tag sniffing).
Every capability (containers, locks, communicators, light sources, flammability, corpses, camp kits, etc.) is a registered ECS `Component` (`src/shared/game/components/`) with typed `PARAMS` schemas attachable to Items, Characters, Creatures, or Map Objects.
Game definitions (Items, Abilities/Spells, Traits, Buffs, Classes, Stats, Skills/Checks, Slots, Damage Types, Loot Tables) are edited in `GameDefEditor` with mandatory artwork (`GameArtTile`) and descriptions, resolving instance params with `catalog.template(...)` fallback.
Shared dice, opposed checks, mutations (`src/shared/game/mutations`), and conditions (`src/shared/game/core/conditions`) run consistently across Play View, Storyboards, and agent tools.
Works with: `play-view.md`, `characters-and-avatars.md`, `storyboards-and-vn-stage.md`, `portability-and-exports.md`.
