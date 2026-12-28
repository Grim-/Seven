import { mapStateKey } from '@shared/game/interior'
import { placedKey, type EffectOutcome } from '@shared/effects'
import { Container, Inventory, Item } from '@shared/game/components'
import { sideOf, signalPlaced } from '../effects/run'
import { createComponent, GameEntity, type PerformContext, type SignalContext } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { isLock } from '@shared/game/interfaces'
import type { ContainerItemView, ContainerViewResult, PerformOutcome, PerformTarget } from '@shared/game/lootView'
import { splitNpcRef } from '@shared/worldNpcs'
import { gameCatalog } from '../../modules/game/characters'
import { lootTablesStore } from '../lootTables/store'
import { ToolError } from '../tools/types'
import { noteFailure } from '../util/report'
import { npcs } from './npcs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'
import { rollDie } from '@shared/storyRolls'

function itemView(item: Item, cat: ReturnType<typeof gameCatalog>): ContainerItemView {
  const rec = item.toJSON()
  const tpl = item.id ? cat.template(ITEM_TEMPLATES, item.id) : null
  const imgRaw = rec.params.image ?? tpl?.image
  const descRaw = rec.params.description ?? tpl?.description
  return {
    uid: item.uid,
    itemId: item.id,
    name: String(rec.params.label || tpl?.label || item.id || 'Item'),
    image: typeof imgRaw === 'string' && imgRaw.trim() ? imgRaw.trim() : null,
    description: typeof descRaw === 'string' ? descRaw.trim() : '',
    quantity: Math.max(1, item.count),
    record: rec
  }
}

/** What the loot window shows of `entity` to `actor`: its lock while shut, otherwise its contents beside the actor's bag. */
function containerView(entity: GameEntity, actor: GameEntity, sourceKind: 'object' | 'npc', cat: ReturnType<typeof gameCatalog>): ContainerViewResult | null {
  const holder = entity.comp(Inventory)
  const lock = entity.comps.find(isLock) ?? null
  if (!holder && !lock) return null
  const bag = actor.comp(Inventory)
  const locked = lock?.isLocked() ?? false
  if (!holder && !locked) return null
  if (!locked && holder && holder.openTo(actor) !== true) return null
  const items = locked ? [] : (holder?.items ?? []).map((it) => itemView(it, cat))
  const title = holder instanceof Container && holder.title ? holder.title : sourceKind === 'npc' ? `Fallen · ${entity.name}` : entity.name
  return {
    sourceKind,
    title,
    locked,
    lockInfo: locked && lock ? lock.lockInfo(actor) : null,
    gold: locked ? 0 : (holder?.gold ?? 0),
    capacity: holder instanceof Container ? holder.capacity : Math.max(12, items.length),
    items,
    actorGold: bag?.gold ?? 0,
    actorItems: (bag?.items ?? []).map((it) => itemView(it, cat))
  }
}

export function rollLoot(table: string): ReturnType<PerformContext['rollLoot']> {
  try {
    return lootTablesStore.find(table) ? lootTablesStore.roll(table) : null
  } catch (err) {
    noteFailure(err, 'worlds', `Could not roll loot table ${table}`)
    return null
  }
}

interface TargetSide {
  entity: GameEntity
  sourceKind: 'object' | 'npc'
  persist: (flags: Record<string, boolean>) => void
}

/** A placed object as its entity; its own flags (the ones its states read) save beside it. */
function placedTarget(world: string, at: { map: string; id: string }): TargetSide {
  const side = sideOf(world, { placed: at })
  return {
    entity: side.entity,
    sourceKind: 'object',
    persist: (flags) => {
      side.persist()
      if (!Object.keys(flags).length) return
      const save = saveInPlay(world, true)
      if (!save) return
      saves.change(save.id, (s) => {
        const key = placedKey({ map: mapStateKey(s, at.map), id: at.id })
        return { ...s, thingFlags: { ...s.thingFlags, [key]: { ...(s.thingFlags[key] ?? {}), ...flags } } }
      })
    }
  }
}

/** A fallen character as its entity. Its loot table rolls into its bag once, the first time anyone may loot it. */
function npcTarget(world: string, ref: string, actor: GameEntity): TargetSide {
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const npcId = splitNpcRef(ref)?.id ?? ref
  const found = npcs.find(npcId, world, 'play')
  if (!found?.game) throw new ToolError(`Character "${npcId}" has nothing to loot.`)
  const cat = gameCatalog()
  const entity = GameEntity.fromRecord(found.game, cat)
  const bag = entity.comp(Inventory)
  const lootFlag = `looted_npc:${npcId}`
  const rollsNow = Boolean(bag && found.lootTableId && !save.flags[lootFlag] && bag.openTo(actor) === true)
  if (bag && rollsNow) {
    const drop = rollLoot(String(found.lootTableId))
    if (drop?.gold) bag.changeGold(drop.gold)
    for (const rolled of drop?.items ?? []) {
      const tpl = cat.template(ITEM_TEMPLATES, rolled.itemId)
      const made = tpl ? createComponent({ ...tpl, type: 'item', id: rolled.itemId, quantity: rolled.quantity }) : null
      if (made instanceof Item) bag.add(made)
    }
  }
  return {
    entity,
    sourceKind: 'npc',
    persist: () => {
      saves.change(save.id, (s) => ({
        ...s,
        flags: rollsNow ? { ...s.flags, [lootFlag]: true } : s.flags,
        npcs: { ...s.npcs, [npcId]: { ...(s.npcs[npcId] ?? {}), game: entity.toRecord() } }
      }))
      npcs.emit('changed', world)
    }
  }
}

/**
 * Performs a verb (open, unlock, lock, take, put…) on a placed object or a fallen character, through whichever of its pieces owns it.
 * The same call serves the player, a spell, a board and an agent; both sides are saved, and the loot window gets what to show.
 */
export function performOnObject(req: { world: string; target: PerformTarget; actorSheet: string; verb: string; args?: Record<string, unknown> }): PerformOutcome {
  const { world, target, actorSheet, verb } = req
  if (!worlds.exists(world)) throw new WorldError(`There is no world "${world}".`)
  if (!saveInPlay(world, true)) throw new WorldError('No active save in play.')
  const cat = gameCatalog()
  const actorSide = sideOf(world, { sheet: actorSheet })
  const actor = actorSide.entity
  const side = 'placed' in target ? placedTarget(world, target.placed) : npcTarget(world, target.npc, actor)
  const flags: Record<string, boolean> = {}
  const ctx: PerformContext = { actor, args: req.args ?? {}, rollDie, rollLoot, setFlag: (key, value) => void (flags[key] = value) }
  const done = side.entity.perform(verb, ctx) ?? { ok: false, message: `${side.entity.name} cannot ${verb}.` }
  side.persist(flags)
  actorSide.persist()
  return { ...done, container: containerView(side.entity, actor, side.sourceKind, cat) }
}


/**
 * A placed thing does one of its own acts (unlock itself, fire a reaction): its own mind, a wire, a board or a trigger asks.
 * The piece that owns the act performs it with the thing as the actor; then the act goes out as a signal, so anything
 * reacting to it reacts. Null when the thing has no such act; refused when it has one but cannot do it now.
 */
export function actAsSelf(req: { world: string; at: { map: string; id: string }; act: string; context?: Pick<SignalContext, 'actorSheet' | 'linkPath'> }): (EffectOutcome & { ok: boolean }) | null {
  const { world, at, act } = req
  if (!saveInPlay(world, true)) throw new WorldError('No active save in play.')
  const side = placedTarget(world, at)
  const offered = side.entity.comps.flatMap((c) => c.acts()).find((a) => a.id === act)
  if (!offered) return null
  if (!offered.available) return { ok: false, results: [], view: [], lines: [`${side.entity.name} cannot ${act} now.`] }
  const flags: Record<string, boolean> = {}
  const ctx: PerformContext = { actor: side.entity, args: {}, rollDie, rollLoot, setFlag: (key, value) => void (flags[key] = value) }
  const done = side.entity.perform(act, ctx)
  side.persist(flags)
  const sent = signalPlaced(world, at, act, req.context ?? {})
  return { ok: done?.ok ?? true, results: sent.results, view: sent.view, lines: [...(done ? [done.message] : []), ...sent.lines] }
}
