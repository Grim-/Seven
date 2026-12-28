# Interfaces

What a thing can do, one interface per file, each with its `is<Name>` guard. Generic code asks for the interface, never for a piece type, so anything that implements it qualifies. Files here import nothing from the pieces, so anything can import them without a cycle.

| Interface | Means | Implemented by |
|---|---|---|
| [ClassHolder](ClassHolder.ts) | Holds classes at levels, each active or restricted. | `Progression` |
| [Invertible](Invertible.ts) | An effect that knows the effect undoing it. | `SetFlag` (own flags), `ApplyBuff` |
| [ReactionHost](ReactionHost.ts) | Holds reactions and says whether they may react. | `Trait`, `Buff` |
| [Lock](Lock.ts) | Can be locked; what it guards asks it first. | `Lockable` |
| [Animate](Animate.ts) | Makes its object act on its own, so a placed one spawns as a being. | `Vessel`, `Locomotion`, `Forms`, `Bond`, `Containment` |
| [AbilityUser](AbilityUser.ts) | Knows abilities, granted and taken back by what granted them. | `Abilities` |
| [Authority](Authority.ts) | Gives its holder a rank and powers in a faction. | `FactionAuthority` |
| [BuffHolder](BuffHolder.ts) | Takes on buffs and ends them. | `Buffs` |
| [Boardable](Boardable.ts) | Has a space of its own to go into. | `Vessel`, `Containment` |
| [Captor](Captor.ts) | Holds other beings inside it, which it can let out. | `Bond`, `Containment` |
| [Carried](Carried.ts) | What an inventory or slot holds; stacks or stays unique. | `Item` |
| [Carrier](Carrier.ts) | Carries crew and passengers between ports. | `Vessel` |
| [Charts](Charts.ts) | Reveals part of a world's maps to whoever has it. | `WorldMap` |
| [Device](Device.ts) | Works only where it is: innate, worn, or carried when it need not be worn. | `Communicator`, `CommandTable` |
| [Fires](Fires.ts) | Runs a list of effects when fired. | `Action` (abilities, items, effects, reactions) |
| [Handles](Handles.ts) | One effect, doing its part when its list fires. | `ActionPiece` |
| [Holds](Holds.ts) | Keeps items: spends, swaps, says whether another fits. | `ItemHolder` (`Inventory`, `Equipment`, `Container`) |
| [Mover](Mover.ts) | Travels on its own, planning time over ground. | `Locomotion` |
| [Passage](Passage.ts) | A way into a place: travel time and whether it is sealed. | `PlaceMapPortal`, `PlaceScene` |
| [Pool](Pool.ts) | Fills and drains up to a maximum. | `Resource` |
| [RestSpot](RestSpot.ts) | Somewhere to rest, on its own terms. | `CampSite`, `ZoneSafety` |
| [Resettable](Resettable.ts) | Has state that can go back to how it started. | `Resource`, `Body`, `Lockable`, `Container`, `Trait` |
| [Owned](Owned.ts) | Belongs to a faction. | `GameEntity` (any thing: a placed object, an item, a character) |
| [ProvidesViews](ProvidesViews.ts) | Provides one or more diegetic views in Play. | `GameEntity` (things with descriptions), `Communicator`, `WorldMap`, `CommandTable`, `OpenShop`, `CampSite`, `RestPoint`, `Container`, `Lockable` |
| [Shapeshifter](Shapeshifter.ts) | Takes on other forms and goes back. | `Forms` |
| [Speaker](Speaker.ts) | Has a mind that can talk, revealed or hidden to a viewer. | `Mind`, `Bond` |
| [TraitHolder](TraitHolder.ts) | Holds traits by id. | `Traits` |
| [ZoneRule](ZoneRule.ts) | A rule for a region or place: overrides the region or adds, and notes for the agent. | `ZoneSafety`, `ZoneTerrain`, `ZoneAura`, `ZoneEncounters`, `ZoneAtmosphere`, `ZonePuzzle` |
| [Mendable](Mendable.ts) | Loses health and can get it back. | `Body` |
| [Upheld](Upheld.ts) | Kept going by a caster's concentration; ends when that cast is no longer held. | `Buff` |
| [Restorable](Restorable.ts) | Has a fallen state (dead, broken) that can be lifted. | `Body` |
| [Reversible](Reversible.ts) | Can take back states it set on its holder, as [Reversal](Reversal.ts)s. | `Trait` |
| [SkillHolder](SkillHolder.ts) | Holds flat bonuses and proficiency tiers per check. | `Progression` |
| [Taggable](Taggable.ts) | Holds its own tags, which can be added and removed. | `Tags` |
| [TagSource](TagSource.ts) | Gives its holder tags while it applies. | `CharacterClass`, `Trait` |

[hasMethods](hasMethods.ts) builds the guards. The piece picker groups pieces by these, through `CAPABILITIES` in `shared/game/capabilities.ts`.
