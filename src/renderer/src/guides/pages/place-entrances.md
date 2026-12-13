---
title: Place objects and entrances
section: Worlds & Maps
order: 55
summary: Give a Place several doors, choose arrivals and build nested interiors.
tags: [places, maps, entrances, interiors, collision, templates]
---

## Set up the maps

In **Worlds → Editor**, attach the outside map and each destination map. Each belongs to this world after attachment. Right-click a map tab to **Update map from template** or **Reset map to template**. Updating keeps locally edited layers. Reset replaces map content. Resolve conflicts with painted cells or bound objects before retrying.

## Place a building

1. Choose **Place** or press **P**, enter a unique name and click the building’s centre on the map.
2. Pick artwork. Adjust scale and rotation. Leave **Unwalkable** on to block movement through the building.
3. Choose **Add entrance to…** and pick a map. Name the door.
4. Click **Approach on map** and drag the marker to a clear spot outside the door. Set **Return** where the party should stand after leaving. Both move with the building’s centre.
5. Set **Arrival** on the destination. Shaded tiles are blocked. Check the Enter label and choose **Apply entrances**.

Repeat **Add entrance to…** for a second gate to the same courtyard or a separate cellar map. Use **Up** and **Down** to order the actions. A Place can stand on unclaimed land.

## Add a room or shop

Select the building and choose **Edit interior** beside the relevant entrance. Use **Place** again to add a child there. Use **Back to** to return to the parent’s exterior.

To use an existing object, open its **Entrances** tab, select an unbound Place and add a door. **Unbind Place** keeps the record and the object separate. Reassign mapped children first.
