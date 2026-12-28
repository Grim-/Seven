import { PREDEFINED_OBJECTS, type PredefinedObject } from '@shared/game/predefinedObjects'
import { objectLayerFrom, type StoredMapObject } from '@shared/game/mapObjects'
import { footprintTiles } from '@shared/game/mapObjectFootprint'
import type { Point } from '@shared/shapes'
import { mapObjects, mapThingKey, objectCenter, PROP_THING } from '@shared/maps'
import { PictureSwitch, type LibraryChoice } from '../../../canvasEditor/PictureGrid'
import { RangeSlider, ScrubNumber } from '../../../ui'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { keybindLabel } from '../../../../store/keybinds'
import { PropThumb } from '../../PropThumb'
import { HeldProp } from '../HeldProp'
import type { MapToolContext, PropPlacement } from '../MapTool'
import { FlipPicture, RandomTurnPicture } from '../toolPictures'
import { ADJUST_DRAG_PX, type BrushAdjust } from './MapBrush'
import { BRUSH_SCALE_KEY } from './brushKeys'
import { ScatterBrush, type ScatterBrushOptions, type ScatterPlaced, type ScatterSpot } from './ScatterBrush'

const SCALE_MIN = 0.25
const SCALE_MAX = 3

export interface PropBrushOptions extends ScatterBrushOptions {
  /** Each prop's scale is picked in this range. */
  scale: [number, number]
  rotation: number
  randomRotation: boolean
  /** Mirrored left to right. */
  flip: boolean
}

type Prop = PredefinedObject | StoredMapObject

/** The props a brush can paint with, by palette value. */
function propsOf(ctx: MapToolContext): Map<string, Prop> {
  return new Map<string, Prop>([...ctx.libraryObjects.map((p) => [`library:${p.id}`, p] as const), ...PREDEFINED_OBJECTS.map((p) => [`built-in:${p.id}`, p] as const)])
}

const fitScale = (v: number) => Math.max(SCALE_MIN, Math.min(SCALE_MAX, Number(v.toFixed(2))))
const shiftScale = (range: [number, number], by: number): [number, number] => [fitScale(range[0] + by), fitScale(range[1] + by)]

/** Paints props: a mix of them filling the brush, each scaled in a range, turned and flipped. */
export class PropBrush extends ScatterBrush<PropBrushOptions> {
  readonly id = 'props'

  choices(ctx: MapToolContext): LibraryChoice[] {
    return [
      ...ctx.libraryObjects.map((p) => ({ value: `library:${p.id}`, label: p.name, group: 'Library', tags: p.tags, hint: p.description, picture: <PropThumb image={p.image} name={p.name} sizeClass="h-10 w-10" /> })),
      ...PREDEFINED_OBJECTS.map((p) => ({ value: `built-in:${p.id}`, label: p.name, group: p.category, hint: p.description, picture: <PropThumb image={p.image} name={p.name} sizeClass="h-10 w-10" /> }))
    ]
  }

  placed(ctx: MapToolContext): ScatterPlaced[] {
    return mapObjects(ctx.map.layers).map((o) => ({ key: mapThingKey(PROP_THING, o.id), at: objectCenter(o, ctx.map.layers), value: o.template ?? null }))
  }

  place(ctx: MapToolContext, opts: PropBrushOptions, spots: ScatterSpot[], more: boolean): string[] {
    const props = propsOf(ctx)
    const [lo, hi] = opts.scale
    const placements = spots.flatMap((s): PropPlacement[] => {
      const prop = props.get(s.value)
      if (!prop) return []
      const scale = Number((lo + Math.random() * (hi - lo)).toFixed(2))
      const rotation = opts.randomRotation ? Math.floor(Math.random() * 24) * 15 : opts.rotation
      return [{ prop, template: s.value, at: s.at, scale, rotation, flip: opts.flip }]
    })
    return placements.length ? ctx.placeProps(placements, more) : []
  }

  blocks(ctx: MapToolContext, opts: PropBrushOptions, value: string, at: Point): { col: number; row: number }[] {
    const prop = propsOf(ctx).get(value)
    if (!prop?.collision) return []
    const out: { col: number; row: number }[] = []
    const obj = { ...objectLayerFrom(prop, at), scale: (opts.scale[0] + opts.scale[1]) / 2, rotation: opts.rotation, ...(opts.flip ? { flip: true } : {}) }
    footprintTiles(ctx.map, obj, (col, row) => out.push({ col, row }))
    return out
  }

  held(ctx: MapToolContext, opts: PropBrushOptions, value: string) {
    const prop = propsOf(ctx).get(value)
    return prop ? <HeldProp prop={prop} scale={(opts.scale[0] + opts.scale[1]) / 2} rotation={opts.rotation} flip={opts.flip} /> : null
  }

  adjusts(): readonly BrushAdjust<PropBrushOptions>[] {
    return [
      ...super.adjusts(),
      {
        keybind: BRUSH_SCALE_KEY,
        step: (opts, up) => ({ scale: shiftScale(opts.scale, up ? 0.05 : -0.05) }),
        drag: (start, dx) => ({ scale: shiftScale(start.scale, (dx / ADJUST_DRAG_PX) * 0.05) }),
        readout: (opts) => (opts.scale[0] === opts.scale[1] ? `${opts.scale[0]}×` : `${opts.scale[0]}–${opts.scale[1]}×`)
      }
    ]
  }

  settings({ opts, setOpts }: ToolProps<MapToolContext, PropBrushOptions>) {
    return (
      <>
        <RangeSlider className="col-span-2 w-48" label="Scale" hint={`Each prop is scaled somewhere in this range · hold ${keybindLabel(BRUSH_SCALE_KEY)} and wheel on the map`} unit="×" min={SCALE_MIN} max={SCALE_MAX} step={0.05} value={opts.scale} defaultValue={[1, 1]} onChange={(scale) => setOpts({ scale })} />
        <ScrubNumber className="w-24" label="Spacing" unit="t" value={opts.spacing} min={0.25} max={8} step={0.25} defaultValue={1} title="The least distance between two props of one stroke" onChange={(spacing) => setOpts({ spacing })} />
        <ScrubNumber className="w-20" label="Turn" unit="°" value={opts.rotation} min={0} max={345} step={15} defaultValue={0} onChange={(rotation) => setOpts({ rotation, randomRotation: false })} />
        <PictureSwitch picture={<RandomTurnPicture on={opts.randomRotation} />} label="Random turn" hint="Each prop gets its own turn (Q / E turn by hand)" on={opts.randomRotation} onChange={(randomRotation) => setOpts({ randomRotation })} />
        <PictureSwitch picture={<FlipPicture on={opts.flip} />} label="Flip" hint="Mirrors the props (F)" on={opts.flip} onChange={(flip) => setOpts({ flip })} />
      </>
    )
  }
}

export const PROP_BRUSH = new PropBrush()
