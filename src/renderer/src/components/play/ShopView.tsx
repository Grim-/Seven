import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Coins,
  Eye,
  Handshake,
  MessageSquare,
  RotateCcw,
  Search,
  ShoppingBag,
  Store,
  Weight
} from 'lucide-react'
import { Equipment, Inventory, Item, Stats } from '@shared/game/components'
import { GameEntity, createComponent, type Catalog, type ComponentDef } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import type { FactionStance, StoredFaction } from '@shared/game/factions'
import { buyPrice, checkBonus, sellPrice } from '@shared/game/rules'
import type { GameSave } from '@shared/game/save'
import { showName } from '@shared/ids'
import { rollDie } from '@shared/storyRolls'
import type { MapToken } from '../maps/TokenLayer'
import { GameArtTile } from '../../game/ui'
import { SheetPortrait } from '../data/SheetPortrait'
import { Markdown } from '../chat/Markdown'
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
  if (stance === 'allied') return { buyMult: 0.85, sellMult: 1.15, label: 'Allied (-15% buy / +15% sell)', refused: false }
  if (stance === 'friendly') return { buyMult: 0.95, sellMult: 1.05, label: 'Friendly (-5% buy / +5% sell)', refused: false }
  if (stance === 'unfriendly') return { buyMult: 1.15, sellMult: 0.85, label: 'Unfriendly (+15% buy / -15% sell)', refused: false }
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
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [category, setCategory] = useState<'all' | 'gear' | 'consumable' | 'misc'>('all')
  const [search, setSearch] = useState('')
  const [sortPrice, setSortPrice] = useState<'none' | 'asc' | 'desc'>('none')
  const [rightTab, setRightTab] = useState<'sell' | 'buyback'>('sell')

  const factions = useLive(
    () => engine('factions.list', { world, layer: 'play' }),
    ['factions.changed', 'saves.changed'],
    [world]
  ) ?? []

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

  const buyerToken = partyTokens.find((t) => t.visitor.sheet === buyerSheet) ?? partyTokens[0] ?? null
  const buyerEntity = useMemo(() => {
    if (!buyerToken?.visitor.game || !catalog) return null
    return GameEntity.fromRecord(buyerToken.visitor.game, catalog)
  }, [buyerToken?.visitor.game, catalog])

  const merchantToken = shop.merchantSheet
    ? tokens.find((t) => t.visitor.sheet === shop.merchantSheet || t.visitor.token === shop.merchantSheet) ?? null
    : null

  const stance = resolveMerchantStance(factions, merchantToken?.visitor.faction, buyerToken?.visitor.faction)
  const stanceInfo = stanceModifier(stance)

  // World flag shortage/markup modifiers (e.g. `shop_markup` or `harbor_blockade`)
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
  const maxCarry = stats?.value('carry') || stats?.value('carry weight') || 90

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
      return [{ row, def, item, price: buyPrice(def, effectiveBuyRate) }]
    })
    if (sortPrice === 'asc') return [...rows].sort((a, b) => a.price - b.price)
    if (sortPrice === 'desc') return [...rows].sort((a, b) => b.price - a.price)
    return rows
  }, [catalog, shopState, search, category, equipment, effectiveBuyRate, sortPrice])

  const haggleUsed = Boolean(shopState?.haggledAt && shopState.haggledAt >= shopState.restockedAt)

  const handleHaggle = async () => {
    if (!buyerEntity || !catalog || haggleUsed || stanceInfo.refused || busy) return
    setBusy(true)
    try {
      const persuasionCheck =
        catalog.checks().find((c) => c.id.toLowerCase() === 'persuasion' || c.label.toLowerCase() === 'persuasion') ?? null
      const bonus = persuasionCheck ? checkBonus(buyerEntity, persuasionCheck) : Math.floor(((stats?.value('cha') ?? 10) - 10) / 2)
      const roll = rollDie(20)
      const total = roll + bonus
      const dc = 13
      const passed = total >= dc
      const next = await engine('shops.setDiscount', {
        world,
        shopKey: shop.shopKey,
        discountBonus: passed ? Math.min(0.35, discountBonus + 0.1) : discountBonus,
        markHaggled: true
      })
      setShopState(next)
      if (passed) {
        toast.success('Haggle Succeeded!', `Persuasion ${roll} + ${bonus} = ${total} vs DC ${dc} — 10% better prices!`)
      } else {
        toast.info('Haggle Refused', `Persuasion ${roll} + ${bonus} = ${total} vs DC ${dc} — prices hold firm.`)
      }
    } catch (err) {
      failed('Could not haggle')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleBuy = async (itemId: string, qty: number) => {
    if (!buyerToken || busy || stanceInfo.refused) return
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
      toast.success('Purchased', `Bought ×${res.bought} for ${res.totalCost} GP.`)
    } catch (err) {
      failed('Purchase failed')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleSell = async (itemUid: string, qty: number) => {
    if (!buyerToken || busy || stanceInfo.refused) return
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
      toast.success('Sold', `Sold ×${res.sold} for ${res.earned} GP.`)
    } catch (err) {
      failed('Sale failed')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleBuyback = async (buybackUid: string) => {
    if (!buyerToken || busy) return
    setBusy(true)
    try {
      const res = await engine('shops.buyback', {
        world,
        shopKey: shop.shopKey,
        sheet: buyerToken.visitor.sheet,
        buybackUid
      })
      setShopState(res.shop)
      toast.info('Bought Back', 'Returned item to your backpack.')
    } catch (err) {
      failed('Buyback failed')(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-bg font-ui text-ink">
      {/* TOP BAR */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line/60 tone-panel-95 px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Store className="h-4 w-4 shrink-0 text-accent" />
          <span className="truncate text-[15px] font-bold text-ink">{shop.title}</span>
          {merchantToken?.visitor.faction && (
            <span className="border border-line/50 tone-well-70 px-2 py-0.5 font-label text-[9.5px] caps-5 text-dim">
              {merchantToken.visitor.faction}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="flex h-8 items-center gap-1.5 border border-line/60 tone-well-80 px-3 text-[11px] font-semibold text-dim hover:border-accent hover:text-ink cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Leave Shop [Esc]</span>
        </button>
      </header>

      {/* THREE-COLUMN FULL-SPACE CRPG SHOP BODY */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden p-3.5 lg:grid-cols-[276px_1fr_1fr]">
        {/* 1. LEFT: MERCHANT PLATE */}
        <aside className="flex h-full min-h-0 flex-col justify-between border border-line/50 tone-panel-70 p-3.5">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
            <div className="relative flex h-[200px] w-full items-center justify-center overflow-hidden border border-accent/55 tone-well-85">
              {merchantToken?.visitor.image ? (
                <SheetPortrait image={merchantToken.visitor.image} className="h-full w-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-2 text-dim">
                  <Store className="h-10 w-10 text-accent/70" />
                  <span className="font-label text-[10px] caps-8 text-faint">Merchant</span>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <span className="text-[14px] font-bold text-ink">
                {merchantToken ? showName(merchantToken.visitor.name) : shop.title}
              </span>
              <span
                className={cn(
                  'border px-2 py-1 text-[10.5px] font-semibold',
                  stanceInfo.refused
                    ? 'border-alert/60 bg-alert/15 text-alert'
                    : stance === 'allied' || stance === 'friendly'
                      ? 'border-ok/45 bg-ok/10 text-ok'
                      : stance === 'unfriendly'
                        ? 'border-tint-amber/45 bg-tint-amber/10 text-tint-amber-ink'
                        : 'border-line/45 tone-well-60 text-dim'
                )}
              >
                {stanceInfo.label}
              </span>
              {discountBonus !== 0 && (
                <span className="border border-accent/45 bg-accent/10 px-2 py-0.5 text-[10.5px] font-semibold text-accent">
                  {discountBonus > 0
                    ? `Active Discount: -${Math.round(discountBonus * 100)}% buy`
                    : `Price Markup: +${Math.round(Math.abs(discountBonus) * 100)}%`}
                </span>
              )}
              {flagMarkup > 0 && (
                <span className="border border-tint-amber/45 bg-tint-amber/10 px-2 py-0.5 text-[10.5px] text-tint-amber-ink">
                  World Event Shortage: +{Math.round(flagMarkup * 100)}% prices
                </span>
              )}
            </div>

            {shop.intro && (
              <div className="border-l-2 border-accent/45 pl-2.5 text-[12px] leading-relaxed text-dim">
                <Markdown text={shop.intro} />
              </div>
            )}
          </div>

          <div className="mt-3 flex shrink-0 flex-col gap-1.5 border-t border-line/45 pt-3">
            <button
              type="button"
              disabled={haggleUsed || stanceInfo.refused || busy || !buyerEntity}
              onClick={() => void handleHaggle()}
              className={cn(
                'flex h-8 items-center justify-center gap-1.5 border text-[11px] font-semibold transition-colors',
                !haggleUsed && !stanceInfo.refused
                  ? 'border-accent/60 bg-accent/15 text-accent hover:bg-accent/25 cursor-pointer'
                  : 'border-line/35 tone-well-50 text-faint opacity-55 cursor-not-allowed'
              )}
            >
              <Handshake className="h-3.5 w-3.5" />
              <span>{haggleUsed ? 'Already Haggled' : 'Haggle (Persuasion DC 13)'}</span>
            </button>

            {merchantToken && (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    useDialogue.getState().openConversation(merchantToken.visitor.sheet, merchantToken.visitor.name)
                  }}
                  className="flex h-8 items-center justify-center gap-1 border border-line/55 tone-well-75 text-[11px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Talk</span>
                </button>
                <button
                  type="button"
                  onClick={() => onInspect(merchantToken.visitor.sheet)}
                  className="flex h-8 items-center justify-center gap-1 border border-line/55 tone-well-75 text-[11px] font-semibold text-dim hover:border-line hover:text-ink cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Inspect</span>
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* 2. CENTER: MERCHANT STOCK (FOR SALE) */}
        <section className="flex h-full min-h-0 flex-col border border-line/50 tone-panel-70 p-3">
          <div className="flex flex-col gap-2 border-b border-line/45 pb-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[10px] font-bold caps-8 text-accent">
                FOR SALE ({stockItems.length})
              </span>
              <span className="font-data text-[10.5px] text-dim">
                Buy Rate ×{Math.round(effectiveBuyRate * 100)}%
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'gear', 'consumable', 'misc'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'border px-2 py-0.5 font-label text-[9.5px] font-bold caps-5 cursor-pointer',
                    category === cat
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                  )}
                >
                  {cat === 'all' ? 'All' : cat === 'gear' ? 'Gear' : cat === 'consumable' ? 'Consumables' : 'Misc'}
                </button>
              ))}

              <div className="relative min-w-[110px] flex-1">
                <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter stock…"
                  className="h-6 w-full border border-line/45 tone-well-80 pl-6 pr-2 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
              </div>

              <select
                value={sortPrice}
                onChange={(e) => setSortPrice(e.target.value as 'none' | 'asc' | 'desc')}
                className="h-6 border border-line/45 tone-well-80 px-1.5 text-[10.5px] text-dim focus:border-accent focus:outline-none"
              >
                <option value="none">Price</option>
                <option value="asc">Low → High</option>
                <option value="desc">High → Low</option>
              </select>
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-2.5 pr-1">
            {loading ? (
              <div className="py-10 text-center text-[12px] text-faint">Opening wares…</div>
            ) : stanceInfo.refused ? (
              <div className="py-10 text-center text-[12px] text-alert">
                This merchant is hostile and refuses to trade with your party.
              </div>
            ) : stockItems.length === 0 ? (
              <div className="py-10 text-center text-[12px] text-faint">Nothing available in stock.</div>
            ) : (
              stockItems.map(({ row, item, price }) => {
                const meta = itemMeta(item, catalog)
                const tip = itemTip(item, undefined, catalog)
                const canAfford1 = Boolean(bag && bag.gold >= price)
                const canAfford5 = Boolean(bag && row.qty >= 5 && bag.gold >= price * 5)
                return (
                  <div
                    key={row.itemId}
                    onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                    onMouseLeave={() => hideTip('component')}
                    className="flex items-center gap-2.5 border border-line/35 tone-well-50 px-2 py-1.5 hover:border-line-strong"
                  >
                    <GameArtTile
                      image={meta.image}
                      label={meta.label}
                      category="item"
                      size="sm"
                      count={row.qty}
                    />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[12.5px] font-semibold text-ink">{meta.label}</span>
                      {meta.description ? (
                        <span className="truncate text-[10.5px] text-dim">{meta.description}</span>
                      ) : (
                        <span className="text-[10px] text-faint">In stock: {row.qty}</span>
                      )}
                    </div>
                    <span className="w-16 text-right font-data text-[12px] font-bold text-accent">
                      {price} GP
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={!canAfford1 || busy}
                        onClick={() => void handleBuy(row.itemId, 1)}
                        className={cn(
                          'h-7 border px-2.5 text-[11px] font-semibold transition-colors',
                          canAfford1
                            ? 'border-accent/65 bg-accent/15 text-accent hover:bg-accent hover:text-on-accent cursor-pointer'
                            : 'border-line/35 tone-panel-40 text-faint opacity-45 cursor-not-allowed'
                        )}
                      >
                        Buy
                      </button>
                      {row.qty >= 5 && (
                        <button
                          type="button"
                          disabled={!canAfford5 || busy}
                          onClick={() => void handleBuy(row.itemId, 5)}
                          className={cn(
                            'h-7 border px-1.5 font-data text-[10px] font-semibold',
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
                )
              })
            )}
          </div>
        </section>

        {/* 3. RIGHT: YOUR BAG & BUYBACK */}
        <section className="flex h-full min-h-0 flex-col border border-line/50 tone-panel-70 p-3">
          <div className="flex flex-col gap-2 border-b border-line/45 pb-2.5 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setRightTab('sell')}
                  className={cn(
                    'flex items-center gap-1 border px-2.5 py-1 font-label text-[10px] font-bold caps-5 cursor-pointer',
                    rightTab === 'sell'
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                  )}
                >
                  <ShoppingBag className="h-3 w-3" />
                  <span>Your Bag ({bag?.items.length ?? 0})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('buyback')}
                  className={cn(
                    'flex items-center gap-1 border px-2.5 py-1 font-label text-[10px] font-bold caps-5 cursor-pointer',
                    rightTab === 'buyback'
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                  )}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Buyback ({shopState?.buyback.length ?? 0})</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="flex items-center gap-1 font-data text-[10.5px] text-dim">
                  <Weight className="h-3 w-3 text-tint-cyan" />
                  <span>{Math.round(carriedWeight * 10) / 10}/{maxCarry}</span>
                </span>
                <span className="flex items-center gap-1 font-data text-[12px] font-bold text-accent">
                  <Coins className="h-3.5 w-3.5" />
                  <span>{bag?.gold ?? 0} GP</span>
                </span>
              </div>
            </div>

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
                        'flex items-center gap-1 border px-2 py-0.5 text-[10.5px] cursor-pointer',
                        active
                          ? 'border-accent bg-accent/15 font-semibold text-ink'
                          : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                      )}
                    >
                      <SheetPortrait image={p.visitor.image ?? null} className="h-3.5 w-3.5 border border-line/40" />
                      <span>{showName(p.visitor.name)}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto pt-2.5 pr-1">
            {!bag ? (
              <div className="py-10 text-center text-[12px] text-faint">
                Active character has no Game inventory.
              </div>
            ) : rightTab === 'sell' ? (
              bag.items.length === 0 ? (
                <div className="py-10 text-center text-[12px] text-faint">Your backpack is empty.</div>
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
                      className="flex items-center gap-2.5 border border-line/35 tone-well-50 px-2 py-1.5 hover:border-line-strong"
                    >
                      <GameArtTile
                        image={meta.image}
                        label={meta.label}
                        category="item"
                        size="sm"
                        count={item.count}
                      />
                      <div className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-[12.5px] font-semibold text-ink">{meta.label}</span>
                        <span className="truncate text-[10.5px] text-dim">
                          {meta.description || `${Number(item.params.weight || 0)} lbs · Qty ${item.count}`}
                        </span>
                      </div>
                      <span className="w-16 text-right font-data text-[12px] font-bold text-accent">
                        {unitPrice} GP
                      </span>
                      <button
                        type="button"
                        disabled={effectiveSellRate <= 0 || busy}
                        onClick={() => void handleSell(item.uid, 1)}
                        className={cn(
                          'h-7 border px-2.5 text-[11px] font-semibold',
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
                Items you sell this visit appear here for exact-price buyback.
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
                    className="flex items-center gap-2.5 border border-line/35 tone-well-50 px-2 py-1.5 hover:border-line-strong"
                  >
                    <GameArtTile image={img} label={entry.label} category="item" size="sm" count={entry.qty} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-[12.5px] font-semibold text-ink">{entry.label}</span>
                      <span className="truncate text-[10.5px] text-dim">{desc || `Sold ×${entry.qty}`}</span>
                    </div>
                    <span className="w-16 text-right font-data text-[12px] font-bold text-accent">
                      {entry.price} GP
                    </span>
                    <button
                      type="button"
                      disabled={!canAfford || busy}
                      onClick={() => void handleBuyback(entry.uid)}
                      className={cn(
                        'h-7 border px-2.5 text-[11px] font-semibold',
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
