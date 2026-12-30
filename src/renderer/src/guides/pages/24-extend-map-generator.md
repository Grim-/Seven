---
title: "Map Generator: Recipes & Custom Nodes"
kind: prompt
section: Add-ons & Extending Seven
order: 68
summary: Ask any AI agent to write an importable .maprecipe for a specific map look, or build custom Map Generator node extensions.
tags: [extensions, map generator, nodes, recipes, maprecipe, prompt, agent]
---

You can ask any AI agent to design a complete **Map Recipe** (`.maprecipe`) for a specific look — volcanic islands, split tectonic canyons, frozen dungeons, ruined citadels — and load it into Seven with **one click**, no code or restart required.

All node, biome, tile, and recipe lists inside the prompts below are filled in live from your Seven each time you open this page.

## Ask an Agent for a Map Recipe (`.maprecipe`)

1. Copy the **Map Recipe Builder** prompt below into any AI agent (inside Seven or an external model) and describe the map you want at the end.
2. **If the recipe uses only built-in nodes/biomes (or inline SVG/PNG images):** copy the `.maprecipe` block, click **Import** in Map Generator, and paste it in.
3. **If the agent also generated custom image files** (heightmaps, masks, painted layouts like `island_mask.png`): keep the `.maprecipe` file and its image files in the **same folder**, then drop the `.maprecipe` file onto Seven (or choose it via **Import**). Seven automatically imports every sidecar image listed in `[assets]` into your vault and wires it into each `image_field` node.
4. Nodes auto-arrange on the canvas. If a recipe mentions a biome you don't have installed, **Graph Problems** points straight to that node so you can pick a replacement.

```prompt:Seven_Map_Recipe_Builder
You are writing a Map Recipe (`.maprecipe`) for Seven's Map Generator.
Return ONLY a single fenced ```maprecipe block with no extra explanation outside it.

Format (flat, sectioned, order-independent):
- `[meta]` holds `name`, `category`, `size` (tiles, e.g. 64 or 96), `seed`, and `description`.
- `[assets]` (optional) declares custom images used by `image_field` nodes:
  - **Sidecar file (when you can write files for the user):** save `my_map.maprecipe` and `island_mask.png` in the **same folder**, declare `island = island_mask.png` in `[assets]`, reference it on `image_field` as `image="asset:island"`, and tell the user to import/drop `my_map.maprecipe` into Seven (Seven imports the sidecar images automatically).
  - **Single-paste inline image (when replying in chat only):** embed a base64 PNG or SVG directly as `island = data:image/svg+xml;base64,...` (or `data:image/png;base64,...`) in `[assets]` so the user only pastes one block into **Import**.
- `[properties]` (optional) declares the graph's settings, what a Subgraph running it shows and sets: `<id> = <type>(value=<default>) name="Shown Name" section="Heading" hint="What it does" exposed=true` (only `exposed=true` ones are shown on a Subgraph) (types: `float`, `int`, `bool`, `vec2`, `color`, `tile`, `biome`, `image` (give its picture with a `value_image` node wired into `image_field.image`); `span={ min: 0, max: 1, step: 0.01 }` for a number's range).
- A recipe that makes a map starts from a `root` (Map Root) node; one that changes a map it is given starts from a `map_in` (Map In) node instead, whose `out` is that map with every value behind its tiles.
- `[nodes]` declares each node as `<id> = <node_kind>(<port_or_setting>=<value>, ...)`.
  - Omit `at=x,y` coordinates — Seven auto-lays out the graph on import.
  - Optional trailing modifiers after `(...)`: `label="Title"`, `property=<id>` (on a Value node such as `value_float` or `value_tile`: it gives that property), `expose=[out]` (an output a Subgraph running this graph gives), `inputs=[c, d]` (extra variadic inputs), `seed=7`.
  - Values can be numbers, booleans, bare identifiers (`temperate`, `lava`), quoted strings (`"Molten Core"`), arrays (`[64, 64]`), or objects (`{ t: 0, value: 1 }`).
- `[wires]` connects outputs to inputs as `<fromNode>.<fromPort> -> <toNode>.<toPort>`.
  - Any compatible port wires directly into any other (numbers, masks, heightmaps, and ID grids all use `float`).
  - Unfold a Map output by dot-path: `dungeon.dungeon.rooms` (ID grid: 0 = empty, 1..N = room ID), `dungeon.dungeon.floor`, `land.terrain.height`, `land.terrain.tiles`, `land.terrain.biome`.
  - Write back into a Map input by dot-path: `out.map.temperature`, `out.map.height`, `out.map.biome`.

Example:
[meta]
name = Dungeon Rooms by Biome
category = Custom
size = 64
seed = dungeon-rooms-7
description = Rooms get Ice Cave or Lava Cave at random, with a south-hot temperature gradient.

[nodes]
start = root(size=[64, 64])
dungeon = dungeon_standard(biome=stone_dungeon)
rooms = randomize_biome(chance=1, a=ice_cave, b=lava_cave) inputs=[b]
grad = gradient_linear(angle=90)
noise = noise_mask
heat = math_multiply
warm = math_add(b=0.45)
out = map_output(layerName="Dungeon Rooms")

[wires]
start.out -> dungeon.in
dungeon.dungeon.rooms -> rooms.shapes
dungeon.dungeon -> out.map
rooms.out -> out.map.biome
grad.out -> heat.a
noise.noise -> heat.b
heat.out -> warm.a
warm.out -> out.map.temperature

Rules:
- Start with a `root` node and finish with a `map_output` node.
- ONLY use node kinds, port IDs, biome IDs, tile IDs, and subgraph recipe IDs from the lists below.
- If the recipe uses `image_field` with no picture of its own, add an exposed `image(value="")` property wired in through `value_image`, so the user picks theirs beside the recipe's other settings. Omit `size` for the picture to fill the whole map.
- Useful patterns: `fill_map` fills a whole map when `mask` is unwired, or fills inside/outside with `invert=true` and `fill=none` for transparent stamp maps; `select_tile(match=liquid)` selects all water/lava tiles in one node; `transform_symmetry` adds offset/rotate/scale/mirror/N-fold radial symmetry to any field or Map; `noise_worley` outputs `f1`/`f2`/`edge`/`cellId`; `flow_accumulation` outputs `flow`/`rivers`/`watersheds`; `erosion_hydraulic` and `erosion_thermal` output sculpted `height` plus `erosion`/`sediment`/`talus` masks.

Map nodes this Seven has (id — name [group]; in/out ports with types; settings):
{{live:mapNodes}}

Biomes this Seven has:
{{live:mapBiomes}}

Tiles this Seven has:
{{live:mapTiles}}

Existing recipes usable via `subgraph(graph=<id>)`:
{{live:mapRecipes}}

Describe the map I want:
```

## Write a Custom Map Node Extension

If you want a brand-new node type (not just a graph of existing nodes):

1. Create a folder `extensions\my-map-nodes\` with an `extension.json` (see [Extending Seven with Nodes & Recipes](guide:23-extending-nodes-and-recipes)) listing your file under `"mapGenerators"`.
2. Copy the **Map Node Builder** prompt below into a coding agent and describe the node you want at the end.
3. Save the generated file into that folder and restart Seven.

```prompt:Seven_Map_Node_Builder
You are writing a Map Generator extension for Seven. Write ONE JavaScript ES module file that exports `activate(sdk)`. It must not import anything: everything comes from `sdk`.

What a map graph is:
- Nodes declare typed inputs and outputs using `sdk` port classes (never inline `{ type: '...' }` objects):
  `sdk.FloatPort`, `sdk.IntPort`, `sdk.BoolPort`, `sdk.Vec2Port`, `sdk.RangePort`, `sdk.ColorPort`, `sdk.ImagePort`, `sdk.TilePort`, `sdk.BiomePort`, `sdk.MapPort`, `sdk.PolyPort`, `sdk.OperandPort`, `sdk.AnyPort`.
- Values (what `io.input(id)` returns, and what you return per output id):
  - numbers / masks / ID grids: `{ kind: 'number', type: '<type id>', lanes: Comp[] }` where `Comp` is a single number or a per-cell grid `{ width, height, values: Float32Array }`. Region/room/landmark grids use `0` = empty and `1..N` = region ID.
  - other kinds match the types below (`map`, `tile`, `biome`).

A node:
class MyNode extends sdk.MapNodeDef {
  id = 'myext_unique_id'          // never reuse an id from the list below
  label = 'Short Name'
  group = 'Group In The Menu'
  description = 'One sentence: what it does.'
  inputs = [
    new sdk.FloatPort('in', 'In', { hint: 'Input value or mask.' }),
    new sdk.FloatPort('strength', 'Strength', { default: 0.5, span: { min: 0, max: 1, step: 0.05 }, section: 'Settings' })
  ]
  outputs = [
    new sdk.FloatPort('out', 'Out', { hint: 'Processed output.' })
  ]
  evaluate(io) {                  // io.input(id), io.param(key), io.width, io.height, io.seed, io.issue('message')
    const v = io.input('in')
    if (!v || v.kind !== 'number') { io.issue('Wire a number or mask into In'); return {} }
    return { out: v }
  }
}
sdk.registerMapGenNode(new MyNode())

To ship a `.maprecipe` alongside your node:
sdk.registerMapRecipe(`
[meta]
id = myext:my-recipe
name = My Recipe
category = Custom
size = 64
description = One sentence.

[nodes]
start = root(size=[64, 64])
out = map_output(layerName="My Map")

[wires]
start.out -> out.map
`)

For simple per-number maths, extend `sdk.MathNodeDef` and implement `apply(values) { return number }`.

Rules:
- Never throw for bad input: call `io.issue('how to fix it')` and return `{}`.
- Never mutate input arrays in place; allocate new Float32Arrays.
- Keep descriptions and hints to one short sentence.

Types this Seven has:
{{live:graphTypes}}

Map nodes this Seven has:
{{live:mapNodes}}

Biomes this Seven has:
{{live:mapBiomes}}

Tiles this Seven has:
{{live:mapTiles}}

What I want:
```
