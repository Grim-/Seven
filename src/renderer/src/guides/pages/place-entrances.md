---
title: Place objects and entrances
section: Worlds & Maps
order: 55
summary: Connect Map Objects to Places, Visual Scenes, Storyboards, and optional Interior Maps.
tags: [places, maps, entrances, interiors, visual scenes, stage, storyboards, collision, templates]
---

## Unified Travel & Entrances (Map Studio, World Studio & Map Object Studio)

Every Map Object inspector includes a single **Travel & Entrances** section with four picture-first destination modes:

- **Layer / Floor (This Map):** Visual floor thumbnails for moving between layers on the same map (stairs, ladders, trapdoors, basements). Click **Pick on map** to drop the arrival pin directly on open ground, and press **Create matching return** to drop a linked return object on the destination floor in one click. Works directly in **Map Studio** too — multi-floor maps bring their working stairs when added to any World.
- **Another Map:** Pictorial map gallery (**In this world** + **Add from Map Studio**) with optional floor thumbnails and live click-to-place arrival spots, map spawns, or destination Places.
- **Visual Scene:** Pictorial Place gallery showing each Place's `StageSet` backdrop thumbnail, plus inline **Edit Stage** and **New Place Scene** creation.
- **Another World:** Pictorial World cards with optional arrival map selection.

In **Play View**, **left-clicking** an entrance or passage performs its main interaction directly (no automatic walk-up); **right-clicking** opens the menu to move (`Move here`), walk up and enter, or inspect the Place.

## How Map Objects, Places, Visual Scenes & Interior Maps fit together

Every **World Place** (`@world:<world>/place/<key>`) gives both players and agents structured location data (Region, parent `Inside` hierarchy, 1-hop `Exits`, stationed Cast, `Looks`, `Now`, and Place Storyboards) and combines up to three layers:

1. **Physical Map Object (on the exterior map):** The building, cave, gate, or shrine sprite placed on a map — carrying its collision footprint, visual flag states, and gameplay pieces (such as a `Lockable`, `Mind`, or `Reaction`). Right-click any unbound Map Object (or click **+ Place** in its inspector) to choose **Make this a Place…** in one click, and use the **Place ⇄ Object** button in the inspector header to flip instantly between the Place and its physical object.
2. **Visual Scene Stage (`Edit Stage`):** Every Place has an illustrated Visual Scene (backdrop, camera motion, Visual FX, 3-channel audio, and clickable stage props that mutate flags or launch Storyboards). It is used automatically in three places:
   - **Play View Room Entry** whenever the Place has no tactical interior map doors.
   - **Play View Dialogue** whenever conversing at that Place.
   - **Regular & Live World Chats** via the **Place** scene-dressing picker in the Chat top bar.
3. **Optional Interior Tactical Map (`+ Map Door`):** Add one or more doors only when you want entering the Place to transition onto a playable 2D interior map (and preview that interior map live inside the building when zoomed in on the outer map). Without doors, clicking the building in Play View walks to it and opens its **Visual Scene** (still firing any lock or reaction on the building object first).

## Set up the maps

In **World Studio**, choose **Add Map** and pick a map made in Map Studio. The world gets its own copy, so the same house can be added ten times and become ten different homes. Double-click a map tab to rename it, or right-click a map tab to **Update map from template** or **Reset map to template**.

## Place a building & add optional Interior Map Doors

1. Choose **Place** (or right-click an existing prop and choose **Make this a Place…**).
2. In the Place inspector's **Scene** tab, pick a **Backdrop** or press **Edit Stage** to author its Visual Scene (FX, audio, camera, and clickable stage props). If the Place needs no tactical tile map, it is already ready to enter in Play View!
3. To attach a playable interior map, press **+ Map Door** in **Place Entrances**:
   - **1/3 · Place entrance:** Click a clear spot outside the doorway where characters walk to enter.
   - **2/3 · Choose a map and place arrival:** Pick the destination World Map (and map layer) and click an open tile where the party arrives.
   - **3/3 · Place exit return point:** Click where the party stands outside after stepping back out, then press **Apply doors**.

Repeat **+ Map Door** for a back gate, courtyard, or cellar entrance.

## Add nested rooms, sub-map portals & Storyboards

- **Nested Visual Scene rooms:** Press **+ Room** in the Place inspector to create child rooms inside a Place (e.g. *The Gilded Flagon* → *Upstairs Hall*, *Private Study*, *Cellar Stairs*). Players navigate between them via diegetic room buttons at the bottom of the Visual Scene.
- **Room-to-map portals:** Give any room a **Map Portal** piece (in its **Pieces** tab) to make stepping into that passage load a tactical dungeon or interior map.
- **Storyboards:** Bind World Storyboards in the Place's **Storyboards** tab (**Auto on enter** fires automatically whether the Place opens an interior map or a Visual Scene; **Manual** appears as an action emblem inside the Place), or attach a **Run Board** piece / clickable **Stage Prop** to trigger boards on demand.
