---
title: Faction ranks and command
section: Worlds & Maps
order: 57
summary: Give each faction its own ladder of ranks, grant characters authority on it, and gate command tables by rank.
tags: [faction, ranks, authority, command table, decrees, storyboards, play]
---

## Each faction has its own ladder

In **World Studio**, open the **Factions** slate, pick a faction and choose **Edit**. Under **Ranks**, add a row for each step: a name and a level. A higher level outranks a lower one, and the list is kept lowest first. Open a row to give the rank a picture and a description.

A rank needs a name and a level, or it is dropped when you save. Two factions can use completely different ladders: a guild of Apprentice, Journeyman and Master; a church of Acolyte, Priest and High Priest.

## Give a character authority

Add **Faction Authority** to a character's pieces. Pick the faction, then the rank, which only offers that faction's ladder. A rank no longer on the ladder shows in red.

A storyboard's **Faction Authority / Rank** node and the **Grant Faction Authority** world change do the same thing during play. Both need a rank: without one, nothing is granted and the problem shows in Problems.

## Command tables

Add **Command Table** to a map object, a place or an item, and pick the faction it commands. A table with no faction can't be used.

Set **Required rank** to let only that rank or higher command from it, or leave it empty for anyone holding authority in that faction. In Play, choose **Command from …** on the table.

## Worlds made before ladders

Factions saved before ladders existed have no ranks. Run the **Factions get their own rank ladders** conversion to give each of them Envoy, Officer, Steward and Leader, so the ranks your characters and tables already use keep working. Rename or replace them afterwards.
