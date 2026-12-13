import { Pencil, Trash2, Zap } from 'lucide-react'
import { MapTrigger } from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import { makeConditionContext } from '@shared/game/rules/conditions'
import { hasStoryboardBinding } from '@shared/game/storyboards'
import { playViewEvents } from '../viewActs'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import type { GameSave } from '@shared/game/save'
import {
  newTrigger,
  TRIGGER_STARTERS,
  type TriggerDef,
  type TriggerStarter
} from '@shared/game/triggers'
import { placeSpot, forgetMapThing, mapThingKey, TRIGGER_THING, type MapData, type Standing, type WorldMapUse } from '@shared/maps'
import { formHas, type Point } from '@shared/shapes'
import { useLatest } from '../../../game/react/useLatest'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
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
    const entrance = placeSpot(target, placeKey)
    if (placeKey && !entrance) return toast.error("Can't go there", 'The selected Place has no entrance on this map.')
    if (entrance) {
      await engine('worlds.moveCharacter', { sheet, world: latest.current.world, map: mapId, place: placeKey })
      if (target.map !== use.map) onGo(mapId)
      return
    }
    const at = centre({ x: 0, y: 0, ...target.instance.size })
    const standing: Standing = { at }
    if (target.map === use.map) await saveUse({ ...use, stand: { ...use.stand, [sheet]: standing } })
    else {
      const { [sheet]: _left, ...rest } = use.stand
      await saveUse({ ...use, stand: rest })
      await saveUse({ ...target, stand: { ...target.stand, [sheet]: standing } })
    }
    if (target.map !== use.map) onGo(mapId)
  }

  const stand = (token: string, at: Point) => {
    const use = latest.current.use
    return saveUse({ ...use, stand: { ...use.stand, [token]: { at } } })
  }

  const activate = async (trigger: TriggerDef, sheet: string, linkPath: string[] = []) => {
    const { world, map, save, catalog, tokens } = latest.current
    if (trigger.once && save?.used.includes(trigger.id)) return
    const visitor = tokens.find(t => t.visitor.sheet === sheet)?.visitor
    const piece = MapTrigger.definition(trigger)
    if (piece.when.length) {
      if (!catalog) return toast.info(trigger.name, 'Waiting for game data.')
      const actor = visitor?.game ? GameEntity.fromRecord(visitor.game, catalog) : new GameEntity(sheet, { kind: 'character_template', id: '' }, sheet, catalog)
      const context = makeConditionContext(actor, { flags: save?.flags })
      const blocked = new MapTrigger(piece).blockedBy(context)
      if (blocked) {
        if (blocked.of) return
        const item = blocked.id ? catalog.template(ITEM_TEMPLATES, String(blocked.id)) : null
        return toast.info(trigger.name, blocked.id ? 'You need ' + String(item?.label ?? blocked.id) + '.' : 'Not yet.')
      }
    }
    if (save && (trigger.once || trigger.setsFlag)) {
      await engine('saves.markUsed', { id: save.id, trigger: trigger.id, flag: trigger.setsFlag })
    }

    const caster = { placed: { map: map.id, id: trigger.id } }
    const outcome = await engine('effects.run', { world, user: caster, target: caster, defs: [piece, ...trigger.comps], linkPath, actorSheet: sheet })
    await playViewEvents(outcome.view, trigger.name, world)
    if (!hasStoryboardBinding(trigger)) return
    await runPlayStoryboard({
      world,
      title: trigger.name,
      binding: trigger,
      linkPath,
      actorSheet: sheet || null,
      caster,
      onSaveInline: (next) => {
        void saveTrigger({ ...trigger, graph: next }).catch(failed('Could not save trigger Storyboard'))
      }
    })
  }

  const fire = (trigger: TriggerDef, sheet: string) => {
    void activate(trigger, sheet).catch(failed('Could not fire trigger'))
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
    const next = forgetMapThing(use, mapThingKey(TRIGGER_THING, trigger.id))
    return saveUse({ ...next, triggers: (next.triggers ?? []).filter((t) => t.id !== trigger.id) })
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

  return { fire, activate, menuItems, goTo, stand, triggers: options.use.triggers ?? [] }
}
