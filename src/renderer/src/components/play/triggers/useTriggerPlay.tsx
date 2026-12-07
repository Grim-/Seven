import { Pencil, Trash2, Zap } from 'lucide-react'
import { Inventory } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import type { GameSave } from '@shared/game/save'
import {
  newTrigger,
  TRIGGER_STARTERS,
  type TriggerDef,
  type TriggerStarter
} from '@shared/game/triggers'
import {
  mapThingKey,
  mapThingOf,
  PROP_THING,
  TRIGGER_THING,
  type MapData,
  type Standing,
  type WorldMapUse
} from '@shared/maps'
import { formHas, shapeBounds, type Point } from '@shared/shapes'
import { useLatest } from '../../../game/react/useLatest'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { setWhere } from '../../maps/placeActions'
import type { MapToken } from '../../maps/TokenLayer'
import { confirmDelete, type MenuItem } from '../../ui'
import { showPlay } from '../playStore'
import { runPlayStoryboard } from '../storyboard/runPlayStoryboard'
import { TriggerEditor } from './TriggerEditor'

interface Options {
  world: string
  map: MapData
  use: WorldMapUse
  uses: WorldMapUse[]
  save: GameSave | null
  catalog: Catalog | null
  tokens: MapToken[]
  onGo: (map: string) => void
}

const centre = (b: { x: number; y: number; w: number; h: number }): Point => ({
  x: Math.round(b.x + b.w / 2),
  y: Math.round(b.y + b.h / 2)
})

export function useTriggerPlay(options: Options) {
  const latest = useLatest(options)

  const saveUse = (use: WorldMapUse) => engine('worlds.saveMapUse', { id: latest.current.world, use })
  const saveTrigger = (next: TriggerDef) => {
    const use = latest.current.use
    return saveUse({ ...use, triggers: (use.triggers ?? []).map((t) => (t.id === next.id ? next : t)) })
  }

  const goTo = async (sheet: string, mapId: string, placeKey: string) => {
    const { use, uses, onGo } = latest.current
    const target = uses.find((u) => u.map === mapId)
    if (!target) return toast.error("Can't go there", 'That map is not used in this world.')
    const explicit = placeKey ? target.spawns?.[placeKey] : undefined
    const form = placeKey ? target.shapes[placeKey] : undefined
    const at: Point = explicit
      ? explicit
      : form
        ? centre(shapeBounds(form))
        : await engine('maps.get', { id: mapId }).then((m) => ({
            x: Math.round((m?.size.w ?? 0) / 2),
            y: Math.round((m?.size.h ?? 0) / 2)
          }))
    const standing: Standing = { at }
    if (target.map === use.map) await saveUse({ ...use, stand: { ...use.stand, [sheet]: standing } })
    else {
      const { [sheet]: _left, ...rest } = use.stand
      await saveUse({ ...use, stand: rest })
      await saveUse({ ...target, stand: { ...target.stand, [sheet]: standing } })
    }
    if (placeKey) await setWhere(sheet, placeKey)
    if (target.map !== use.map) onGo(mapId)
  }

  const stand = (token: string, at: Point) => {
    const use = latest.current.use
    return saveUse({ ...use, stand: { ...use.stand, [token]: { at } } })
  }

  const fire = (trigger: TriggerDef, sheet: string) => {
    const { world, map, use, save, catalog, tokens } = latest.current
    const visitor = tokens.find((t) => t.visitor.sheet === sheet)?.visitor
    if (trigger.needsItem) {
      const carried =
        visitor?.game && catalog
          ? (GameEntity.fromRecord(visitor.game, catalog)
              .comp(Inventory)
              ?.items.some((i) => i.id === trigger.needsItem) ?? false)
          : false
      if (!carried) {
        return toast.info(
          trigger.name,
          `You need ${String(catalog?.template(ITEM_TEMPLATES, trigger.needsItem)?.label ?? trigger.needsItem)}.`
        )
      }
    }
    if (trigger.needsFlag && !save?.flags[trigger.needsFlag]) return toast.info(trigger.name, 'Not yet.')
    if (trigger.hiddenIfFlag && Boolean(save?.flags[trigger.hiddenIfFlag])) return
    if (save && (trigger.once || trigger.setsFlag)) {
      void engine('saves.markUsed', { id: save.id, trigger: trigger.id, flag: trigger.setsFlag }).catch(
        failed('Could not save trigger state')
      )
    }

    const trigKey = mapThingKey(TRIGGER_THING, trigger.id)
    const linkedProp = (use.links ?? [])
      .map((l) => (l.from === trigKey ? l.to : l.to === trigKey ? l.from : null))
      .filter((k): k is string => k !== null)
      .map(mapThingOf)
      .find((t) => t.type === PROP_THING)

    void runPlayStoryboard({
      world,
      title: trigger.name,
      binding: {
        storyboardId: trigger.storyboardId,
        subInputs: trigger.subInputs,
        graph: trigger.graph
      },
      actorSheet: sheet || null,
      caster: linkedProp ? { placed: { map: map.id, id: linkedProp.id } } : null,
      onSaveInline: (next) => {
        void saveTrigger({ ...trigger, graph: next }).catch(failed('Could not save trigger Storyboard'))
      }
    })
  }

  const edit = (trigger: TriggerDef) =>
    showPlay(
      `Trigger · ${trigger.name}`,
      <TriggerEditor start={trigger} world={latest.current.world} onSave={saveTrigger} />,
      { wide: true }
    )

  const add = (starter: TriggerStarter, point: Point) => {
    const { use, map, world } = latest.current
    const w = map.tile.w * 2
    const h = map.tile.h * 2
    const made = newTrigger(
      { kind: 'box', x: Math.round(point.x - w / 2), y: Math.round(point.y - h / 2), w, h },
      {
        name: starter.label,
        fires: starter.fires,
        graph: starter.build(world, starter.label)
      }
    )
    void saveUse({ ...use, triggers: [...(use.triggers ?? []), made] })
      .then(() => edit(made))
      .catch(failed('Could not add the trigger'))
  }

  const remove = (trigger: TriggerDef) => {
    const use = latest.current.use
    return saveUse({ ...use, triggers: (use.triggers ?? []).filter((t) => t.id !== trigger.id) })
  }

  const menuItems = (point: Point): MenuItem[] => {
    const here = (latest.current.use.triggers ?? []).filter((t) => formHas(t.shape, point))
    return [
      ...here.flatMap((t) => [
        { label: `Edit ${t.name}`, icon: <Pencil />, onSelect: () => edit(t) },
        {
          label: `Delete ${t.name}`,
          icon: <Trash2 />,
          danger: true,
          onSelect: () => confirmDelete(`Delete ${t.name}?`, 'It comes off this map.', () => remove(t))
        }
      ]),
      {
        label: 'Add a trigger here',
        icon: <Zap />,
        children: TRIGGER_STARTERS.map((s) => ({ label: s.label, onSelect: () => add(s, point) }))
      }
    ]
  }

  return { fire, menuItems, goTo, stand, triggers: options.use.triggers ?? [] }
}
