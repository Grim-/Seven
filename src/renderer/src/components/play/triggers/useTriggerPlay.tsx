import { useMemo } from 'react'
import { Pencil, Trash2, Zap } from 'lucide-react'
import { GameEntity, type Catalog } from '@shared/game/core'
import { objectAttachedTriggers } from '@shared/game/components/world/TriggerZone'
import type { CollisionTypeDef } from '@shared/game/core/catalog'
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
  TRIGGER_THING,
  type MapSpace,
  type ObjectLayerData,
  type WorldMapUse
} from '@shared/maps'
import { changeMapSpace, changeThingsHolding } from '@shared/mapLayers/completeMap'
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
import { changeWorldMapOutline } from '../../maps/worldMapOutline'

interface Options {
  world: string
  /** The space in play (the party's map layer): its triggers are the ones that fire, and what is added goes into it. */
  map: MapSpace
  use: WorldMapUse
  save: GameSave | null
  catalog: Catalog | null
  tokens: MapToken[]
}

const centre = (b: { x: number; y: number; w: number; h: number }): Point => ({
  x: Math.round(b.x + b.w / 2),
  y: Math.round(b.y + b.h / 2)
})

export function useTriggerPlay(options: Options) {
  const latest = useLatest(options)

  // Play holds its maps a chunk at a time: where people stand is saved with how the map is used, and what is placed in
  // its map layers with its outline, never a chunk.
  const saveUse = (use: WorldMapUse) => engine('worlds.saveUseOnly', { id: latest.current.world, use })
  const changeOutline = (edit: (use: WorldMapUse) => WorldMapUse) => changeWorldMapOutline(latest.current.world, latest.current.use.map, edit)
  const saveTrigger = (next: TriggerDef) =>
    changeOutline((use) => ({ ...use, instance: changeThingsHolding(use.instance, 'triggers', next.id, (list) => list.map((t) => (t.id === next.id ? next : t))) }))

  const stand = (token: string, at: Point) => {
    const { use, map } = latest.current
    return saveUse({ ...use, stand: { ...use.stand, [token]: { layer: map.space, at } } })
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
        if (blocked.condition) return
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
          target.inlineBoard ??
          (await engine('storyboards.get', { world, id: target.boardId })) ??
          (await engine('storyboards.get', { world: '', id: target.boardId }))
        if (boardDoc && (isLogicBoard(boardDoc) || isTypedLogicGraph(boardDoc))) {
          const shapeCenter = 'x' in trigger.shape && 'w' in trigger.shape ? centre(trigger.shape) : { x: 0, y: 0 }
          await engine('logicBoards.runLive', {
            worldId: world,
            boardId: boardDoc.id,
            ...(target.inlineBoard ? { board: target.inlineBoard } : {}),
            ...(target.propertyOverrides ? { propertyOverrides: target.propertyOverrides } : {}),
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
            ...(target.inlineBoard ? { graph: target.inlineBoard } : { storyboardId: target.boardId }),
            ...(target.propertyOverrides ? { propertyOverrides: target.propertyOverrides } : {})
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

  /** Someone stepped off a collision patch onto another: the left type's On leave runs, then the entered type's On enter. */
  const crossGround = (sheet: string, left: string, entered: string) => {
    const { world, catalog } = latest.current
    const run = async (typeId: string, storyboard: (type: CollisionTypeDef) => string) => {
      const type = typeId ? (catalog?.collisionType(typeId) ?? null) : null
      const id = type ? storyboard(type) : ''
      if (type && id) await runPlayStoryboard({ world, title: type.label, binding: { storyboardId: id }, actorSheet: sheet || null })
    }
    void run(left, (t) => t.onLeave)
      .then(() => run(entered, (t) => t.onEnter))
      .catch(failed('Could not run what the ground does'))
  }

  const edit = (trigger: TriggerDef) =>
    showPlay(
      `Trigger · ${trigger.name}`,
      <TriggerEditor start={trigger} world={latest.current.world} onSave={saveTrigger} />,
      { wide: true }
    )

  const add = (point: Point) => {
    const { map } = latest.current
    const w = map.tile.w * 2
    const h = map.tile.h * 2
    const made = newTrigger(
      { kind: 'box', x: Math.round(point.x - w / 2), y: Math.round(point.y - h / 2), w, h },
      { name: 'Trigger Zone', fires: 'enter' }
    )
    void changeOutline((use) => ({ ...use, instance: changeMapSpace(use.instance, map.space, (s) => ({ ...s, triggers: [...(s.triggers ?? []), made] })) }))
      .then(() => edit(made))
      .catch(failed('Could not add the trigger'))
  }

  const remove = (trigger: TriggerDef) =>
    changeOutline((use) => {
      const next = forgetMapThing(use, mapThingKey(TRIGGER_THING, trigger.id))
      return { ...next, instance: changeThingsHolding(next.instance, 'triggers', trigger.id, (list) => list.filter((t) => t.id !== trigger.id)) }
    })

  const menuItems = (point: Point): MenuItem[] => {
    const here = (latest.current.map.triggers ?? []).filter((t) => formHas(t.shape, point))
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

  const triggers = useMemo(() => {
    const standalone = options.map.triggers ?? []
    const attached = objectAttachedTriggers(
      options.map.layers
        .filter((l): l is ObjectLayerData => l.kind === 'object' && l.visible)
        .map((o) => {
          const scale = o.scale || 1
          return {
            id: o.id,
            name: o.name,
            x: o.offset.x,
            y: o.offset.y,
            w: o.size.w * scale,
            h: o.size.h * scale,
            comps: o.comps
          }
        }),
      options.world
    )
    return attached.length ? [...standalone, ...attached] : standalone
  }, [options.map.triggers, options.map.layers, options.world])

  return { fire, crossGround, activate, menuItems, stand, triggers }
}
