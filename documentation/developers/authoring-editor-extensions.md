# Authoring Seven Editor Extensions (Brushes, Canvas Tools, VFX Nodes, Graph Nodes & Map Generators)

> **For AI Agents & Extension Authors:** Point any coding agent at this document and ask for a new brush, canvas tool, VFX particle behavior/shape/motion/layer/sprite, Storyboard node, or Map Generator archetype. Every extension below is **100% modular** — zero core edits required.

---

## 1. Terminology (Never Conflate These Three)

| Term | What It Is |
|---|---|
| **Module** | An installable Seven bundle (`module.json`) that can provide Data Kinds, Views, Agent Tools, **and** Editor Extensions (`"editorExtensions": { ... }`). |
| **Agent Tool** | An LLM-callable function (`ToolDef`) provided by a Module. |
| **Canvas Tool** | An interactive viewport pointer tool (`CanvasTool`) inside an editor (Map, World Atlas, VFX, Node Graph) with an explicit lifecycle mode (`modal`, `one-shot`, `armed`, `stroke`). |

---

## 2. Three Ways to Install an Extension

### Way A — Instant Drop-In Pack (No Rebuild Required!)
1. Create a folder: `<SEVEN_HOME>/extensions/<my-pack>/`
2. Put your script (e.g. `vortex.js`) and an `extension.json` manifest in that folder:
   ```json
   {
     "id": "my-vortex-pack",
     "name": "My Vortex VFX Pack",
     "version": "1.0.0",
     "description": "Adds a Vortex Swirl particle behavior and Star brush.",
     "contributes": {
       "vfx": ["vortex.js"],
       "brushes": ["starBrush.js"]
     }
   }
   ```
3. Restart Seven (or trigger Extension Reload). Seven discovers and loads it automatically.

### Way B — Bundled Inside a Seven Module (`module.json`)
Add an `"editorExtensions"` block to your Module's `module.json`:
```json
{
  "id": "my-rpg-module",
  "name": "My RPG Module",
  "version": "1.0.0",
  "editorExtensions": {
    "brushes": ["ext/starBrush.js"],
    "canvasTools": ["ext/hexStampTool.js"],
    "vfx": ["ext/vortex.js"],
    "nodes": ["ext/weatherCheckNode.js"],
    "mapGenerators": ["ext/archipelagoGen.js"]
  }
}
```
When the user enables or disables your Module in Seven, **every** extension it registers automatically activates and unregisters cleanly!

### Way C — Built-In Repo Glob (For Seven Contributors)
Drop a `.ts` file directly into the matching auto-discovered folder — `import.meta.glob(..., { eager: true })` picks it up automatically with zero central import lists:

| Extension Kind | Auto-Discovered Glob Folder |
|---|---|
| Brush Shape | `src/shared/extensions/brushes/defs/*.ts` |
| Tileset Resolver | `src/shared/extensions/tilesets/defs/*.ts` |
| Map Canvas Tool | `src/renderer/src/components/maps/tools/defs/*.ts` |
| VFX Particle Behavior | `src/renderer/src/vfx/behaviors/defs/*.ts` |
| VFX Spawn Shape | `src/renderer/src/vfx/shapes/defs/*.ts` |
| VFX Motion Driver | `src/renderer/src/vfx/motion/defs/*.ts` |
| VFX Layer Type | `src/renderer/src/vfx/layers/defs/*.ts` |
| VFX Procedural Sprite | `src/renderer/src/vfx/sprites/defs/*.ts` |
| Storyboard Node (Schema/UI) | `src/shared/game/storyboards/defs/*.ts` |
| Storyboard Node (Engine Runner) | `src/engine/storyboards/nodes/defs/*.ts` |

---

## 3. Declarative Parameter Schema (`ExtensionParamField`)

Any VFX Behavior, Spawn Shape, Motion Driver, Custom VFX Layer, or Custom Graph/Storyboard Node can declare a `params` array. Seven's `ExtensionSchemaInspector` automatically renders rich Seven controls (never basic browser sliders or dropdowns!):

| `kind` | Rich Seven UI Control Rendered | Required Fields |
|---|---|---|
| `'number'` | **`ScrubNumber`** (drag-to-scrub fill bar, Shift fine-scrub, click-to-type, hover reset) packed in 2-col grids | `id, label, min, max, default` (`step?, unit?, group?, hint?`) |
| `'range'` | **`RangeSlider`** (dual-thumb bounded min/max with draggable span, default tick markers & reset) | `id, label, min, max, default: [lo, hi]` (`step?, unit?, group?, hint?`) |
| `'vec2'` | **`VectorField`** (2-channel `ScrubNumber` pair with proportional/uniform link toggle — ideal for W×H or X/Y) | `id, label, min, max, default: [a, b]` (`labels?, keys?, proportional?, linkable?, step?, unit?`) |
| `'boolean'` | **`Toggle`** | `id, label, default` |
| `'choice'` | **`Segmented`** (≤ 4 options) or searchable **`BrowsePick`** (> 4 options) | `id, label, options: [{ value, label, hint? }], default` |
| `'weights'` | **`WeightRibbon`** (proportional bar + click/right-click/wheel chips) | `id, label, items: [{ id, label, hint? }], default` |
| `'color'` | **`VfxColorField`** (hex wheel + theme swatches) | `id, label, default` |
| `'colorStops'` | **`VfxColorStopsEditor`** (gradient over lifetime) | `id, label, default` |
| `'curve'` | 3-point curve scrubber (`Start / Mid / End`) | `id, label, default` (`min?, max?`) |
| `'text'` | **`Input`** or **`Textarea`** (`multiline: true`) | `id, label, default` (`placeholder?`) |
| `'entity'` | Native Seven picker (`vfx` → `VfxPicker`, `storyboard` → `StoryboardSelect`, `audio` → `AudioAssetTilePicker`) | `id, label, entityKind` |

---

## 4. Runtime SDK Reference (`sdk`)

Every `.js` file loaded from `<SEVEN_HOME>/extensions/` or `module.json` (`editorExtensions`) receives `sdk` via `function register(sdk) { ... }` (or top-level `sdk`):

- **Map / Canvas:** `sdk.BrushShapeDef`, `sdk.CanvasTool`, `sdk.TilesetResolverDef`, `sdk.registerBrushShape(shape)`, `sdk.registerCanvasTool(tool)`, `sdk.registerTilesetResolver(resolver)`, `sdk.registerMapGenerator(archetype)`
- **Graph / Storyboard Nodes:** `sdk.registerGraphNode(def)`, `sdk.registerRunNode(kind, { effect?, step? })`
- **VFX Studio (All 7 Registries):** `sdk.VfxBehaviorDef`, `sdk.VfxSpawnShapeDef`, `sdk.VfxMotionDriverDef`, `sdk.VfxLayerDefExt`, `sdk.registerVfxBehavior(def)`, `sdk.registerVfxSpawnShape(def)`, `sdk.registerVfxMotionDriver(def)`, `sdk.registerVfxLayer(def)`, `sdk.registerVfxSprite(def)`, `sdk.registerVfxScreenImpact(def)`, `sdk.registerVfxPrefab(prefab)`

---

## 5. Copy-Paste Examples

### Example 1: Custom Paint Brush Shape (`brushes` → `starBrush.js`)
```js
function register(sdk) {
  class StarBrush extends sdk.BrushShapeDef {
    id = 'star'
    label = '5-Pt Star'
    icon = 'Star'
    description = 'Paints a 5-pointed star footprint'
    order = 60

    sample(cx, cy, radius, opts) {
      const out = []
      const r = Math.max(1, Math.round(radius))
      const density = opts?.density ?? 1
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const dist = Math.hypot(dx, dy)
          if (dist > r) continue
          const angle = Math.atan2(dy, dx)
          const starLimit = r * (0.55 + 0.45 * Math.cos(5 * angle))
          if (dist <= starLimit && Math.random() <= density) {
            out.push({ col: cx + dx, row: cy + dy, weight: 1 - dist / Math.max(1, starLimit) })
          }
        }
      }
      return out
    }
  }
  sdk.registerBrushShape(new StarBrush())
}
```

### Example 2: Custom VFX Particle Behavior (`vfx` → `vortex.js`)
```js
function register(sdk) {
  class VortexBehavior extends sdk.VfxBehaviorDef {
    id = 'vortex_swirl'
    label = 'Vortex Swirl'
    group = 'Forces'
    icon = 'Orbit'
    description = 'Pulls particles into a swirling vortex around the emitter origin'
    params = [
      { kind: 'number', id: 'swirl', label: 'Swirl', min: -600, max: 600, step: 10, unit: 'px/s²', default: 220 },
      { kind: 'number', id: 'pull', label: 'Inward Pull', min: -300, max: 300, step: 10, unit: 'px/s²', default: 80 }
    ]
    defaultParams = { swirl: 220, pull: 80 }

    apply(p, dt, params, ctx) {
      if (!ctx) return
      const dx = p.x - ctx.origin.x
      const dy = p.y - ctx.origin.y
      const dist = Math.max(8, Math.hypot(dx, dy))
      const nx = dx / dist
      const ny = dy / dist
      const swirl = Number(params.swirl ?? 220)
      const pull = Number(params.pull ?? 80)
      // Tangential swirl + inward pull
      p.vx += (-ny * swirl - nx * pull) * dt
      p.vy += (nx * swirl - ny * pull) * dt
    }
  }
  sdk.registerVfxBehavior(new VortexBehavior())
}
```

### Example 3: Custom VFX Procedural Sprite (`vfx` → `hexRuneSprite.js`)
```js
function register(sdk) {
  sdk.registerVfxSprite({
    id: 'hex_rune',
    label: 'Hex Rune',
    category: 'energy',
    draw(ctx, s) {
      const c = s / 2
      const r = s * 0.4
      ctx.strokeStyle = 'hsl(0 0% 100% / 1)'
      ctx.lineWidth = s * 0.06
      ctx.beginPath()
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 - Math.PI / 2
        const x = c + Math.cos(a) * r
        const y = c + Math.sin(a) * r
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.closePath()
      ctx.stroke()
    }
  })
}
```

### Example 4: Custom Storyboard Node with UI Schema + Engine Execution (`nodes` → `coinFlipNode.js`)
```js
function register(sdk) {
  // 1. Renderer Metadata, Ports & Rich Inspector Schema
  sdk.registerGraphNode({
    id: 'ext_coin_flip',
    graphScope: 'storyboard',
    group: 'Flow & Logic',
    subgroup: 'Random & Chance',
    label: 'Weighted Coin Flip',
    description: 'Branches Heads or Tails with a configurable bias percentage.',
    icon: 'Coins',
    tone: 'cyan',
    outputs: [
      { id: 'heads', label: 'Heads', tone: 'ok' },
      { id: 'tails', label: 'Tails', tone: 'alert' }
    ],
    defaultData: { headsChance: 50, saveVar: '' },
    params: [
      { kind: 'number', id: 'headsChance', label: 'Heads Chance', min: 0, max: 100, step: 5, unit: '%', default: 50 },
      { kind: 'text', id: 'saveVar', label: 'Store Result In Var', placeholder: 'e.g. lastFlip', default: '' }
    ]
  })

  // 2. Engine Runtime Execution (runs automatically inside StoryboardRunner!)
  sdk.registerRunNode('ext_coin_flip', {
    step(node, rt) {
      const chance = Number(node.data?.headsChance ?? 50)
      const isHeads = Math.random() * 100 < chance
      const varName = String(node.data?.saveVar ?? '').trim()
      if (varName) rt.setVar(varName, isHeads ? 'heads' : 'tails')
      return { port: isHeads ? 'heads' : 'tails' }
    }
  })
}
```

---

## 6. Map Generator Nodes (`sdk.registerMapGenNode`)

Drop built-in procedural map nodes into `src/renderer/src/components/maps/generator/nodes/defs/*.ts` (auto-discovered via `import.meta.glob`), or register them at runtime from any Seven Module / `<SEVEN_HOME>/extensions/` pack using `sdk.registerMapGenNode(def)`. Parameters declared in `params` auto-render using Seven's rich controls (`ScrubNumber`, `RangeSlider`, `VectorField`, `WeightRibbon`, `Toggle`, `BrowsePick`).

```js
export function activate(sdk) {
  sdk.registerMapGenNode({
    id: 'ext_ring_atoll',
    label: 'Ring Atoll Mask',
    group: 'Sources',
    description: 'Creates a procedural ring-shaped lagoon atoll mask.',
    tone: 'ok',
    inputs: [],
    outputs: [{ id: 'mask', label: 'Atoll Mask', signal: 'mask', tone: 'ok' }],
    params: [
      { kind: 'range', id: 'radii', label: 'Inner / Outer Radius', min: 0.05, max: 0.48, step: 0.01, default: [0.22, 0.4] }
    ],
    evaluate(ctx) {
      const [rIn, rOut] = ctx.params.radii ?? [0.22, 0.4]
      const { width: w, height: h } = ctx
      const cx = w / 2
      const cy = h / 2
      const minDim = Math.min(w, h)
      const mask = new Uint8Array(w * h)
      let cellCount = 0
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const d = Math.hypot(x - cx, y - cy) / minDim
          if (d >= rIn && d <= rOut) {
            mask[y * w + x] = 1
            cellCount++
          }
        }
      }
      return { mask: { kind: 'mask', data: { width: w, height: h, seed: ctx.numericSeed, mask, cellCount } } }
    }
  })
}
```

---

## 7. Prompt Template for Users

Paste this into any AI coding agent:

> Read `documentation/developers/authoring-editor-extensions.md` in Seven. Build me a **`<describe what you want, e.g. "Vortex Swirl VFX behavior" / "Hexagon Paint Brush" / "Skill Check Storyboard Node" / "Voronoi Biomes Map Generator Node">`** as a drop-in Seven extension. Give me the complete `.js` file, the `extension.json` (or `module.json` snippet), and exact instructions on where to place it in `<SEVEN_HOME>/extensions/` (or the repo glob folder).
