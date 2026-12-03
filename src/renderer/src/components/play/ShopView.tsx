import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Coins,
  Eye,
  Handshake,
  MessageSquare,
  RotateCcw,
  Scale,
  Search,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Store,
  Weight
} from 'lucide-react'
import { Equipment, Inventory, Item, Stats } from '@shared/game/components'
import { GameEntity, createComponent, type Catalog, type ComponentDef } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import type { FactionStance, StoredFaction } from '@shared/game/factions'
import { isNpcAlive } from '@shared/game/npcRoles'
import { buyPrice, checkBonus, sellPrice } from '@shared/game/rules'
import type { GameSave } from '@shared/game/save'
import { showName } from '@shared/ids'
import { rollDie } from '@shared/storyRolls'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import type { MapToken } from '../maps/TokenLayer'
import { GameArtTile } from '../../game/ui'
import { SheetPortrait } from '../data/SheetPortrait'
import { Markdown } from '../chat/Markdown'
import { BrowsePick, type BrowseOption } from '../ui'
import { hideTip, showTip } from '../ui/TooltipHost'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useEscapeLayer } from '../../lib/escape'
import { useLive } from '../../lib/useLive'
import { cn } from '../../lib/cn'
import { toast } from '../../store/toasts'
import { useDialogue } from './dialogue/dialogueStore'
import { itemMeta } from './screens/gameMeta'
import { itemTip } from './screens/itemTip'
import type { ShopModePayload } from './state/playModeStore'

interface ShopStockRow {
  itemId: string
  qty: number
}

interface ShopBuybackRow {
  uid: string
  itemId: string
  label: string
  price: number
  qty: number
}

interface ShopRecordView {
  shopKey: string
  tableId: string
  stock: ShopStockRow[]
  buyback: ShopBuybackRow[]
  restockedAt: number
  restockIntervalSeconds: number
  discountBonus: number
  haggledAt: number | null
}

function asItem(def: ComponentDef): Item | null {
  const made = createComponent({ ...def, type: 'item' })
  return made instanceof Item ? made : null
}

function stanceModifier(stance: FactionStance | null): { buyMult: number; sellMult: number; label: string; refused: boolean } {
  if (stance === 'allied') return { buyMult: 0.85, sellMult: 1.15, label: 'Allied · -15% buy / +15% sell', refused: false }
  if (stance === 'friendly') return { buyMult: 0.95, sellMult: 1.05, label: 'Friendly · -5% buy / +5% sell', refused: false }
  if (stance === 'unfriendly') return { buyMult: 1.15, sellMult: 0.85, label: 'Unfriendly · +15% buy / -15% sell', refused: false }
  if (stance === 'hostile') return { buyMult: 1, sellMult: 0, label: 'Hostile — Refuses Trade', refused: true }
  return { buyMult: 1, sellMult: 1, label: 'Neutral · Standard Rates', refused: false }
}

function resolveMerchantStance(
  factions: StoredFaction[],
  merchantFaction: string | null | undefined,
  partyFaction: string | null | undefined
): FactionStance | null {
  if (!merchantFaction) return null
  const m = factions.find((f) => f.id === merchantFaction || f.name.toLowerCase() === merchantFaction.toLowerCase())
  if (!m) return null
  if (partyFaction) {
    const p = factions.find((f) => f.id === partyFaction || f.name.toLowerCase() === partyFaction.toLowerCase())
    if (p) {
      if (p.id === m.id) return 'allied'
      if (p.id in m.relations) return m.relations[p.id]
      if (m.id in p.relations) return p.relations[m.id]
    }
  }
  return m.defaultStance
}

interface GearCompare {
  slotLabel: string
  equippedName: string | null
  weightDelta: number | null
}

function compareToEquipped(item: Item, equipment: Equipment | null, catalog: Catalog | null): GearCompare | null {
  if (!equipment) return null
  const slots = equipment.fitting(item)
  if (!slots.length) return null
  const slotId = slots[0]
  const slotLabel = equipment.label(slotId)
  const worn = equipment.inSlot(slotId)
  if (!worn) {
    return { slotLabel, equippedName: null, weightDelta: null }
  }
  const newW = Number(item.params.weight || 0)
  const oldW = Number(worn.params.weight || 0)
  return {
    slotLabel,
    equippedName: itemMeta(worn, catalog).label,
    weightDelta: Math.round((newW - oldW) * 10) / 10
  }
}

const SORT_OPTIONS: BrowseOption[] = [
  { value: 'none', label: 'Counter order', group: 'Sort wares' },
  { value: 'asc', label: 'Price: Low → High', group: 'Sort wares' },
  { value: 'desc', label: 'Price: High → Low', group: 'Sort wares' }
]

export function ShopView({
  world,
  save,
  shop,
  partyIds,
  tokens,
  catalog,
  onInspect,
  onClose
}: {
  world: string
  save: GameSave | null
  shop: ShopModePayload
  partyIds: string[]
  tokens: MapToken[]
  catalog: Catalog | null
  onInspect: (sheet: string) => void
  onClose: () => void
}) {
  useEscapeLayer(true, onClose)

  const partyTokens = useMemo(() => {
    const set = new Set(partyIds)
    return tokens.filter((t) => t.visitor.source !== 'creature' && set.has(t.visitor.sheet) && Boolean(t.visitor.game))
  }, [tokens, partyIds])

  const [buyerSheet, setBuyerSheet] = useState<string>(() => partyTokens[0]?.visitor.sheet ?? partyIds[0] ?? '')
  const [shopState, setShopState] = useState<ShopRecordView | null>(null)
  const [merchantNpc, setMerchantNpc] = useState<WorldNpc | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [category, setCategory] = useState<'all' | 'gear' | 'consumable' | 'misc'>('all')
  const [search, setSearch] = useState('')
  const [sortPrice, setSortPrice] = useState<'none' | 'asc' | 'desc'>('none')
  const [rightTab, setRightTab] = useState<'sell' | 'buyback'>('sell')
  const [hoveredWare, setHoveredWare] = useState<{ label: string; price: number; affordable: boolean } | null>(null)
  const [banterOverride, setBanterOverride] = useState<string | null>(null)

  const factions =
    useLive(() => engine('factions.list', { world, layer: 'play' }), ['factions.changed', 'saves.changed'], [world]) ?? []

  useEffect(() => {
    let alive = true
    setLoading(true)
    void engine('shops.open', {
      world,
      shopKey: shop.shopKey,
      tableId: shop.tableId,
      staticStock: shop.staticStock
    })
      .then((res) => {
        if (alive) setShopState(res)
      })
      .catch(failed('Could not open shop'))
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [world, shop.shopKey, shop.tableId, shop.staticStock])

  useEffect(() => {
    if (!shop.merchantSheet) {
      setMerchantNpc(null)
      return
    }
    const npcRef = splitNpcRef(shop.merchantSheet)
    if (!npcRef) {
      setMerchantNpc(null)
      return
    }
    let alive = true
    void engine('npcs.get', { id: npcRef.id, world: npcRef.world || world, layer: 'play' })
      .then((npc) => {
        if (alive) setMerchantNpc(npc)
      })
      .catch(() => {
        if (alive) setMerchantNpc(null)
      })
    return () => {
      alive = false
    }
  }, [world, shop.merchantSheet])

  const buyerToken = partyTokens.find((t) => t.visitor.sheet === buyerSheet) ?? partyTokens[0] ?? null
  const buyerEntity = useMemo(() => {
    if (!buyerToken?.visitor.game || !catalog) return null
    return GameEntity.fromRecord(buyerToken.visitor.game, catalog)
  }, [buyerToken?.visitor.game, catalog])

  const merchantToken = shop.merchantSheet
    ? (tokens.find((t) => t.visitor.sheet === shop.merchantSheet || t.visitor.token === shop.merchantSheet) ?? null)
    : null
  const merchantName = merchantToken ? showName(merchantToken.visitor.name) : (merchantNpc?.title ?? shop.title)
  const merchantAlive = isNpcAlive(merchantNpc, merchantToken?.visitor.game, catalog)

  const stance = resolveMerchantStance(factions, merchantToken?.visitor.faction ?? merchantNpc?.faction, buyerToken?.visitor.faction)
  const stanceInfo = stanceModifier(stance)

  const flagMarkup = save?.flags?.harbor_blockade ? 0.2 : 0
  const discountBonus = shopState?.discountBonus ?? 0
  const effectiveBuyRate = Math.max(0.25, shop.buyRate * stanceInfo.buyMult * (1 + flagMarkup - discountBonus))
  const effectiveSellRate = stanceInfo.refused
    ? 0
    : Math.max(0, shop.sellRate * stanceInfo.sellMult * (1 + discountBonus * 0.5))

  const bag = buyerEntity?.comp(Inventory) ?? null
  const equipment = buyerEntity?.comp(Equipment) ?? null
  const stats = buyerEntity?.comp(Stats) ?? null
  const carriedWeight = bag ? bag.items.reduce((s, i) => s + Number(i.params.weight || 0) * i.count, 0) : 0
  const maxCarry = Math.max(1, stats?.value('carry') || stats?.value('carry weight') || 90)
  const weightPct = Math.min(100, Math.round((carriedWeight / maxCarry) * 100))

  const persuasionBonus = useMemo(() => {
    if (!buyerEntity || !catalog) return 0
    const persuasionCheck =
      catalog.checks().find((c) => c.id.toLowerCase() === 'persuasion' || c.label.toLowerCase() === 'persuasion') ?? null
    return persuasionCheck ? checkBonus(buyerEntity, persuasionCheck) : Math.floor(((stats?.value('cha') ?? 10) - 10) / 2)
  }, [buyerEntity, catalog, stats])

  const stockItems = useMemo(() => {
    if (!catalog || !shopState) return []
    const q = search.trim().toLowerCase()
    const rows = shopState.stock.flatMap((row) => {
      const def = catalog.template(ITEM_TEMPLATES, row.itemId)
      const item = def ? asItem(def) : null
      if (!def || !item) return []
      const meta = itemMeta(item, catalog)
      if (q && !meta.label.toLowerCase().includes(q) && !meta.description.toLowerCase().includes(q)) return []
      const isGear = (equipment?.fitting(item).length ?? 0) > 0
      const isCons = item.usable()
      if (category === 'gear' && !isGear) return []
      if (category === 'consumable' && !isCons) return []
      if (category === 'misc' && (isGear || isCons)) return []
      return [
        {
          row,
          def,
          item,
          price: buyPrice(def, effectiveBuyRate),
          compare: compareToEquipped(item, equipment, catalog),
          isGear,
          isCons
        }
      ]
    })
    if (sortPrice === 'asc') return [...rows].sort((a, b) => a.price - b.price)
    if (sortPrice === 'desc') return [...rows].sort((a, b) => b.price - a.price)
    return rows
  }, [catalog, shopState, search, category, equipment, effectiveBuyRate, sortPrice])

  const haggleUsed = Boolean(shopState?.haggledAt && shopState.haggledAt >= shopState.restockedAt)
  const haggleDc = merchantNpc?.roles?.merchant?.haggleDc ?? 13

  const liveBanter = useMemo(() => {
    if (!merchantAlive) return `${merchantName} has fallen. The counter stands silent.`
    if (stanceInfo.refused) return 'I do not trade with your kind. Take your coin elsewhere.'
    if (banterOverride) return banterOverride
    if (hoveredWare) {
      if (!hoveredWare.affordable) {
        return `Eyeing the ${hoveredWare.label}? Steep for your purse at ${hoveredWare.price} GP — bring more coin or sell something first.`
      }
      return `Fine pick — that ${hoveredWare.label} is ${hoveredWare.price} GP on the counter.`
    }
    if (shop.intro) return shop.intro
    if (flagMarkup > 0) return 'Supply roads are choked right now. Prices are up until the blockade breaks.'
    if (stance === 'allied') return 'Always a pleasure seeing friends of the house — take my best rates.'
    if (stance === 'friendly') return 'Good to see you back. Have a look over what came in.'
    if (stance === 'unfriendly') return 'Keep your hands where I can see them and pay upfront.'
    return 'Step up to the counter. Everything laid out here is ready to pack.'
  }, [merchantAlive, merchantName, stanceInfo.refused, banterOverride, hoveredWare, shop.intro, flagMarkup, stance])

  const handleHaggle = async () => {
    if (!buyerEntity || !catalog || haggleUsed || stanceInfo.refused || !merchantAlive || busy) return
    setBusy(true)
    try {
      const roll = rollDie(20)
      const total = roll + persuasionBonus
      const passed = total >= haggleDc
      const next = await engine('shops.setDiscount', {
        world,
        shopKey: shop.shopKey,
        discountBonus: passed ? Math.min(0.35, discountBonus + 0.1) : discountBonus,
        markHaggled: true
      })
      setShopState(next)
      if (passed) {
        setBanterOverride('Alright, alright — you drive a hard bargain. Ten percent off, just keep it quiet.')
        toast.success('Haggle Succeeded!', `Persuasion ${roll} + ${persuasionBonus} = ${total} vs DC ${haggleDc} — 10% better prices!`)
      } else {
        setBanterOverride('Nice try, traveller. My prices stay right where I chalked them.')
        toast.info('Haggle Refused', `Persuasion ${roll} + ${persuasionBonus} = ${total} vs DC ${haggleDc} — prices hold firm.`)
      }
    } catch (err) {
      failed('Could not haggle')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleBuy = async (itemId: string, label: string, qty: number) => {
    if (!buyerToken || busy || stanceInfo.refused || !merchantAlive) return
    setBusy(true)
    try {
      const res = await engine('shops.buy', {
        world,
        shopKey: shop.shopKey,
        sheet: buyerToken.visitor.sheet,
        itemId,
        qty,
        buyRate: effectiveBuyRate
      })
      setShopState(res.shop)
      setBanterOverride(`Pleasure doing business — pack that ${label} well.`)
      toast.success('Purchased', `Bought ${label} ×${res.bought} for ${res.totalCost} GP.`)
    } catch (err) {
      failed('Purchase failed')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleSell = async (itemUid: string, label: string, qty: number) => {
    if (!buyerToken || busy || stanceInfo.refused || !merchantAlive) return
    setBusy(true)
    try {
      const res = await engine('shops.sell', {
        world,
        shopKey: shop.shopKey,
        sheet: buyerToken.visitor.sheet,
        itemUid,
        qty,
        sellRate: effectiveSellRate
      })
      setShopState(res.shop)
      setBanterOverride(`I'll take that ${label} off your hands for ${res.earned} gold.`)
      toast.success('Sold', `Sold ${label} ×${res.sold} for ${res.earned} GP.`)
    } catch (err) {
      failed('Sale failed')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleBuyback = async (buybackUid: string, label: string) => {
    if (!buyerToken || busy || !merchantAlive) return
    setBusy(true)
    try {
      const res = await engine('shops.buyback', {
        world,
        shopKey: shop.shopKey,
        sheet: buyerToken.visitor.sheet,
        buybackUid
      })
      setShopState(res.shop)
      setBanterOverride(`Changed your mind on the ${label}? Right back into your pack.`)
      toast.info('Bought Back', `Returned ${label} to your satchel.`)
    } catch (err) {
      failed('Buyback failed')(err)
    } finally {
      setBusy(false)
    }
  }

  // FALLEN MERCHANT STATE (Mortal world consequence!)
  if (!merchantAlive) {
    return (
      <div className="relative flex h-full min-h-0 w-full flex-col items-center justify-center overflow-hidden bg-bg p-6 font-ui text-ink">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-alert)_12%,transparent)_0%,transparent_65%)]" />
        <div className="relative z-10 flex w-[460px] max-w-[94vw] flex-col items-center gap-4 border border-alert/50 tone-panel-95 p-6 text-center shadow-2xl">
          <div className="relative h-24 w-24 overflow-hidden border-2 border-alert/60 grayscale">
            {merchantToken?.visitor.image ? (
              <SheetPortrait image={merchantToken.visitor.image} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center tone-well-85">
                <Skull className="h-9 w-9 text-alert" />
              </div>
            )}
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-label text-[10px] font-extrabold caps-10 text-alert">STALL CLOSED · MERCHANT FALLEN</span>
            <h2 className="font-display text-[20px] font-bold text-ink">{shop.title}</h2>
            <p className="mt-1 text-[12.5px] leading-relaxed text-dim">
              {merchantName} has fallen. The counter stands empty and silent — until they are brought back or someone else reopens the stall.
            </p>
          </div>
          <div className="flex items-center gap-2 pt-1">
            {merchantToken && (
              <button
                type="button"
                onClick={() => onInspect(merchantToken.visitor.sheet)}
                className="flex h-8 items-center gap-1.5 border border-line/60 tone-well-80 px-3 text-[11px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Inspect</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 items-center gap-1.5 border border-accent bg-accent px-4 text-[11px] font-bold text-on-accent hover:opacity-90 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Leave Counter [Esc]</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* SUBTLE LANTERN-WARM COUNTER ATMOSPHERE */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_45%_at_18%_22%,color-mix(in_srgb,var(--color-accent)_11%,transparent)_0%,transparent_72%)]" />

      {/* COUNTER HEADER */}
      <header className="relative z-10 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line/60 tone-panel-90 px-4 backdrop-blur-[var(--panel-blur)]">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-accent/60 bg-accent/15 text-accent">
            <Store className="h-3.5 w-3.5" />
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-display text-[15px] font-bold leading-tight text-ink">{shop.title}</span>
            <span className="truncate text-[10px] text-dim">
              Kept by <strong className="text-ink">{merchantName}</strong>
              {merchantToken?.visitor.faction ? ` · ${merchantToken.visitor.faction}` : ''}
            </span>
          </div>

          {discountBonus !== 0 && (
            <span className="hidden border border-accent/50 bg-accent/12 px-2 py-0.5 text-[10px] font-semibold text-accent md:inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              {discountBonus > 0
                ? `Haggled -${Math.round(discountBonus * 100)}%`
                : `Markup +${Math.round(Math.abs(discountBonus) * 100)}%`}
            </span>
          )}
          {flagMarkup > 0 && (
            <span className="hidden border border-tint-amber/50 bg-tint-amber/12 px-2 py-0.5 text-[10px] font-semibold text-tint-amber-ink md:inline">
              Blockade Shortage +{Math.round(flagMarkup * 100)}%
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-8 shrink-0 items-center gap-1.5 border border-line/60 tone-well-80 px-3 text-[11px] font-semibold text-dim hover:border-accent hover:text-ink transition-colors cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Leave Counter [Esc]</span>
        </button>
      </header>

      {/* THREE-ZONE IN-WORLD MERCHANT COUNTER */}
      <div className="relative z-10 grid min-h-0 flex-1 grid-cols-1 gap-3.5 overflow-hidden p-4 lg:grid-cols-[292px_minmax(0,1.25fr)_minmax(0,0.9fr)]">
        {/* 1. LEFT: THE MERCHANT ACROSS THE COUNTER */}
        <aside className="flex h-full min-h-0 flex-col justify-between border border-line/55 tone-panel-85 p-3.5 shadow-xl backdrop-blur-[var(--panel-blur)]">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5">
            {/* Portrait + Standing Seal */}
            <div className="relative h-[220px] w-full shrink-0 overflow-hidden border border-accent/60 tone-well-90 shadow-[0_8px_28px_color-mix(in_srgb,var(--color-shade)_75%,transparent)]">
              {merchantToken?.visitor.image ? (
                <SheetPortrait image={merchantToken.visitor.image} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-dim">
                  <Store className="h-10 w-10 text-accent/70" />
                  <span className="font-label text-[10px] caps-8 text-faint">{merchantName}</span>
                </div>
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg/95 via-bg/65 to-transparent px-3 pb-2.5 pt-8">
                <div className="truncate text-[14px] font-bold text-ink">{merchantName}</div>
                <div
                  className={cn(
                    'mt-0.5 text-[10px] font-semibold',
                    stanceInfo.refused
                      ? 'text-alert'
                      : stance === 'allied' || stance === 'friendly'
                        ? 'text-ok'
                        : stance === 'unfriendly'
                          ? 'text-tint-amber-ink'
                          : 'text-dim'
                  )}
                >
                  {stanceInfo.label}
                </div>
              </div>
            </div>

            {/* LIVE REACTIVE MERCHANT BANTER BUBBLE */}
            <div className="relative border border-accent/40 tone-well-70 p-3 font-body text-[12.5px] leading-relaxed text-ink">
              <span className="mb-1 block font-label text-[8.5px] font-bold caps-8 text-accent">
                ACROSS THE COUNTER
              </span>
              <Markdown text={`"${liveBanter}"`} className="font-body text-[12.5px] italic leading-relaxed text-ink/95" />
            </div>

            {/* RATE SUMMARY */}
            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
              <div className="border border-line/40 tone-well-50 px-2.5 py-1.5">
                <span className="block font-label text-[8.5px] caps-5 text-faint">BUY RATE</span>
                <span className="font-data text-[12px] font-bold text-ink">×{Math.round(effectiveBuyRate * 100)}%</span>
              </div>
              <div className="border border-line/40 tone-well-50 px-2.5 py-1.5">
                <span className="block font-label text-[8.5px] caps-5 text-faint">SELL RATE</span>
                <span className="font-data text-[12px] font-bold text-ink">×{Math.round(effectiveSellRate * 100)}%</span>
              </div>
            </div>
          </div>

          {/* COUNTER INTERACTIONS */}
          <div className="mt-3 flex shrink-0 flex-col gap-1.5 border-t border-line/45 pt-3">
            <button
              type="button"
              disabled={haggleUsed || stanceInfo.refused || busy || !buyerEntity}
              onClick={() => void handleHaggle()}
              className={cn(
                'flex h-8 items-center justify-center gap-1.5 border text-[11px] font-semibold transition-colors',
                !haggleUsed && !stanceInfo.refused
                  ? 'border-accent/70 bg-accent/15 text-accent hover:bg-accent hover:text-on-accent cursor-pointer'
                  : 'border-line/35 tone-well-50 text-faint opacity-55 cursor-not-allowed'
              )}
            >
              <Handshake className="h-3.5 w-3.5" />
              <span>
                {haggleUsed
                  ? 'Already Haggled Today'
                  : `Haggle (Persuasion ${persuasionBonus >= 0 ? `+${persuasionBonus}` : persuasionBonus} · DC ${haggleDc})`}
              </span>
            </button>

            {merchantToken && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    useDialogue.getState().openConversation(merchantToken.visitor.sheet, merchantToken.visitor.name)
                  }}
                  className="flex h-8 items-center justify-center gap-1.5 border border-line/60 tone-well-75 text-[11px] font-semibold text-ink hover:border-accent hover:text-accent transition-colors cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Talk / Rumours</span>
                </button>
                <button
                  type="button"
                  onClick={() => onInspect(merchantToken.visitor.sheet)}
                  className="flex h-8 items-center justify-center gap-1.5 border border-line/60 tone-well-75 text-[11px] font-semibold text-dim hover:border-line-strong hover:text-ink transition-colors cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Inspect</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* 2. CENTER: WARES LAID OUT ON THE COUNTER */}
        <section className="flex h-full min-h-0 flex-col border border-line/55 tone-panel-80 p-3.5 shadow-xl backdrop-blur-[var(--panel-blur)]">
          <div className="flex shrink-0 flex-col gap-2 border-b border-line/45 pb-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[10px] font-bold caps-8 text-accent">
                WARES ON THE COUNTER ({stockItems.length})
              </span>
              <span className="text-[10px] text-faint">Hover any piece for full stats &amp; comparison</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'gear', 'consumable', 'misc'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'border px-2.5 py-0.5 font-label text-[9.5px] font-bold caps-5 transition-colors cursor-pointer',
                    category === cat
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/45 tone-well-55 text-dim hover:text-ink'
                  )}
                >
                  {cat === 'all' ? 'All' : cat === 'gear' ? 'Gear' : cat === 'consumable' ? 'Consumables' : 'Misc'}
                </button>
              ))}

              <div className="relative min-w-[120px] flex-1">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search wares…"
                  className="h-6 w-full border border-line/50 tone-well-80 pl-6 pr-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
              </div>

              <BrowsePick
                value={sortPrice}
                options={SORT_OPTIONS}
                placeholder="Sort"
                searchable={false}
                onChange={(v) => setSortPrice((v as 'none' | 'asc' | 'desc') || 'none')}
                className="h-6 w-36 text-[10.5px]"
                popoverClassName="w-48 p-1.5"
              />
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto pt-3 pr-1">
            {loading ? (
              <div className="py-12 text-center text-[12px] text-faint">Laying out wares…</div>
            ) : stanceInfo.refused ? (
              <div className="py-12 text-center text-[12px] text-alert">
                {merchantName} refuses to deal with your party while your factions are hostile.
              </div>
            ) : stockItems.length === 0 ? (
              <div className="py-12 text-center text-[12px] text-faint">Nothing matching that on the counter.</div>
            ) : (
              <div className="grid grid-cols-1 gap-2 xl:grid-cols-2">
                {stockItems.map(({ row, item, price, compare }) => {
                  const meta = itemMeta(item, catalog)
                  const tip = itemTip(item, undefined, catalog)
                  const gold = bag?.gold ?? 0
                  const canAfford1 = Boolean(bag && gold >= price)
                  const canAfford5 = Boolean(bag && row.qty >= 5 && gold >= price * 5)
                  const itemWeight = Number(item.params.weight || 0)
                  const wouldEncumber = carriedWeight + itemWeight > maxCarry
                  const shortBy = Math.max(0, price - gold)

                  return (
                    <div
                      key={row.itemId}
                      onMouseEnter={(e) => {
                        showTip(e.currentTarget, tip.title, tip.body, 'top')
                        setHoveredWare({ label: meta.label, price, affordable: canAfford1 })
                      }}
                      onMouseLeave={() => {
                        hideTip('component')
                        setHoveredWare((cur) => (cur?.label === meta.label ? null : cur))
                      }}
                      className={cn(
                        'group flex flex-col justify-between gap-2.5 border p-2.5 transition-all',
                        canAfford1
                          ? 'border-line/45 tone-well-60 hover:border-accent/70 hover:tone-well-80'
                          : 'border-line/30 tone-well-40 opacity-80'
                      )}
                    >
                      <div className="flex items-start gap-2.5">
                        <GameArtTile
                          image={meta.image}
                          label={meta.label}
                          category="item"
                          size="md"
                          count={row.qty}
                          className="shrink-0"
                        />
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="truncate text-[12.5px] font-bold text-ink">{meta.label}</span>
                            <span className="shrink-0 font-data text-[12px] font-extrabold text-accent">
                              {price} GP
                            </span>
                          </div>
                          <p className="line-clamp-2 text-[10.5px] leading-snug text-dim">
                            {meta.description || `Stock: ${row.qty}`}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-1 text-[9.5px]">
                            {itemWeight > 0 && (
                              <span className="inline-flex items-center gap-0.5 border border-line/40 tone-panel-60 px-1.5 py-px font-data text-faint">
                                <Scale className="h-2.5 w-2.5" />
                                {itemWeight} lb
                              </span>
                            )}
                            {compare && (
                              <span className="inline-flex items-center gap-1 border border-tint-cyan/40 bg-tint-cyan/10 px-1.5 py-px font-medium text-tint-cyan">
                                <Shield className="h-2.5 w-2.5" />
                                {compare.equippedName
                                  ? `vs ${compare.equippedName}${compare.weightDelta ? ` (${compare.weightDelta > 0 ? `+${compare.weightDelta}` : compare.weightDelta} lb)` : ''}`
                                  : `Fits ${compare.slotLabel}`}
                              </span>
                            )}
                            {wouldEncumber && (
                              <span className="border border-tint-amber/50 bg-tint-amber/10 px-1.5 py-px font-semibold text-tint-amber-ink">
                                Heavy
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 border-t border-line/30 pt-2">
                        <span className="text-[10px] text-faint">
                          {canAfford1 ? `In stock: ${row.qty}` : `Need ${shortBy} more GP`}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            disabled={!canAfford1 || busy}
                            onClick={() => void handleBuy(row.itemId, meta.label, 1)}
                            className={cn(
                              'h-7 border px-3 text-[11px] font-bold transition-colors',
                              canAfford1
                                ? 'border-accent/70 bg-accent/15 text-accent hover:bg-accent hover:text-on-accent cursor-pointer'
                                : 'border-line/35 tone-panel-40 text-faint opacity-45 cursor-not-allowed'
                            )}
                          >
                            Buy
                          </button>
                          {row.qty >= 5 && (
                            <button
                              type="button"
                              disabled={!canAfford5 || busy}
                              onClick={() => void handleBuy(row.itemId, meta.label, 5)}
                              className={cn(
                                'h-7 border px-2 font-data text-[10px] font-semibold',
                                canAfford5
                                  ? 'border-line/55 tone-panel-70 text-ink hover:border-accent hover:text-accent cursor-pointer'
                                  : 'border-line/30 tone-panel-40 text-faint opacity-40 cursor-not-allowed'
                              )}
                            >
                              ×5
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* 3. RIGHT: PARTY SATCHEL, COIN PURSE & BUYBACK */}
        <section className="flex h-full min-h-0 flex-col border border-line/55 tone-panel-80 p-3.5 shadow-xl backdrop-blur-[var(--panel-blur)]">
          {/* COIN PURSE & BUYER HEADER */}
          <div className="flex shrink-0 flex-col gap-2.5 border-b border-line/45 pb-3">
            {partyTokens.length > 1 && (
              <div className="flex flex-wrap items-center gap-1">
                {partyTokens.map((p) => {
                  const active = p.visitor.sheet === buyerToken?.visitor.sheet
                  return (
                    <button
                      key={p.visitor.sheet}
                      type="button"
                      onClick={() => setBuyerSheet(p.visitor.sheet)}
                      className={cn(
                        'flex items-center gap-1.5 border px-2 py-1 text-[10.5px] transition-colors cursor-pointer',
                        active
                          ? 'border-accent bg-accent/15 font-semibold text-ink'
                          : 'border-line/40 tone-well-50 text-dim hover:border-line hover:text-ink'
                      )}
                    >
                      <SheetPortrait image={p.visitor.image ?? null} className="h-4 w-4 border border-line/40" />
                      <span className="max-w-[96px] truncate">{showName(p.visitor.name)}</span>
                    </button>
                  )
                })}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center justify-between border border-accent/40 bg-accent/10 px-2.5 py-1.5">
                <span className="font-label text-[9px] font-bold caps-5 text-dim">PURSE</span>
                <span className="flex items-center gap-1 font-data text-[13px] font-extrabold text-accent">
                  <Coins className="h-3.5 w-3.5" />
                  <span>{bag?.gold ?? 0} GP</span>
                </span>
              </div>
              <div className="flex flex-col justify-center gap-1 border border-line/45 tone-well-60 px-2.5 py-1.5">
                <div className="flex items-center justify-between text-[9.5px]">
                  <span className="flex items-center gap-1 text-faint">
                    <Weight className="h-3 w-3 text-tint-cyan" />
                    Carry
                  </span>
                  <span className={cn('font-data font-bold', weightPct >= 95 ? 'text-alert' : 'text-ink')}>
                    {Math.round(carriedWeight * 10) / 10}/{maxCarry}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden tone-panel-90">
                  <div
                    className={cn('h-full transition-all', weightPct >= 95 ? 'bg-alert' : weightPct >= 75 ? 'bg-accent' : 'bg-tint-cyan')}
                    style={{ width: `${weightPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRightTab('sell')}
                className={cn(
                  'flex flex-1 items-center justify-center gap-1.5 border py-1 font-label text-[10px] font-bold caps-5 transition-colors cursor-pointer',
                  rightTab === 'sell'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                )}
              >
                <ShoppingBag className="h-3 w-3" />
                <span>Satchel ({bag?.items.length ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setRightTab('buyback')}
                className={cn(
                  'flex flex-1 items-center justify-center gap-1.5 border py-1 font-label text-[10px] font-bold caps-5 transition-colors cursor-pointer',
                  rightTab === 'buyback'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                )}
              >
                <RotateCcw className="h-3 w-3" />
                <span>Buyback ({shopState?.buyback.length ?? 0})</span>
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-2.5 pr-1">
            {!bag ? (
              <div className="py-10 text-center text-[12px] text-faint">
                Active character has no Game satchel.
              </div>
            ) : rightTab === 'sell' ? (
              bag.items.length === 0 ? (
                <div className="py-10 text-center text-[12px] text-faint">Your satchel is empty.</div>
              ) : (
                bag.items.map((item) => {
                  const meta = itemMeta(item, catalog)
                  const unitPrice = sellPrice(item, effectiveSellRate)
                  const tip = itemTip(item, undefined, catalog)
                  return (
                    <div
                      key={item.uid}
                      onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                      onMouseLeave={() => hideTip('component')}
                      className="flex items-center gap-2.5 border border-line/40 tone-well-55 px-2.5 py-2 hover:border-line-strong transition-colors"
                    >
                      <GameArtTile
                        image={meta.image}
                        label={meta.label}
                        category="item"
                        size="sm"
                        count={item.count}
                      />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[12px] font-semibold text-ink">{meta.label}</span>
                        <span className="truncate text-[10px] text-dim">
                          {meta.description || `${Number(item.params.weight || 0)} lb · Qty ${item.count}`}
                        </span>
                      </div>
                      <span className="w-14 text-right font-data text-[11.5px] font-bold text-accent">
                        {unitPrice} GP
                      </span>
                      <button
                        type="button"
                        disabled={effectiveSellRate <= 0 || busy}
                        onClick={() => void handleSell(item.uid, meta.label, 1)}
                        className={cn(
                          'h-7 border px-2.5 text-[11px] font-semibold transition-colors',
                          effectiveSellRate > 0
                            ? 'border-line/55 tone-panel-75 text-ink hover:border-accent hover:text-accent cursor-pointer'
                            : 'border-line/30 tone-panel-40 text-faint opacity-45 cursor-not-allowed'
                        )}
                      >
                        Sell
                      </button>
                    </div>
                  )
                })
              )
            ) : (shopState?.buyback.length ?? 0) === 0 ? (
              <div className="py-10 text-center text-[12px] text-faint">
                Items you sell this visit stay on the counter for exact-price buyback.
              </div>
            ) : (
              shopState!.buyback.map((entry) => {
                const tpl = catalog?.template(ITEM_TEMPLATES, entry.itemId)
                const img = typeof tpl?.image === 'string' ? tpl.image : ''
                const desc = typeof tpl?.description === 'string' ? tpl.description : ''
                const previewItem = tpl ? asItem(tpl) : null
                const tip = previewItem ? itemTip(previewItem, undefined, catalog) : null
                const canAfford = bag.gold >= entry.price
                return (
                  <div
                    key={entry.uid}
                    onMouseEnter={(e) => tip && showTip(e.currentTarget, tip.title, tip.body, 'top')}
                    onMouseLeave={() => hideTip('component')}
                    className="flex items-center gap-2.5 border border-line/40 tone-well-55 px-2.5 py-2 hover:border-line-strong transition-colors"
                  >
                    <GameArtTile image={img} label={entry.label} category="item" size="sm" count={entry.qty} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[12px] font-semibold text-ink">{entry.label}</span>
                      <span className="truncate text-[10px] text-dim">{desc || `Sold ×${entry.qty}`}</span>
                    </div>
                    <span className="w-14 text-right font-data text-[11.5px] font-bold text-accent">
                      {entry.price} GP
                    </span>
                    <button
                      type="button"
                      disabled={!canAfford || busy}
                      onClick={() => void handleBuyback(entry.uid, entry.label)}
                      className={cn(
                        'h-7 border px-2.5 text-[11px] font-semibold transition-colors',
                        canAfford
                          ? 'border-accent/60 bg-accent/15 text-accent hover:bg-accent hover:text-on-accent cursor-pointer'
                          : 'border-line/35 tone-panel-40 text-faint opacity-45 cursor-not-allowed'
                      )}
                    >
                      Buy Back
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
