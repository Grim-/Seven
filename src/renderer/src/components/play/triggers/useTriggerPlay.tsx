import { Pencil, Trash2, Zap } from 'lucide-react'
import { GameEntity, type Catalog } from '@shared/game/core'
import { makeConditionContext } from '@shared/game/rules/conditions'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import type { GameSave } from '@shared/game/save'
import {
  firstBlockingCondition,
  newTrigger,
  triggerConditionsOf,
  triggerSignalDef,
  type TriggerDef
} from '@shared/game/triggers'
import {
  forgetMapThing,
  mapThingKey,
  mapThingOf,
  placeSpot,
  TRIGGER_THING,
  type MapData,
  type Standing,
  type WorldMapUse
} from '@shared/maps'
import { formHas, type Point } from '@shared/shapes'
import { isTypedLogicGraph } from '@shared/game/logicBoards/graphDoc'
import { isLogicBoard } from '@shared/game/storyboards'
import { writeMapRef } from '@shared/mapGen/mapRef'
import { useLatest } from '../../../game/react/useLatest'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import type { MapToken } from '../../maps/TokenLayer'
import { confirmDelete, type MenuItem } from '../../ui'
import { showPlay } from '../playStore'
import { runPlayStoryboard } from '../storyboard/runPlayStoryboard'
import { liveActions } from '../verbs/live'
import { playViewEvents } from '../viewActs'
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

    const visitor = tokens.find((t) => t.visitor.sheet === sheet)?.visitor
    const conditions = triggerConditionsOf(trigger)
    if (conditions.length) {
      if (!catalog) return toast.info(trigger.name, 'Waiting for game data.')
      const actor = visitor?.game
        ? GameEntity.fromRecord(visitor.game, catalog)
        : new GameEntity(sheet, { kind: 'character_template', id: '' }, sheet, catalog)
      const context = makeConditionContext(actor, { flags: save?.flags })
      const blocked = firstBlockingCondition(conditions, context)
      if (blocked) {
        if (blocked.of) return
        const item = blocked.id ? catalog.template(ITEM_TEMPLATES, String(blocked.id)) : null
        return toast.info(trigger.name, blocked.id ? 'You need ' + String(item?.label ?? blocked.id) + '.' : 'Not yet.')
      }
    }

    if (save && trigger.once) {
      await engine('saves.markUsed', { id: save.id, trigger: trigger.id, flag: '' })
    }

    // Fire any outgoing map wires attached to this TriggerZone
    const caster = { placed: { map: map.id, id: trigger.id } }
    const outcome = await engine('effects.run', {
      world,
      user: caster,
      target: caster,
      defs: [triggerSignalDef(trigger)],
      linkPath,
      actorSheet: sheet
    })
    await playViewEvents(outcome.view, trigger.name, world)

    // Execute ordered TriggerZone targets (linked map objects + Storyboards / Logic Boards)
    const nextPath = [...linkPath, mapThingKey(TRIGGER_THING, trigger.id)]
    for (const target of trigger.targets) {
      if (target.kind === 'object') {
        const ref = mapThingOf(target.targetKey)
        const actions = liveActions(world, ref.id, sheet || null, nextPath)
        const chosen = target.verb ? actions.find((a) => a.id === target.verb) : actions[0]
        if (chosen) {
          await chosen.run(nextPath)
        }
      } else if (target.kind === 'board') {
        const boardDoc =
          (await engine('storyboards.get', { world, id: target.boardId }).catch(() => null)) ??
          (await engine('storyboards.get', { world: '', id: target.boardId }).catch(() => null))
        if (boardDoc && (isLogicBoard(boardDoc) || isTypedLogicGraph(boardDoc))) {
          const shapeCenter = 'x' in trigger.shape && 'w' in trigger.shape ? centre(trigger.shape) : { x: 0, y: 0 }
          await engine('logicBoards.runLive', {
            worldId: world,
            boardId: target.boardId,
            triggererId: sheet,
            sourceId: trigger.id,
            position: [shapeCenter.x, shapeCenter.y],
            activeMapRef: writeMapRef({ kind: 'world', world, map: map.id })
          }).catch(failed(`Could not run Logic Board "${boardDoc.title}"`))
          continue
        }
        await runPlayStoryboard({
          world,
          title: trigger.name,
          binding: {
            storyboardId: target.boardId,
            ...(target.subInputs ? { subInputs: target.subInputs } : {})
          },
          linkPath: nextPath,
          actorSheet: sheet || null,
          caster
        })
      } else if (target.kind === 'signal') {
        const sigKey = `signal:${target.signal}`
        if (nextPath.includes(sigKey) || nextPath.length >= 12) continue
        const worldBoards = await engine('storyboards.list', { world })
        const listeners = worldBoards.filter((b) => b.trigger.signals?.includes(target.signal))
        for (const listener of listeners) {
          if (isLogicBoard(listener) || isTypedLogicGraph(listener)) {
            const shapeCenter = 'x' in trigger.shape && 'w' in trigger.shape ? centre(trigger.shape) : { x: 0, y: 0 }
            await engine('logicBoards.runLive', {
              worldId: world,
              boardId: listener.id,
              triggererId: sheet,
              sourceId: trigger.id,
              position: [shapeCenter.x, shapeCenter.y],
              activeMapRef: writeMapRef({ kind: 'world', world, map: map.id }),
              signal: target.signal
            }).catch(failed(`Could not run signal listener "${listener.title}"`))
            continue
          }
          await runPlayStoryboard({
            world,
            title: listener.title || target.signal,
            binding: { storyboardId: listener.id },
            linkPath: [...nextPath, sigKey],
            actorSheet: sheet || null,
            caster
          })
        }
      }
    }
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

  const add = (point: Point) => {
    const { use, map } = latest.current
    const w = map.tile.w * 2
    const h = map.tile.h * 2
    const made = newTrigger(
      { kind: 'box', x: Math.round(point.x - w / 2), y: Math.round(point.y - h / 2), w, h },
      { name: 'Trigger Zone', fires: 'enter' }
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
        label: 'Add trigger zone here',
        icon: <Zap />,
        onSelect: () => add(point)
      }
    ]
  }

  return { fire, activate, menuItems, goTo, stand, triggers: options.use.triggers ?? [] }
}
