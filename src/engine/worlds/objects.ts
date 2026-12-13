import { mapStateKey } from '@shared/game/interior'
import { placedKey } from '@shared/effects'
import {
  Container,
  Damage,
  Destructible,
  Flammable,
  Health,
  Inventory,
  Item,
  Lockable,
  resolveMortality,
  usableAbilities
} from '@shared/game/components'
import { createComponent, GameEntity, restoreComponent, type ComponentRecord } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { contest, rollCheck } from '@shared/game/rules'
import type { GameSave, SaveObjectState } from '@shared/game/save'
import { mapObjects, type ObjectLayerData } from '@shared/maps'
import { splitNpcRef } from '@shared/worldNpcs'
import { gameCatalog } from '../../modules/game/characters'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { lootTablesStore } from '../lootTables/store'
import { maps } from '../maps/store'
import { ToolError } from '../tools/types'
import { noteFailure } from '../util/report'
import { npcs } from './npcs'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'
import { rollDie } from '@shared/storyRolls'

export interface ContainerItemView {
  uid: string
  itemId: string
  name: string
  image: string | null
  description: string
  quantity: number
  record: ComponentRecord
}

export interface ContainerViewResult {
  sourceKind: 'object' | 'npc'
  title: string
  locked: boolean
  lockInfo: {
    dc: number
    skill: string
    keyItemId: string
    hasKey: boolean
    breakable: boolean
    lockedMessage: string
  } | null
  gold: number
  capacity: number
  items: ContainerItemView[]
  actorGold: number
  actorItems: ContainerItemView[]
}

export interface ObjectAbilityHitResult {
  affected: boolean
  ignited: boolean
  destroyed: boolean
  damageDealt: number
  hpRemaining: number | null
  message: string
}


function findMapObject(mapId: string, objectId: string): ObjectLayerData | null {
  const map = maps.get(mapId)
  if (!map) return null
  return mapObjects(map.layers).find((o) => o.id === objectId) ?? null
}

function objectComponent<T>(object: ObjectLayerData, type: string): T | null {
  const def = (object.comps ?? []).find((c) => c.type === type)
  if (!def) return null
  return (createComponent(def) as unknown as T) ?? null
}

function itemRecordToView(rec: ComponentRecord, cat: ReturnType<typeof gameCatalog>): ContainerItemView {
  const p = rec.params ?? {}
  const itemId = String(p.id || '')
  const tpl = itemId ? cat.template(ITEM_TEMPLATES, itemId) : null
  const name = String(p.label || tpl?.label || itemId || 'Item')
  const imgRaw = p.image ?? tpl?.image
  const image = typeof imgRaw === 'string' && imgRaw.trim() ? imgRaw.trim() : null
  const descRaw = p.description ?? tpl?.description
  const description = typeof descRaw === 'string' ? descRaw.trim() : ''
  const qty = typeof p.quantity === 'number' && Number.isFinite(p.quantity) ? Math.max(1, Math.round(p.quantity)) : 1
  return { uid: rec.uid, itemId, name, image, description, quantity: qty, record: rec }
}

function makeItemRecord(itemId: string, quantity: number, cat: ReturnType<typeof gameCatalog>): ComponentRecord | null {
  const tpl = cat.template(ITEM_TEMPLATES, itemId)
  if (!tpl) return null
  const item = createComponent({ ...tpl, type: 'item', id: itemId, quantity: Math.max(1, quantity) })
  return item ? item.toJSON() : null
}

function readActorInventory(actorSheet: string, world: string, cat: ReturnType<typeof gameCatalog>): {
  resolvedSheetId: string
  gold: number
  items: ContainerItemView[]
} {
  const resolved = findSheet(actorSheet, world) ?? actorSheet
  const s = getSheet(resolved)
  if (!s.game) return { resolvedSheetId: s.id, gold: 0, items: [] }
  const ent = GameEntity.fromRecord(s.game, cat)
  const bag = ent.comp(Inventory)
  const items = (bag?.items ?? []).map((it) => itemRecordToView(it.toJSON(), cat))
  return { resolvedSheetId: s.id, gold: bag?.gold ?? 0, items }
}

function actorHasItem(actorSheet: string, world: string, keyItemId: string, cat: ReturnType<typeof gameCatalog>): boolean {
  if (!keyItemId) return false
  const { items } = readActorInventory(actorSheet, world, cat)
  return items.some((it) => it.itemId === keyItemId)
}

function getSaveObject(save: GameSave, mapId: string, objectId: string): SaveObjectState {
  return save.objects?.[mapStateKey(save, mapId)]?.[objectId] ?? {}
}

function writeSaveObject(saveId: string, mapId: string, objectId: string, patch: Partial<SaveObjectState>, thingFlag?: { key: string; value: boolean }): GameSave {
  return saves.change(saveId, (s) => {
    mapId = mapStateKey(s, mapId)
    const prev = s.objects?.[mapId]?.[objectId] ?? {}
    const nextObj: SaveObjectState = { ...prev, ...patch }
    const nextThingFlags = thingFlag
      ? {
          ...s.thingFlags,
          [placedKey({ map: mapId, id: objectId })]: {
            ...(s.thingFlags[placedKey({ map: mapId, id: objectId })] ?? {}),
            [thingFlag.key]: thingFlag.value
          }
        }
      : s.thingFlags
    return {
      ...s,
      objects: {
        ...(s.objects ?? {}),
        [mapId]: {
          ...(s.objects?.[mapId] ?? {}),
          [objectId]: nextObj
        }
      },
      thingFlags: nextThingFlags
    }
  })
}

function ensureContainerSeeded(
  save: GameSave,
  mapId: string,
  object: ObjectLayerData,
  containerComp: Container,
  cat: ReturnType<typeof gameCatalog>
): SaveObjectState {
  const existing = getSaveObject(save, mapId, object.id)
  if (existing.initialized) return existing

  const items: ComponentRecord[] = []
  let gold = containerComp.gold

  for (const itemId of containerComp.staticItems) {
    const rec = makeItemRecord(itemId, 1, cat)
    if (rec) items.push(rec)
  }

  if (containerComp.lootTableId) {
    try {
      const table = lootTablesStore.find(containerComp.lootTableId)
      if (table) {
        const drop = lootTablesStore.roll(table.id)
        gold += drop.gold
        for (const rolled of drop.items) {
          const rec = makeItemRecord(rolled.itemId, rolled.quantity, cat)
          if (rec) items.push(rec)
        }
      }
    } catch (err) {
      noteFailure(err, 'worlds', `Could not roll loot table ${containerComp.lootTableId} for ${object.name}`)
    }
  }

  const seeded: SaveObjectState = {
    ...existing,
    gold,
    items,
    initialized: true
  }
  const flag = containerComp.openedFlag ? { key: containerComp.openedFlag, value: true } : undefined
  writeSaveObject(save.id, mapId, object.id, seeded, flag)
  return seeded
}

/**
 * Opens either a Map Object holding the `container` ECS component OR a fallen NPC/creature body
 * (`Mortality.lootable`), returning lock status + container items + actor satchel.
 */
export function openContainerState(req: {
  world: string
  sourceKind: 'object' | 'npc'
  mapId?: string
  objectId?: string
  npcSheet?: string
  actorSheet: string
}): ContainerViewResult {
  const { world, sourceKind, actorSheet } = req
  if (!worlds.exists(world)) throw new WorldError(`There is no world "${world}".`)
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const cat = gameCatalog()
  const actorBag = readActorInventory(actorSheet, world, cat)

  if (sourceKind === 'npc') {
    if (!req.npcSheet) throw new ToolError('Missing npcSheet.')
    const npcRef = splitNpcRef(req.npcSheet)
    const npcId = npcRef?.id ?? req.npcSheet
    const found = npcs.find(npcId, world, 'play')
    if (!found) throw new ToolError(`Character "${npcId}" not found.`)

    const isSpawnedCreature = !npcs.hasTemplate(world, npcId)
    const mortality = resolveMortality(found.game, cat, { isSpawnedCreature })
    const dead =
      found.dead === true ||
      Boolean(found.game && GameEntity.fromRecord(found.game, cat).comp(Health)?.isDead) ||
      Boolean(found.dnd && found.dnd.hp.max > 0 && found.dnd.hp.cur <= 0)

    if (!dead) throw new ToolError(`${found.title} is still alive.`)
    if (!mortality.lootable) throw new ToolError(`${found.title} cannot be looted.`)

    // Lazily roll creature lootTableId once into their Inventory if not yet rolled
    let npcRecord = found.game
    const lootFlagKey = `looted_npc:${npcId}`
    if (npcRecord && found.lootTableId && !save.flags[lootFlagKey]) {
      const ent = GameEntity.fromRecord(npcRecord, cat)
      const bag = ent.comp(Inventory)
      if (bag) {
        try {
          const table = lootTablesStore.find(found.lootTableId)
          if (table) {
            const drop = lootTablesStore.roll(table.id)
            if (drop.gold > 0) bag.changeGold(drop.gold)
            for (const rolled of drop.items) {
              const tpl = cat.template(ITEM_TEMPLATES, rolled.itemId)
              if (tpl) {
                const made = createComponent({ ...tpl, type: 'item', id: rolled.itemId, quantity: rolled.quantity })
                if (made instanceof Item) bag.add(made)
              }
            }
            npcRecord = ent.toRecord()
            saves.change(save.id, (s) => ({
              ...s,
              flags: { ...s.flags, [lootFlagKey]: true },
              npcs: { ...s.npcs, [npcId]: { ...(s.npcs[npcId] ?? {}), game: npcRecord } }
            }))
          }
        } catch (err) {
          noteFailure(err, 'worlds', `Could not roll loot table for fallen ${found.title}`)
        }
      }
    }

    const npcEnt = npcRecord ? GameEntity.fromRecord(npcRecord, cat) : null
    const npcBag = npcEnt?.comp(Inventory) ?? null
    const items = (npcBag?.items ?? []).map((it) => itemRecordToView(it.toJSON(), cat))
    return {
      sourceKind: 'npc',
      title: `Fallen · ${found.title}`,
      locked: false,
      lockInfo: null,
      gold: npcBag?.gold ?? 0,
      capacity: Math.max(12, items.length),
      items,
      actorGold: actorBag.gold,
      actorItems: actorBag.items
    }
  }

  // Map Object container
  if (!req.mapId || !req.objectId) throw new ToolError('Missing mapId or objectId.')
  const object = findMapObject(req.mapId, req.objectId)
  if (!object) throw new ToolError('Map object not found.')

  const containerComp = objectComponent<Container>(object, Container.type)
  const lockComp = objectComponent<Lockable>(object, Lockable.type)
  if (!containerComp && !lockComp) {
    throw new ToolError(`${object.name} is not a container or lockable object.`)
  }

  const savedObj = getSaveObject(save, req.mapId, req.objectId)
  const isLocked = lockComp ? (savedObj.locked !== undefined ? savedObj.locked : lockComp.locked) : false
  const title = containerComp?.title || object.name

  if (isLocked && lockComp) {
    return {
      sourceKind: 'object',
      title,
      locked: true,
      lockInfo: {
        dc: lockComp.dc,
        skill: lockComp.skill,
        keyItemId: lockComp.keyItemId,
        hasKey: actorHasItem(actorSheet, world, lockComp.keyItemId, cat),
        breakable: lockComp.breakable,
        lockedMessage: lockComp.lockedMessage
      },
      gold: 0,
      capacity: containerComp?.capacity ?? 0,
      items: [],
      actorGold: actorBag.gold,
      actorItems: actorBag.items
    }
  }

  const seeded = containerComp ? ensureContainerSeeded(save, req.mapId, object, containerComp, cat) : savedObj
  const items = (seeded.items ?? []).map((rec) => itemRecordToView(rec, cat))
  return {
    sourceKind: 'object',
    title,
    locked: false,
    lockInfo: null,
    gold: seeded.gold ?? 0,
    capacity: containerComp?.capacity ?? Math.max(12, items.length),
    items,
    actorGold: actorBag.gold,
    actorItems: actorBag.items
  }
}

/**
 * Attempts to unlock a `Lockable` Map Object via key item, skill check (`pick`), or forcing (`force`).
 */
export function unlockContainerState(req: {
  world: string
  mapId: string
  objectId: string
  actorSheet: string
  method: 'key' | 'pick' | 'force'
}): { unlocked: boolean; message: string; container: ContainerViewResult } {
  const { world, mapId, objectId, actorSheet, method } = req
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const object = findMapObject(mapId, objectId)
  if (!object) throw new ToolError('Map object not found.')
  const lockComp = objectComponent<Lockable>(object, Lockable.type)
  if (!lockComp) throw new ToolError(`${object.name} has no lock.`)

  const cat = gameCatalog()
  const resolvedSheetId = findSheet(actorSheet, world) ?? actorSheet
  const sheet = getSheet(resolvedSheetId)
  if (!sheet.game) throw new ToolError('Actor has no game sheet.')
  const ent = GameEntity.fromRecord(sheet.game, cat)

  let unlocked = false
  let message = lockComp.lockedMessage

  if (method === 'key') {
    const bag = ent.comp(Inventory)
    const keyItem = bag?.items.find((it) => it.id === lockComp.keyItemId) ?? null
    if (!keyItem) {
      throw new ToolError('You do not have the matching key.')
    }
    if (lockComp.consumeKey && bag) {
      bag.remove(keyItem)
      setGame(sheet.id, ent.toRecord())
    }
    unlocked = true
    message = `Unlocked ${object.name} with ${String(keyItem.params.label || keyItem.id)}.`
  } else if (method === 'force') {
    if (!lockComp.breakable) throw new ToolError(`${object.name} is too reinforced to force open.`)
    const checkDef = cat.check('athletics') ?? cat.check('strength') ?? cat.checks()[0]
    if (checkDef) {
      const rolled = rollCheck(ent, checkDef, rollDie)
      const outcome = contest(rolled, { dc: lockComp.dc })
      unlocked = outcome.passed
      message = outcome.passed
        ? `Forced ${object.name} open (${checkDef.label} ${rolled.total} vs DC ${lockComp.dc})!`
        : `Failed to force ${object.name} (${checkDef.label} ${rolled.total} vs DC ${lockComp.dc}).`
    } else {
      const raw = rollDie(20)
      unlocked = raw >= lockComp.dc
      message = unlocked ? `Forced ${object.name} open (${raw} vs DC ${lockComp.dc})!` : `The lock holds (${raw} vs DC ${lockComp.dc}).`
    }
  } else {
    const checkDef = cat.check(lockComp.skill) ?? cat.check('dexterity') ?? cat.checks()[0]
    if (checkDef) {
      const rolled = rollCheck(ent, checkDef, rollDie)
      const outcome = contest(rolled, { dc: lockComp.dc })
      unlocked = outcome.passed
      message = outcome.passed
        ? `Picked ${object.name} (${checkDef.label} ${rolled.total} vs DC ${lockComp.dc})!`
        : `Lockpick slipped (${checkDef.label} ${rolled.total} vs DC ${lockComp.dc}).`
    } else {
      const raw = rollDie(20)
      unlocked = raw >= lockComp.dc
      message = unlocked ? `Picked ${object.name} (${raw} vs DC ${lockComp.dc})!` : `Lockpick slipped (${raw} vs DC ${lockComp.dc}).`
    }
  }

  if (unlocked) {
    const flag = lockComp.unlockedFlag ? { key: lockComp.unlockedFlag, value: true } : undefined
    writeSaveObject(save.id, mapId, objectId, { locked: false }, flag)
  }

  const container = openContainerState({ world, sourceKind: 'object', mapId, objectId, actorSheet })
  return { unlocked, message, container }
}

/**
 * Transfers items or gold between a Map Object Container (or fallen NPC Inventory) and the player's Inventory.
 */
/** Moves an item between bags, keeping its uid, count, state and pieces. Whatever does not fit goes back where it came from. */
function moveItem(item: Item, from: Inventory, to: Inventory): void {
  to.put(item)
  if (item.count > 0 && item.parent !== to) from.put(item)
}

/** Moves a stored item into a bag the same way. Returns what is left in storage, or null when all of it went in. */
function putStored(record: ComponentRecord, to: Inventory): ComponentRecord | null {
  const item = restoreComponent(record)
  if (!(item instanceof Item)) return record
  to.put(item)
  return item.count > 0 && item.parent !== to ? item.toJSON() : null
}

export function transferContainerLoot(req: {
  world: string
  sourceKind: 'object' | 'npc'
  mapId?: string
  objectId?: string
  npcSheet?: string
  actorSheet: string
  direction: 'take' | 'put' | 'take_all' | 'take_gold'
  itemUid?: string
}): ContainerViewResult {
  const { world, sourceKind, actorSheet, direction, itemUid } = req
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const cat = gameCatalog()

  const resolvedSheetId = findSheet(actorSheet, world) ?? actorSheet
  const sheet = getSheet(resolvedSheetId)
  if (!sheet.game) throw new ToolError('Actor has no game sheet.')
  const actorEnt = GameEntity.fromRecord(sheet.game, cat)
  const actorBag = actorEnt.comp(Inventory)
  if (!actorBag) throw new ToolError('Actor has no Inventory component.')

  if (sourceKind === 'npc') {
    if (!req.npcSheet) throw new ToolError('Missing npcSheet.')
    const npcId = splitNpcRef(req.npcSheet)?.id ?? req.npcSheet
    const found = npcs.find(npcId, world, 'play')
    if (!found?.game) throw new ToolError('Fallen actor has no inventory.')
    const npcEnt = GameEntity.fromRecord(found.game, cat)
    const npcBag = npcEnt.comp(Inventory)
    if (!npcBag) throw new ToolError('Fallen actor has no inventory.')

    if (direction === 'take_gold' || direction === 'take_all') {
      if (npcBag.gold > 0) {
        actorBag.changeGold(npcBag.gold)
        npcBag.changeGold(-npcBag.gold)
      }
    }
    if (direction === 'take_all') {
      for (const it of [...npcBag.items]) moveItem(it, npcBag, actorBag)
    } else if (direction === 'take' && itemUid) {
      const target = npcBag.items.find((i) => i.uid === itemUid)
      if (target) moveItem(target, npcBag, actorBag)
    } else if (direction === 'put' && itemUid) {
      const target = actorBag.items.find((i) => i.uid === itemUid)
      if (target) moveItem(target, actorBag, npcBag)
    }

    setGame(sheet.id, actorEnt.toRecord())
    saves.change(save.id, (s) => ({
      ...s,
      npcs: { ...s.npcs, [npcId]: { ...(s.npcs[npcId] ?? {}), game: npcEnt.toRecord() } }
    }))
    npcs.emit('changed', world)
    return openContainerState({ world, sourceKind: 'npc', npcSheet: req.npcSheet, actorSheet })
  }

  // Map Object container
  if (!req.mapId || !req.objectId) throw new ToolError('Missing mapId or objectId.')
  const object = findMapObject(req.mapId, req.objectId)
  if (!object) throw new ToolError('Map object not found.')
  const containerComp = objectComponent<Container>(object, Container.type)
  if (!containerComp) throw new ToolError(`${object.name} is not a container.`)

  const curState = ensureContainerSeeded(save, req.mapId, object, containerComp, cat)
  let boxGold = curState.gold ?? 0
  let boxItems = [...(curState.items ?? [])]

  if (direction === 'take_gold' || direction === 'take_all') {
    if (boxGold > 0) {
      actorBag.changeGold(boxGold)
      boxGold = 0
    }
  }
  if (direction === 'take_all') {
    boxItems = boxItems.map((rec) => putStored(rec, actorBag)).filter((rec): rec is ComponentRecord => rec !== null)
  } else if (direction === 'take' && itemUid) {
    const idx = boxItems.findIndex((r) => r.uid === itemUid)
    if (idx >= 0) {
      const left = putStored(boxItems[idx], actorBag)
      if (left) boxItems[idx] = left
      else boxItems.splice(idx, 1)
    }
  } else if (direction === 'put' && itemUid) {
    if (boxItems.length >= containerComp.capacity) throw new ToolError(`${object.name} is full.`)
    const target = actorBag.items.find((i) => i.uid === itemUid)
    if (target) {
      const rec = target.toJSON()
      boxItems.push(rec)
      actorBag.remove(target)
    }
  }

  setGame(sheet.id, actorEnt.toRecord())
  writeSaveObject(save.id, req.mapId, req.objectId, {
    gold: boxGold,
    items: boxItems,
    looted: boxItems.length === 0 && boxGold === 0
  })
  return openContainerState({ world, sourceKind: 'object', mapId: req.mapId, objectId: req.objectId, actorSheet })
}

/**
 * Resolves a player casting an Ability directly onto a Map Object carrying
 * `Flammable` and/or `Destructible` ECS components. Inspects the ability's real
 * `Damage` ECS child pieces (zero keyword/name sniffing!).
 */
export function hitMapObjectWithAbility(req: {
  world: string
  mapId: string
  objectId: string
  actorSheet: string
  abilityUid: string
}): ObjectAbilityHitResult {
  const { world, mapId, objectId, actorSheet, abilityUid } = req
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')
  const object = findMapObject(mapId, objectId)
  if (!object) throw new ToolError('Map object not found.')

  const flammable = objectComponent<Flammable>(object, Flammable.type)
  const destructible = objectComponent<Destructible>(object, Destructible.type)
  if (!flammable && !destructible) {
    return { affected: false, ignited: false, destroyed: false, damageDealt: 0, hpRemaining: null, message: `${object.name} is unaffected.` }
  }

  const cat = gameCatalog()
  const resolvedSheetId = findSheet(actorSheet, world) ?? actorSheet
  const sheet = getSheet(resolvedSheetId)
  if (!sheet.game) throw new ToolError('Actor has no game sheet.')
  const user = GameEntity.fromRecord(sheet.game, cat)
  const ability = usableAbilities(user).find((a) => a.uid === abilityUid || a.id === abilityUid)
  if (!ability) throw new ToolError('Ability not found.')

  // Extract real damage types & dice/amounts from the Ability's child `Damage` ECS components
  const damagePieces: Damage[] = []
  const collectDamage = (comps: readonly { comps?: readonly unknown[] }[]) => {
    for (const c of comps) {
      if (c instanceof Damage) damagePieces.push(c)
      if (Array.isArray(c.comps)) collectDamage(c.comps as { comps?: readonly unknown[] }[])
    }
  }
  collectDamage(ability.comps)

  const damageTypes = damagePieces.map((d) => String(d.params.damageType || '').trim().toLowerCase()).filter(Boolean)
  const curState = getSaveObject(save, mapId, objectId)
  let ignited = Boolean(curState.burning)
  let destroyed = Boolean(curState.destroyed)
  let hpRemaining: number | null = destructible ? (curState.hp ?? destructible.maxHp) : null
  let totalDamage = 0
  const messages: string[] = []

  // 1. Flammable check (pure damageType match!)
  if (flammable && !ignited && damageTypes.some((t) => flammable.ignitesOn.includes(t))) {
    ignited = true
    if (flammable.destroysOnBurn) destroyed = true
    writeSaveObject(
      save.id,
      mapId,
      objectId,
      { burning: true, ...(destroyed ? { destroyed: true, hp: 0 } : {}) },
      flammable.burnFlag ? { key: flammable.burnFlag, value: true } : undefined
    )
    messages.push(flammable.burnMessage)
  }

  // 2. Destructible HP check
  if (destructible && !destroyed && damagePieces.length > 0) {
    for (const piece of damagePieces) {
      const dtype = String(piece.params.damageType || '').trim().toLowerCase()
      if (dtype && destructible.immuneTo.includes(dtype)) continue
      const formula = String(piece.params.amount || '1d6').trim()
      const diceMatch = /^(\d+)?d(\d+)(?:([+-])(\d+))?$/i.exec(formula.replace(/\s+/g, ''))
      let amt = 4
      if (diceMatch) {
        const cnt = diceMatch[1] ? parseInt(diceMatch[1], 10) : 1
        const sides = parseInt(diceMatch[2], 10)
        const mod = diceMatch[4] ? parseInt(diceMatch[4], 10) * (diceMatch[3] === '-' ? -1 : 1) : 0
        amt = Math.max(1, mod + Array.from({ length: cnt }, () => rollDie(sides)).reduce((a, b) => a + b, 0))
      } else {
        const parsed = Number(formula)
        if (Number.isFinite(parsed) && parsed > 0) amt = Math.round(parsed)
      }
      if (dtype && destructible.vulnerableTo.includes(dtype)) amt *= 2
      totalDamage += amt
    }

    if (totalDamage > 0) {
      hpRemaining = Math.max(0, (hpRemaining ?? destructible.maxHp) - totalDamage)
      if (hpRemaining <= 0) {
        destroyed = true
        writeSaveObject(
          save.id,
          mapId,
          objectId,
          { hp: 0, destroyed: true },
          destructible.brokenFlag ? { key: destructible.brokenFlag, value: true } : undefined
        )
        messages.push(destructible.breakMessage)
      } else {
        writeSaveObject(save.id, mapId, objectId, { hp: hpRemaining })
        messages.push(`${object.name} takes ${totalDamage} damage (${hpRemaining}/${destructible.maxHp} HP left).`)
      }
    }
  }

  return {
    affected: ignited || totalDamage > 0,
    ignited,
    destroyed,
    damageDealt: totalDamage,
    hpRemaining,
    message: messages.join(' ') || `${object.name} withstands the strike.`
  }
}
