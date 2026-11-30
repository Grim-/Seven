import { Inventory, Item } from '@shared/game/components'
import { GameEntity } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { buyPrice, sellPrice } from '@shared/game/rules'
import { gameCatalog } from '../../modules/game/characters'
import { findSheet, getSheet, setGame } from '../library/sheets'
import { lootTablesStore } from '../lootTables/store'
import { ToolError } from '../tools/types'
import { noteFailure } from '../util/report'
import { saveInPlay } from './playLayer'
import { saves } from './saves'

export interface ShopStockItem {
  itemId: string
  qty: number
}

export interface ShopBuybackEntry {
  uid: string
  itemId: string
  label: string
  price: number
  qty: number
}

export interface ShopStateRecord {
  shopKey: string
  tableId: string
  stock: ShopStockItem[]
  buyback: ShopBuybackEntry[]
  restockedAt: number
  restockIntervalSeconds: number
  discountBonus: number
  haggledAt: number | null
}

const DEFAULT_RESTOCK_SECONDS = 86400 * 2 // 2 in-world days

function cleanShopRecord(raw: unknown, shopKey: string, tableId: string): ShopStateRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const v = raw as Record<string, unknown>
  const stock: ShopStockItem[] = Array.isArray(v.stock)
    ? v.stock
        .map((x) => {
          if (!x || typeof x !== 'object') return null
          const xv = x as Record<string, unknown>
          const itemId = typeof xv.itemId === 'string' ? xv.itemId : ''
          const qty = typeof xv.qty === 'number' && Number.isFinite(xv.qty) ? Math.max(0, Math.floor(xv.qty)) : 0
          return itemId && qty > 0 ? { itemId, qty } : null
        })
        .filter((x): x is ShopStockItem => x !== null)
    : []
  const buyback: ShopBuybackEntry[] = Array.isArray(v.buyback)
    ? v.buyback
        .map((x) => {
          if (!x || typeof x !== 'object') return null
          const xv = x as Record<string, unknown>
          const uid = typeof xv.uid === 'string' ? xv.uid : ''
          const itemId = typeof xv.itemId === 'string' ? xv.itemId : ''
          if (!uid || !itemId) return null
          return {
            uid,
            itemId,
            label: typeof xv.label === 'string' ? xv.label : itemId,
            price: typeof xv.price === 'number' && Number.isFinite(xv.price) ? Math.max(0, Math.floor(xv.price)) : 0,
            qty: typeof xv.qty === 'number' && Number.isFinite(xv.qty) ? Math.max(1, Math.floor(xv.qty)) : 1
          }
        })
        .filter((x): x is ShopBuybackEntry => x !== null)
    : []
  return {
    shopKey: typeof v.shopKey === 'string' && v.shopKey ? v.shopKey : shopKey,
    tableId: typeof v.tableId === 'string' ? v.tableId : tableId,
    stock,
    buyback,
    restockedAt: typeof v.restockedAt === 'number' && Number.isFinite(v.restockedAt) ? v.restockedAt : 0,
    restockIntervalSeconds:
      typeof v.restockIntervalSeconds === 'number' && v.restockIntervalSeconds > 0
        ? v.restockIntervalSeconds
        : DEFAULT_RESTOCK_SECONDS,
    discountBonus: typeof v.discountBonus === 'number' && Number.isFinite(v.discountBonus) ? v.discountBonus : 0,
    haggledAt: typeof v.haggledAt === 'number' && Number.isFinite(v.haggledAt) ? v.haggledAt : null
  }
}

function rollStockFor(tableId: string, staticStock?: string[]): ShopStockItem[] {
  const counts = new Map<string, number>()
  if (staticStock?.length) {
    for (const id of staticStock) {
      if (!id) continue
      counts.set(id, (counts.get(id) ?? 0) + 1)
    }
  }
  if (tableId) {
    try {
      const rolled = lootTablesStore.roll(tableId)
      for (const entry of rolled.items) {
        if (!entry.itemId) continue
        counts.set(entry.itemId, (counts.get(entry.itemId) ?? 0) + Math.max(1, entry.quantity))
      }
    } catch (err) {
      noteFailure(err, 'game', `Could not roll shop stock from loot table ${tableId}`)
    }
  }
  return [...counts.entries()].map(([itemId, qty]) => ({ itemId, qty }))
}

function writeShopRecord(worldId: string, shopKey: string, rec: ShopStateRecord): ShopStateRecord {
  const save = saveInPlay(worldId, true)
  if (!save) throw new ToolError('This world has no save in play.')
  saves.write({
    ...save,
    records: {
      ...save.records,
      shops: {
        ...(save.records.shops ?? {}),
        [shopKey]: rec as unknown as Record<string, unknown>
      }
    }
  })
  return rec
}

export function openShopState(opts: {
  world: string
  shopKey: string
  tableId?: string
  staticStock?: string[]
  restockIntervalSeconds?: number
}): ShopStateRecord {
  const save = saveInPlay(opts.world, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const existing = cleanShopRecord(save.records.shops?.[opts.shopKey], opts.shopKey, opts.tableId ?? '')
  const interval = opts.restockIntervalSeconds ?? existing?.restockIntervalSeconds ?? DEFAULT_RESTOCK_SECONDS
  const now = save.clock.time

  if (existing && now < existing.restockedAt + interval) {
    return existing
  }

  const fresh: ShopStateRecord = {
    shopKey: opts.shopKey,
    tableId: opts.tableId ?? existing?.tableId ?? '',
    stock: rollStockFor(opts.tableId ?? existing?.tableId ?? '', opts.staticStock),
    buyback: [],
    restockedAt: now,
    restockIntervalSeconds: interval,
    discountBonus: 0,
    haggledAt: null
  }
  return writeShopRecord(opts.world, opts.shopKey, fresh)
}

export function restockShop(opts: { world: string; shopKey: string; tableId?: string; staticStock?: string[] }): ShopStateRecord {
  const save = saveInPlay(opts.world, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const existing = cleanShopRecord(save.records.shops?.[opts.shopKey], opts.shopKey, opts.tableId ?? '')
  const tableId = opts.tableId || existing?.tableId || ''
  const fresh: ShopStateRecord = {
    shopKey: opts.shopKey,
    tableId,
    stock: rollStockFor(tableId, opts.staticStock),
    buyback: [],
    restockedAt: save.clock.time,
    restockIntervalSeconds: existing?.restockIntervalSeconds ?? DEFAULT_RESTOCK_SECONDS,
    discountBonus: existing?.discountBonus ?? 0,
    haggledAt: null
  }
  return writeShopRecord(opts.world, opts.shopKey, fresh)
}

export function setShopDiscount(opts: {
  world: string
  shopKey: string
  discountBonus: number
  markHaggled?: boolean
}): ShopStateRecord {
  const save = saveInPlay(opts.world, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const existing =
    cleanShopRecord(save.records.shops?.[opts.shopKey], opts.shopKey, '') ??
    openShopState({ world: opts.world, shopKey: opts.shopKey })
  const clamped = Math.max(-0.5, Math.min(0.5, opts.discountBonus))
  const next: ShopStateRecord = {
    ...existing,
    discountBonus: clamped,
    ...(opts.markHaggled ? { haggledAt: save.clock.time } : {})
  }
  return writeShopRecord(opts.world, opts.shopKey, next)
}

export function buyFromShop(opts: {
  world: string
  shopKey: string
  sheet: string
  itemId: string
  qty?: number
  buyRate: number
}): { shop: ShopStateRecord; bought: number; totalCost: number } {
  const save = saveInPlay(opts.world, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const shop = cleanShopRecord(save.records.shops?.[opts.shopKey], opts.shopKey, '')
  if (!shop) throw new ToolError('Shop is not open.')

  const entry = shop.stock.find((s) => s.itemId === opts.itemId)
  if (!entry || entry.qty <= 0) throw new ToolError('Out of stock.')

  const count = Math.max(1, Math.min(entry.qty, Math.floor(opts.qty ?? 1)))
  const cat = gameCatalog()
  const def = cat.template(ITEM_TEMPLATES, opts.itemId)
  if (!def) throw new ToolError(`Unknown item "${opts.itemId}".`)

  const unitPrice = buyPrice(def, opts.buyRate)
  const totalCost = unitPrice * count

  const resolved = findSheet(opts.sheet, opts.world) ?? opts.sheet
  const sheet = getSheet(resolved)
  if (!sheet.game) throw new ToolError('Character has no Game inventory.')

  const entity = GameEntity.fromRecord(sheet.game, cat)
  const bag = entity.comp(Inventory)
  if (!bag) throw new ToolError('Character has no inventory.')
  if (bag.gold < totalCost) throw new ToolError(`Not enough gold (needs ${totalCost} GP).`)

  const given = bag.give(def, count)
  if (given <= 0) throw new ToolError('Inventory is full.')
  const paid = unitPrice * given
  bag.changeGold(-paid)
  setGame(sheet.id, entity.toRecord())

  const nextStock = shop.stock
    .map((s) => (s.itemId === opts.itemId ? { ...s, qty: s.qty - given } : s))
    .filter((s) => s.qty > 0)

  const updated = writeShopRecord(opts.world, opts.shopKey, { ...shop, stock: nextStock })
  return { shop: updated, bought: given, totalCost: paid }
}

export function sellToShop(opts: {
  world: string
  shopKey: string
  sheet: string
  itemUid: string
  qty?: number
  sellRate: number
}): { shop: ShopStateRecord; sold: number; earned: number } {
  if (!(opts.sellRate > 0)) throw new ToolError('This merchant is not buying items.')
  const save = saveInPlay(opts.world, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const shop =
    cleanShopRecord(save.records.shops?.[opts.shopKey], opts.shopKey, '') ??
    openShopState({ world: opts.world, shopKey: opts.shopKey })

  const cat = gameCatalog()
  const resolved = findSheet(opts.sheet, opts.world) ?? opts.sheet
  const sheet = getSheet(resolved)
  if (!sheet.game) throw new ToolError('Character has no Game inventory.')

  const entity = GameEntity.fromRecord(sheet.game, cat)
  const bag = entity.comp(Inventory)
  if (!bag) throw new ToolError('Character has no inventory.')
  const found = bag.items.find((i): i is Item => i instanceof Item && i.uid === opts.itemUid)
  if (!found) throw new ToolError('Item not found in backpack.')

  const want = Math.max(1, Math.min(found.count, Math.floor(opts.qty ?? 1)))
  const unitPrice = sellPrice(found, opts.sellRate)
  const taken = bag.take(found, want)
  if (taken <= 0) throw new ToolError('Could not remove item.')
  const earned = unitPrice * taken
  bag.changeGold(earned)
  setGame(sheet.id, entity.toRecord())

  const buybackEntry: ShopBuybackEntry = {
    uid: crypto.randomUUID(),
    itemId: found.id,
    label: String(found.params.label || found.id),
    price: earned,
    qty: taken
  }
  const updated = writeShopRecord(opts.world, opts.shopKey, {
    ...shop,
    buyback: [buybackEntry, ...shop.buyback].slice(0, 30)
  })
  return { shop: updated, sold: taken, earned }
}

export function buybackFromShop(opts: {
  world: string
  shopKey: string
  sheet: string
  buybackUid: string
}): { shop: ShopStateRecord } {
  const save = saveInPlay(opts.world, true)
  if (!save) throw new ToolError('This world has no save in play.')
  const shop = cleanShopRecord(save.records.shops?.[opts.shopKey], opts.shopKey, '')
  if (!shop) throw new ToolError('Shop is not open.')
  const entry = shop.buyback.find((b) => b.uid === opts.buybackUid)
  if (!entry) throw new ToolError('Buyback entry is no longer available.')

  const cat = gameCatalog()
  const def = cat.template(ITEM_TEMPLATES, entry.itemId)
  if (!def) throw new ToolError(`Unknown item "${entry.itemId}".`)

  const resolved = findSheet(opts.sheet, opts.world) ?? opts.sheet
  const sheet = getSheet(resolved)
  if (!sheet.game) throw new ToolError('Character has no Game inventory.')

  const entity = GameEntity.fromRecord(sheet.game, cat)
  const bag = entity.comp(Inventory)
  if (!bag) throw new ToolError('Character has no inventory.')
  if (bag.gold < entry.price) throw new ToolError(`Not enough gold (needs ${entry.price} GP).`)

  const given = bag.give(def, entry.qty)
  if (given <= 0) throw new ToolError('Inventory is full.')
  bag.changeGold(-entry.price)
  setGame(sheet.id, entity.toRecord())

  const updated = writeShopRecord(opts.world, opts.shopKey, {
    ...shop,
    buyback: shop.buyback.filter((b) => b.uid !== opts.buybackUid)
  })
  return { shop: updated }
}
