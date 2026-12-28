import { mapThingKey, SPAWNER_THING } from '@shared/maps'
import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { ScrubNumber } from '../../../ui'
import { TokenFace } from '../../TokenLayer'
import { HeldSpawner } from '../HeldSpawner'
import type { MapToolContext } from '../MapTool'
import { ScatterBrush, type ScatterBrushOptions, type ScatterPlaced, type ScatterSpot } from './ScatterBrush'

/** Paints creature spawners: a mix of creatures filling the brush. */
export class SpawnerBrush extends ScatterBrush<ScatterBrushOptions> {
  readonly id = 'spawners'

  choices(ctx: MapToolContext): LibraryChoice[] {
    return ctx.monsters.map((m) => ({
      value: m.id,
      label: m.name,
      group: m.facts?.type ? String(m.facts.type) : 'Creature',
      hint: m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : undefined,
      picture: <TokenFace name={m.name} px={40} ring="border-alert" />
    }))
  }

  placed(ctx: MapToolContext): ScatterPlaced[] {
    return (ctx.map.spawners ?? []).map((s) => ({ key: mapThingKey(SPAWNER_THING, s.id), at: s.at, value: s.monsterId }))
  }

  place(ctx: MapToolContext, _opts: ScatterBrushOptions, spots: ScatterSpot[], more: boolean): string[] {
    const names = new Map(ctx.monsters.map((m) => [m.id, m.name]))
    const list = spots.flatMap((s) => {
      const name = names.get(s.value)
      return name ? [{ monster: { id: s.value, name }, at: s.at }] : []
    })
    return list.length ? ctx.placeSpawners(list, more) : []
  }

  held(ctx: MapToolContext, _opts: ScatterBrushOptions, value: string) {
    const m = ctx.monsters.find((x) => x.id === value)
    return m ? <HeldSpawner monster={{ id: m.id, name: m.name }} /> : null
  }

  settings({ opts, setOpts }: ToolProps<MapToolContext, ScatterBrushOptions>) {
    return (
      <ScrubNumber className="w-24" label="Spacing" unit="t" value={opts.spacing} min={0.5} max={16} step={0.5} defaultValue={3} title="The least distance between two spawners of one stroke" onChange={(spacing) => setOpts({ spacing })} />
    )
  }
}

export const SPAWNER_BRUSH = new SpawnerBrush()
