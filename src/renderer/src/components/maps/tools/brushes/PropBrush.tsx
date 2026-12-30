import { PREDEFINED_OBJECTS, type PredefinedObject } from '@shared/game/predefinedObjects'
import type { StoredMapObject } from '@shared/game/mapObjects'
import { footprintTiles } from '@shared/game/mapObjectFootprint'
import type { Point } from '@shared/shapes'
import { mapObjects, mapThingKey, objectCenter, PROP_THING } from '@shared/maps'
import { PictureIcons, PictureSwitch, type LibraryChoice } from '../../../canvasEditor/PictureGrid'
import { RangeSlider, ScrubNumber } from '../../../ui'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { keybindLabel } from '../../../../store/keybinds'
import { PropThumb } from '../../PropThumb'
import { HeldProp } from '../HeldProp'
import { placedProp, type MapToolContext, type PropPlacement } from '../MapTool'
import { propPivotOf, snapAnchorPoint } from '../propPlacement'
import { FlipPicture, LineScatterPicture, RandomTurnPicture } from '../toolPictures'
import { ADJUST_DRAG_PX, type BrushAdjust, type BrushGesture, type BrushSettingGroup } from './MapBrush'
import { PropBrushSample } from './PropBrushSample'
import { BRUSH_RESIZE_KEY, BRUSH_SCALE_KEY } from './brushKeys'
import { SCATTER_MAX_SIZE, SCATTER_MODE_CHOICES, ScatterBrush, type ScatterBrushOptions, type ScatterPlaced, type ScatterSpot } from './ScatterBrush'

const SCALE_MIN = 0.25
const SCALE_MAX = 3

export interface PropBrushOptions extends ScatterBrushOptions {
  /** Each prop's scale is picked in this range. */
  scale: [number, number]
  rotation: number
  randomRotation: boolean
  /** In `line` mode, rotates each prop along the dragged line angle (+ `rotation` offset). */
  alignToLine?: boolean
  /** Mirrored left to right. */
  flip: boolean
}

type Prop = PredefinedObject | StoredMapObject

const propsByLibrary = new WeakMap<readonly StoredMapObject[], Map<string, Prop>>()

/** The props a brush can paint with, by palette value (made once per library: every prop of a preview looks itself up). */
function propsOf({ libraryObjects }: MapToolContext): Map<string, Prop> {
  const known = propsByLibrary.get(libraryObjects)
  if (known) return known
  const made = new Map<string, Prop>([...libraryObjects.map((p) => [`library:${p.id}`, p] as const), ...PREDEFINED_OBJECTS.map((p) => [`built-in:${p.id}`, p] as const)])
  propsByLibrary.set(libraryObjects, made)
  return made
}

const fitScale = (v: number) => Math.max(SCALE_MIN, Math.min(SCALE_MAX, Number(v.toFixed(2))))
const shiftScale = (range: [number, number], by: number): [number, number] => [fitScale(range[0] + by), fitScale(range[1] + by)]
const midScale = (opts: PropBrushOptions) => Number(((opts.scale[0] + opts.scale[1]) / 2).toFixed(2))

/** Paints props in Scatter, Line/Row, or Box mode: each anchored by its pivot/center, scaled in a range, turned and flipped. */
export class PropBrush extends ScatterBrush<PropBrushOptions> {
  readonly id = 'props'

  choices(ctx: MapToolContext): LibraryChoice[] {
    return [
      ...ctx.libraryObjects.map((p) => ({ value: `library:${p.id}`, label: p.name, group: 'Library', tags: p.tags, hint: p.description, picture: <PropThumb image={p.image} name={p.name} sizeClass="h-10 w-10" /> })),
      ...PREDEFINED_OBJECTS.map((p) => ({ value: `built-in:${p.id}`, label: p.name, group: p.category, hint: p.description, picture: <PropThumb image={p.image} name={p.name} sizeClass="h-10 w-10" /> }))
    ]
  }

  has(ctx: MapToolContext, value: string): boolean {
    return propsOf(ctx).has(value)
  }

  placed(ctx: MapToolContext): ScatterPlaced[] {
    return mapObjects(ctx.map.layers).map((o) => ({ key: mapThingKey(PROP_THING, o.id), at: objectCenter(o, ctx.map.layers), value: o.template ?? null }))
  }

  override rollSpot(
    opts: PropBrushOptions,
    value: string,
    at: Point,
    rand: (salt: number) => number = () => Math.random(),
    lineAngleDeg?: number
  ): ScatterSpot {
    const [lo, hi] = opts.scale
    const scale = Number((lo + rand(11) * (hi - lo)).toFixed(2))
    const baseRotation =
      lineAngleDeg !== undefined && opts.alignToLine
        ? (lineAngleDeg + opts.rotation) % 360
        : opts.randomRotation
          ? Math.floor(rand(29) * 24) * 15
          : opts.rotation
    return { value, at, scale, rotation: baseRotation }
  }

  snapPoint(ctx: MapToolContext, opts: PropBrushOptions, value: string | null, raw: Point, altHeld: boolean): Point {
    const prop = value ? propsOf(ctx).get(value) : undefined
    if (!prop) return snapAnchorPoint(raw, ctx.map.tile, ctx.gridSnap, altHeld)
    const pivot = propPivotOf(prop.image, ctx.atlasOf)
    return snapAnchorPoint(raw, ctx.map.tile, ctx.gridSnap, altHeld, { size: prop.size, scale: midScale(opts), pivot })
  }

  place(ctx: MapToolContext, opts: PropBrushOptions, spots: ScatterSpot[], more: boolean): string[] {
    const props = propsOf(ctx)
    const [lo, hi] = opts.scale
    const placements = spots.flatMap((s): PropPlacement[] => {
      const prop = props.get(s.value)
      if (!prop) return []
      const scale = s.scale ?? Number((lo + Math.random() * (hi - lo)).toFixed(2))
      const rotation = s.rotation ?? (opts.randomRotation ? Math.floor(Math.random() * 24) * 15 : opts.rotation)
      const pivot = propPivotOf(prop.image, ctx.atlasOf)
      return [{ prop, template: s.value, at: s.at, scale, rotation, flip: opts.flip, pivot }]
    })
    return placements.length ? ctx.placeProps(placements, more) : []
  }

  blocks(ctx: MapToolContext, opts: PropBrushOptions, value: string, at: Point): { col: number; row: number }[] {
    const prop = propsOf(ctx).get(value)
    if (!prop?.collision) return []
    const out: { col: number; row: number }[] = []
    const pivot = propPivotOf(prop.image, ctx.atlasOf)
    const obj = placedProp({ prop, template: value, at, scale: midScale(opts), rotation: opts.rotation, flip: opts.flip, pivot })
    footprintTiles(ctx.map, obj, (col, row) => out.push({ col, row }))
    return out
  }

  held(ctx: MapToolContext, opts: PropBrushOptions, value: string) {
    const prop = propsOf(ctx).get(value)
    if (!prop) return null
    const pivot = propPivotOf(prop.image, ctx.atlasOf)
    return <HeldProp prop={prop} scale={midScale(opts)} rotation={opts.rotation} flip={opts.flip} pivot={pivot} />
  }

  preview(ctx: MapToolContext, opts: PropBrushOptions, spot: ScatterSpot) {
    const prop = propsOf(ctx).get(spot.value)
    if (!prop) return null
    const pivot = propPivotOf(prop.image, ctx.atlasOf)
    return <HeldProp prop={prop} scale={spot.scale ?? midScale(opts)} rotation={spot.rotation ?? opts.rotation} flip={opts.flip} pivot={pivot} />
  }

  adjusts(): readonly BrushAdjust<PropBrushOptions>[] {
    return [
      ...super.adjusts(),
      {
        keybind: BRUSH_SCALE_KEY,
        label: 'Scale',
        step: (opts, up) => ({ scale: shiftScale(opts.scale, up ? 0.05 : -0.05) }),
        drag: (start, dx) => ({ scale: shiftScale(start.scale, (dx / ADJUST_DRAG_PX) * 0.05) }),
        readout: (opts) => (opts.scale[0] === opts.scale[1] ? `${opts.scale[0]}×` : `${opts.scale[0]}–${opts.scale[1]}×`)
      }
    ]
  }

  override sample(props: ToolProps<MapToolContext, PropBrushOptions>) {
    return <PropBrushSample brush={this} {...props} />
  }

  /** The tallest prop it holds at its largest scale, in map pixels. */
  tallest(ctx: MapToolContext, opts: PropBrushOptions): number {
    const props = propsOf(ctx)
    return Math.max(0, ...opts.mix.map((m) => props.get(m.value)?.size.h ?? 0)) * opts.scale[1]
  }

  override gestures(): readonly BrushGesture[] {
    return [
      { keys: 'Click', label: 'Place one' },
      { keys: 'Drag', label: 'Place many' },
      { keys: 'Shift+Drag', label: 'Erase' },
      { keys: 'Ctrl+Shift+Drag', label: 'Erase held' },
      { keys: 'Alt+Click', label: 'Flip snap' },
      { keys: 'Right-click', label: 'Let go' }
    ]
  }

  override settingGroups({ opts, setOpts }: ToolProps<MapToolContext, PropBrushOptions>): readonly BrushSettingGroup[] {
    const placeMode = opts.placeMode ?? 'scatter'
    const placing = (
      <>
        <PictureIcons title="Place mode" choices={SCATTER_MODE_CHOICES} value={placeMode} onPick={(nextMode) => setOpts({ placeMode: nextMode })} />
        {placeMode === 'scatter' && (
          <ScrubNumber
            className="w-20"
            label="Size"
            unit="t"
            value={opts.size}
            min={1}
            max={SCATTER_MAX_SIZE}
            step={1}
            defaultValue={3}
            title={`Hold ${keybindLabel(BRUSH_RESIZE_KEY)} and wheel on the canvas to resize`}
            onChange={(size) => setOpts({ size })}
          />
        )}
        <ScrubNumber
          className="w-24"
          label="Spacing"
          unit="t"
          value={opts.spacing}
          min={0.25}
          max={8}
          step={0.25}
          defaultValue={1}
          title={placeMode === 'scatter' ? 'The least distance between two props of one stroke' : 'Step distance between props along the line or box'}
          onChange={(spacing) => setOpts({ spacing })}
        />
      </>
    )
    const scale = (
      <RangeSlider className="col-span-2 w-48" label="Scale" hint={`Each prop is scaled somewhere in this range · hold ${keybindLabel(BRUSH_SCALE_KEY)} and wheel on the map`} unit="×" min={SCALE_MIN} max={SCALE_MAX} step={0.05} value={opts.scale} defaultValue={[1, 1]} onChange={(next) => setOpts({ scale: next })} />
    )
    const turning = (
      <>
        <ScrubNumber className="w-20" label="Turn" unit="°" value={opts.rotation} min={0} max={345} step={15} defaultValue={0} onChange={(rotation) => setOpts({ rotation, randomRotation: false })} />
        {placeMode === 'line' ? (
          <PictureSwitch
            picture={<LineScatterPicture />}
            label="Follow line"
            hint="Rotates each prop along the dragged line direction (+ Turn offset)"
            on={Boolean(opts.alignToLine)}
            onChange={(alignToLine) => setOpts({ alignToLine })}
          />
        ) : (
          <PictureSwitch
            picture={<RandomTurnPicture on={opts.randomRotation} />}
            label="Random turn"
            hint="Each prop gets its own turn (Q / E turn by hand)"
            on={opts.randomRotation}
            onChange={(randomRotation) => setOpts({ randomRotation })}
          />
        )}
        <PictureSwitch picture={<FlipPicture on={opts.flip} />} label="Flip" hint="Mirrors the props (F)" on={opts.flip} onChange={(flip) => setOpts({ flip })} />
      </>
    )
    return [
      { id: 'placing', body: placing },
      { id: 'scale', body: scale },
      { id: 'turning', body: turning }
    ]
  }
}

export const PROP_BRUSH = new PropBrush()
