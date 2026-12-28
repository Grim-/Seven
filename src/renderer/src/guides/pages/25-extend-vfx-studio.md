---
title: "VFX Studio: Recipes (.vfxrecipe), Nodes & Behaviours"
kind: prompt
section: Add-ons & Extending Seven
order: 69
summary: Generate event-driven .vfxrecipe effects with an AI agent, or add custom behaviours, spawn shapes and motion paths to VFX Studio.
tags: [extensions, vfx, particles, behaviours, recipes, vfxrecipe, prompt, agent]
---

VFX Studio runs **event-driven node graphs**. Every graph starts at a permanent **`VFX Root` (`vfx_root`)** node whose event outputs (`start`, `stop`, `impact`, `travel`, plus custom events) drive layers and timing nodes (`Delay`, `Repeat`, `Sequence`, `Chance`, `Cooldown`). Each layer owns its own `playMode` (`one_shot` or `looping`) and fires `onStart` / `onEnd` so you can chain multi-stage effects like:

`root.start -> charge.start` → `charge.onEnd -> wait.in` → `wait.out -> blast.start`

## Generating a VFX Recipe with an Agent (`.vfxrecipe`)

The fastest way to create a complex effect is to ask an AI agent (inside Seven or an external model/script) for a **`.vfxrecipe`**:

1. Copy the **`Seven_VFX_Recipe_Builder`** prompt below into any AI agent and describe the effect you want at the end.
2. **Text-only / inline SVG recipe:** copy the `.vfxrecipe` block it returns, click **Import** in VFX Studio, and paste it in.
3. **Recipe with custom particle images (sidecar files):** if the agent generates custom `.png` / `.webp` / `.svg` particle textures alongside the recipe, keep the `.vfxrecipe` file and its image files in the **same folder**, then drop the `.vfxrecipe` file onto Seven (or choose it via **Import**). Seven automatically imports every sidecar image declared in `[assets]` into your vault and wires it straight onto each `Particle System`, `Sprite Flash`, or `Ground Decal` node.

```prompt:Seven_VFX_Recipe_Builder
You are authoring a Seven `.vfxrecipe` effect graph. Return ONLY a single fenced `vfxrecipe` code block — no prose before or after.

Format (flat, sectioned, lossless):
# Seven VFX Recipe v1
[meta]
id = my_effect_id
name = My Effect Name
category = spell          # spell | combat | weather | ambient | screen | prop
space = world             # world | screen | projectile
warmupMs = 0              # >0 for steady looping weather/torches
atmosphere = false        # true only for looping full-screen weather/ambience
description = One-line summary.

[assets]
# Optional custom particle/decal images — either sidecar files beside the .vfxrecipe on disk
# OR inline data:image/... URIs for single-paste import:
#   spark = spark.png
#   rune = data:image/svg+xml;base64,...
# Reference on any sprite port as: sprite=asset:spark  (or sprite=asset:sheet#frame_01)

[events]
# Optional custom gameplay event outputs on VFX Root (one per line, e.g. onHit, onCrit)

[nodes]
root: vfx_root
# alias: node_kind param=value ...
# Examples:
#   charge: particle_emitter name="Charge" playMode=one_shot blendMode=add sprite=soft_orb ratePerSec=80 durationMs=450 life=250..450 size=6..14 velocity=0,0 velocityRandom=30,30 gravity=0,-60 drag=0.06 color=cyan colorStops=0:ink@1,0.5:cyan@0.9,1:purple@0 shapeKind=circle_ring radius=90
#   wait: vfx_delay durationMs=150
#   wave: shockwave_ring name="Blast" playMode=one_shot startRadius=12 endRadius=180 thickness=8 rings=2 color=amber durationMs=520
#   flash: sprite_flash name="Core Flash" playMode=one_shot blendMode=add sprite=starburst size=140,140 color=amber durationMs=220
#   bolt: beam_bolt name="Arc" playMode=one_shot blendMode=add endOffset=240,0 width=10 segments=14 jitter=22 color=cyan durationMs=340
#   mark: decal_mark name="Scorch" playMode=one_shot sprite=halo_ring size=140,140 opacity=0.6 fadeInMs=80 holdMs=1200 fadeOutMs=600 color=bg

[wires]
# fromAlias.outPort -> toAlias.inPort
# Root outputs: start, stop, impact, travel, plus any custom events in [assets]
# Optional custom particle/decal images — either sidecar files beside the .vfxrecipe on disk
# OR inline data:image/... URIs for single-paste import:
#   spark = spark.png
#   rune = data:image/svg+xml;base64,...
# Reference on any sprite port as: sprite=asset:spark  (or sprite=asset:sheet#frame_01)

[events].
# Layer inputs: start, stop, motion, shape, behavior1..N (auto-added).
# Layer outputs: onStart, onEnd, onParticleDeath (particle_emitter).
# Flow nodes:
#   vfx_delay: in, cancel -> out
#   vfx_repeat: start, stop -> tick, done
#   vfx_sequence: in, cancel -> then (ordered; list one edge per step in run order)
#   vfx_chance: in -> pass, fail
#   vfx_cooldown: in, reset -> out
root.start -> charge.start
charge.onEnd -> wait.in
wait.out -> wave.start

Value syntax:
- Numbers: `120`, `0.65`
- Vector2: `x,y` (e.g. `gravity=0,240`, `velocity=120,-40`, `size=140,140`)
- Ranges (Min/Max): `min..max` (e.g. `life=260..520`, `size=6..16`, `speed=80..220`, `angle=0..360`)
- Color tokens: `accent`, `accent-soft`, `alert`, `ok`, `ink`, `dim`, `cyan`, `amber`, `purple`, `bg`, or `#rrggbb`
- Gradient (`colorStops`): `0:ink@1,0.4:amber@0.9,1:alert@0`
- Curve (`sizeCurve`, `alphaCurve`): `0:0,0.2:1,1:0`
- Bursts (`bursts`): `0:36,150:18` (timeMs:count)
- Quotes around strings with spaces: `name="Trailing Embers"`

Rules:
- Always include `root: vfx_root` and wire every active layer/flow node from `root` or an upstream event (`onEnd`, `out`, `tick`, `step1`, etc.).
- Set `playMode=looping` for continuous auras/trails/weather; set `playMode=one_shot` for bursts/impacts/slashes. Never wire `root.stop` or `root.impact` into every layer's `stop` port — stopping an effect or landing a projectile automatically stops active in-flight layers and lets them drain cleanly. Only wire a layer's `stop` port when you specifically want an intermediate event (like a `Delay` or `On End`) to cut off a single layer early.
- Use direct composable Vector2 / Float / Bool physics ports on `particle_emitter`: `velocity`, `velocityRandom`, `gravity`, `drag`, `wind`, `turbulence`, `spinDeg`, `alignToVelocity`, `vortex` (`pull,swirl`), `vortexRadius`, `vortexKillRadius`, `bounceY`, `bounceRestitution` — wire `vfx_vec2`, `vfx_float`, `vfx_math`, `vfx_vec2_math`, `vfx_noise`, `vfx_noise_worley`, `vfx_wave`, or `vfx_random_vec2` directly into them when composing shared forces.

How to prepare custom particle/decal images for the user (`[assets]`):
- **Option 1 — Sidecar files (best when you can save files or generate PNG/WebP art):**
  Save `my_effect.vfxrecipe` and your image files (e.g. `spark.png`, `rune.png`) in the **same folder**, declare them under `[assets]` (`spark = spark.png`), reference them as `sprite=asset:spark` (or `sprite=asset:sheet#frame_01`), and tell the user to drop `my_effect.vfxrecipe` onto Seven (or open it with **Import**). Seven automatically imports every sidecar image in that folder and binds it to the nodes.
- **Option 2 — Single-file copy/paste (best in chat when you cannot write local files):**
  Generate a crisp transparent SVG (or base64 PNG) and embed it directly in `[assets]` as `rune = data:image/svg+xml;base64,...` so the user only pastes ONE `.vfxrecipe` block into **Import**.
- **Option 3 — Built-in sprites:** if built-in GPU primitives (`soft_orb`, `hard_spark`, `flame_wisp`, `star`, `crescent`, `snowflake`, `smoke_puff`, etc.) fit the effect, omit `[assets]` entirely.
- Only use node kinds, port IDs, and sprites from the live catalog below.

What this Seven's VFX Studio has:
VFX nodes (id — name [group]; in/out ports with types; settings):
{{live:vfxNodes}}

Built-in sprites (use as `sprite=<id>`, or declare custom images in `[assets]`):
{{live:vfxSprites}}

Spawn shapes (use as `shapeKind=<id>` on `particle_emitter`, or as composable `shape:<id>` nodes):
{{live:vfxSpawnShapes}}

Motion paths (use as composable `motion:<id>` nodes wired into a layer's `motion` port):
{{live:vfxMotion}}

Screen impacts (use as `screenImpactId=<id>` on `screen_fx`):
{{live:vfxScreenImpacts}}

Built-in recipes (callable via `vfx_sub_emitter` `prefabId=<id>`):
{{live:vfxRecipes}}

What I want:
```

## Writing Custom Behaviours, Shapes & Motion Extensions

To add brand-new code behaviours, spawn shapes, or motion paths to Seven:

1. Make a folder `extensions\my-vfx\` with an `extension.json` listing your file under `"vfx"` (see [Extending Seven with Nodes & Recipes](guide:23-extending-nodes-and-recipes)).
2. Copy the prompt below into a coding agent and describe what you want at the end.
3. Save the file into that folder and restart Seven.

```prompt:Seven_VFX_Builder
You are writing a VFX Studio extension for Seven. Write ONE JavaScript ES module file that exports `activate(sdk)`. It must not import anything: everything comes from `sdk`.

Settings (`params`) are a list of fields, each one of:
{ kind: 'number', id, label, min, max, step, default }
{ kind: 'boolean', id, label, default }
{ kind: 'vec2', id, label, labels: ['X', 'Y'], min, max, default: [x, y] }
{ kind: 'choice', id, label, options: [{ value, label }], default }
Every number, boolean, and vec2 setting becomes a wireable port on its node.

A particle behaviour (runs per particle per frame; avoid allocations):
class MyBehavior extends sdk.VfxBehaviorDef {
  id = 'myext_unique'; label = 'Name'; description = 'One sentence.'
  params = [{ kind: 'vec2', id: 'force', label: 'Force', labels: ['X', 'Y'], min: -500, max: 500, default: [0, -120] }]
  apply(p, dt, params, ctx) {
    const f = Array.isArray(params.force) ? params.force : [0, -120]
    p.vx += Number(f[0] ?? 0) * dt
    p.vy += Number(f[1] ?? 0) * dt
  }
}
sdk.registerVfxBehavior(new MyBehavior())

A spawn shape (auto-registers as a composable `shape:<id>` node):
class MyShape extends sdk.VfxSpawnShapeDef {
  id = 'myext_shape'; label = 'Name'; params = [...]
  sample(ctx) { return { x: ctx.origin.x, y: ctx.origin.y } }
}
sdk.registerVfxSpawnShape(new MyShape())

A motion path (auto-registers as a composable `motion:<id>` node):
class MyMotion extends sdk.VfxMotionDriverDef {
  id = 'myext_motion'; label = 'Name'; travels = true; params = [...]
  evaluate(input) { return { x: input.origin.x, y: input.origin.y } }
}
sdk.registerVfxMotionDriver(new MyMotion())

What I want:
```
