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
import { Equipment, Inventory, Item, Body } from '@shared/game/components'
import { GameEntity, createComponent, type Catalog, type ComponentDef } from '@shared/game/core'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import type { FactionStance, StoredFaction } from '@shared/game/factions'
import { isNpcAlive } from '@shared/game/npcRoles'
import { buyPrice, checkBonus, sellPrice } from '@shared/game/rules'
import type { GameSave } from '@shared/game/save'
import type { SaveAtmosphereState } from '@shared/game/weather'
import { showName } from '@shared/ids'
import { rollDie } from '@shared/storyRolls'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import type { MapToken } from '../maps/TokenLayer'
import { GameArtTile } from '../../game/ui'
import { AssetMedia } from '../pictures/AssetMedia'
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
import { VisualEffectsLayer } from '../backdrop/VisualEffectsLayer'
import type { ShopModePayload } from './state/playModeStore'
import {
  CharacterStandee,
  StageBackdrop,
  openArtMenu,
  persistItemTemplateArt,
  persistMerchantShopBackdrop,
  persistNpcPortrait,
  persistPlaceBackdrop,
  type StageDayPhase
} from './stageVisuals'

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
  return { buyMult: 1, sellMult: 1, label: 'Standard Rates', refused: false }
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

type ShopTab = 'buy' | 'sell' | 'buyback'

export function ShopView({
  world,
  save,
  atmosphere,
  shop,
  partyIds,
  tokens,
  catalog,
  placeKey = null,
  placeName = null,
  backdropImage = null,
  dayPhase = 'day',
  clockLabel = null,
  onInspect,
  onClose
}: {
  world: string
  save: GameSave | null
  /** The weather set where the party is. */
  atmosphere: SaveAtmosphereState | null
  shop: ShopModePayload
  partyIds: string[]
  tokens: MapToken[]
  catalog: Catalog | null
  placeKey?: string | null
  placeName?: string | null
  backdropImage?: string | null
  dayPhase?: StageDayPhase
  clockLabel?: string | null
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
  const [localBackdrop, setLocalBackdrop] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState<ShopTab>('buy')
  const [category, setCategory] = useState<'all' | 'gear' | 'consumable' | 'misc'>('all')
  const [search, setSearch] = useState('')
  const [sortPrice, setSortPrice] = useState<'none' | 'asc' | 'desc'>('none')
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [hoveredWare, setHoveredWare] = useState<{ label: string; price: number; affordable: boolean } | null>(null)
  const [banterOverride, setBanterOverride] = useState<string | null>(null)

  const factions =
    useLive(() => engine('factions.list', { world, layer: 'play' }), ['factions.changed', 'saves.changed'], [world]) ?? []

  useEffect(() => {
    setLocalBackdrop(null)
    setSelectedKey(null)
  }, [shop.shopKey])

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
  const merchantPortrait = merchantNpc?.image ?? merchantToken?.visitor.image ?? null
  const merchantAlive = isNpcAlive(merchantNpc, merchantToken?.visitor.game, catalog)

  const effectiveBackdrop =
    localBackdrop ?? merchantNpc?.roles?.merchant?.backdropImage ?? shop.backdropImage ?? backdropImage ?? null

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
  const stats = buyerEntity?.comp(Body) ?? null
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
          meta,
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

  const canPaintMerchant = Boolean(shop.merchantSheet && splitNpcRef(shop.merchantSheet))
  const canPaintShopBackdrop = Boolean(canPaintMerchant || placeKey)

  const handlePaintBackdrop = (e: React.MouseEvent) => {
    openArtMenu(e, {
      title: 'Shop Interior',
      currentImage: effectiveBackdrop,
      prompt: `Painted fantasy RPG shop interior for "${shop.title}"${placeName ? ` in ${placeName}` : ''}, carved wooden merchant counter, warm lantern glow, rich shelves of potions, weapons, and curiosities, ${dayPhase} atmosphere, painterly illustration, no text`,
      onPicked: async (assetId) => {
        setLocalBackdrop(assetId)
        if (canPaintMerchant && shop.merchantSheet) {
          const saved = await persistMerchantShopBackdrop(world, shop.merchantSheet, merchantNpc, assetId)
          if (saved) setMerchantNpc(saved)
        } else if (placeKey) {
          await persistPlaceBackdrop(world, placeKey, assetId)
        }
      }
    })
  }

  const handlePaintItem = (e: React.MouseEvent, itemId: string, label: string, description: string, currentImage?: string) => {
    openArtMenu(e, {
      title: `${label} Art`,
      currentImage: currentImage ?? null,
      prompt: `Painted fantasy RPG item illustration of ${label}${description ? ` — ${description.slice(0, 140)}` : ''}, ornate craftsmanship resting on dark velvet, warm studio rim lighting, painterly game icon art, no text`,
      onPicked: async (assetId) => {
        await persistItemTemplateArt(itemId, assetId)
      }
    })
  }

  // Active showcase item at the bottom counter velvet strip
  const focusedBuy =
    tab === 'buy'
      ? (stockItems.find((s) => `buy:${s.row.itemId}` === selectedKey) ?? stockItems[0] ?? null)
      : null
  const focusedSell =
    tab === 'sell' && bag
      ? (bag.items.find((i) => `sell:${i.uid}` === selectedKey) ?? bag.items[0] ?? null)
      : null
  const focusedBuyback =
    tab === 'buyback' && shopState
      ? (shopState.buyback.find((b) => `bb:${b.uid}` === selectedKey) ?? shopState.buyback[0] ?? null)
      : null

  // FALLEN MERCHANT STATE (Full-bleed atmospheric memorial — zero boxed modal!)
  if (!merchantAlive) {
    return (
      <div className="relative flex h-full min-h-0 w-full flex-col overflow-hidden bg-bg font-ui text-ink">
        <StageBackdrop
          backdropImage={effectiveBackdrop}
          ambientImage={merchantPortrait}
          dayPhase="night"
          darken="deep"
        />
        <VisualEffectsLayer
          effects={atmosphere?.effects}
          weather={atmosphere?.weather}
          moodPreset={atmosphere?.moodPreset}
          moodStrength={atmosphere?.moodStrength}
          lightingZ="z-[1]"
          atmosphereZ="z-[15]"
          impactZ="z-[45]"
          busScope="play"
        />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
          <div className="h-[340px] w-[280px] max-h-[48vh]">
            <CharacterStandee
              image={merchantPortrait}
              name={merchantName}
              fallen
              align="center"
              fallbackIcon={<Skull className="h-14 w-14 text-alert/70 stroke-[1.25]" />}
            />
          </div>

          <div className="flex max-w-[460px] flex-col items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-alert/18 px-3 py-0.5 text-[11px] font-semibold text-alert">
              <Skull className="h-3.5 w-3.5" />
              <span>Counter Silent</span>
            </span>
            <h1 className="font-display text-[32px] font-bold leading-tight text-ink">{shop.title}</h1>
            <p className="font-body text-[14.5px] leading-relaxed text-dim">
              {merchantName} has fallen. The counter stands empty until they are brought back or another keeper takes their place.
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {merchantToken && (
              <button
                type="button"
                onClick={() => onInspect(merchantToken.visitor.sheet)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-bg/70 px-4 text-[12px] font-medium text-dim backdrop-blur-md hover:text-ink cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Inspect</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-accent px-5 text-[12px] font-bold text-on-accent shadow-lg hover:brightness-110 cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Leave Counter</span>
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 w-full overflow-hidden bg-bg font-ui text-ink">
      {/* 1. FULL-BLEED PAINTED SHOP INTERIOR BACKDROP */}
      <StageBackdrop
        backdropImage={effectiveBackdrop}
        ambientImage={merchantPortrait}
        dayPhase={dayPhase}
        darken="medium"
        blurBackdrop={!localBackdrop && !merchantNpc?.roles?.merchant?.backdropImage && !shop.backdropImage}
      />
      <VisualEffectsLayer
        effects={atmosphere?.effects}
        weather={atmosphere?.weather}
        moodPreset={atmosphere?.moodPreset}
        moodStrength={atmosphere?.moodStrength}
        lightingZ="z-[1]"
        atmosphereZ="z-[15]"
        impactZ="z-[45]"
        busScope="play"
      />

      {/* 2. LEFT STAGE: TALL FULL-BLEED ILLUSTRATED MERCHANT STANDEE */}
      <aside className="relative z-10 hidden lg:flex w-[34%] max-w-[430px] shrink-0 flex-col justify-end overflow-hidden">
        <div className="absolute inset-0 pt-4">
          <CharacterStandee
            image={merchantPortrait}
            name={merchantName}
            fallbackIcon={<Store className="h-14 w-14 text-accent/65 stroke-[1.25]" />}
            artActionLabel={merchantPortrait ? 'Change Portrait' : 'Paint Portrait'}
            onArtAction={
              canPaintMerchant && shop.merchantSheet
                ? (e) =>
                    openArtMenu(e, {
                      title: `${merchantName} Portrait`,
                      currentImage: merchantPortrait,
                      prompt: `Illustrated fantasy RPG merchant portrait of ${merchantName}, keeper of "${shop.title}", expressive character behind a wooden shop counter, warm lantern light, painterly illustration, clean composition`,
                      onPicked: async (assetId) => {
                        const saved = await persistNpcPortrait(world, shop.merchantSheet!, merchantNpc, assetId)
                        if (saved) setMerchantNpc(saved)
                      }
                    })
                : undefined
            }
          />
        </div>

        {/* FLOATING MERCHANT IDENTITY, LIVE SPOKEN BANTER & ACTIONS */}
        <div className="relative z-20 flex flex-col gap-3 bg-gradient-to-t from-bg via-bg/88 to-transparent px-7 pb-6 pt-20">
          <div className="flex flex-col gap-0.5">
            <h1 className="truncate font-display text-[28px] font-bold leading-tight text-ink drop-shadow">
              {shop.title}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
              <span className="font-medium text-ink/90">{merchantName}</span>
              <span
                className={cn(
                  'font-medium',
                  stanceInfo.refused
                    ? 'text-alert'
                    : stance === 'allied' || stance === 'friendly'
                      ? 'text-ok'
                      : stance === 'unfriendly'
                        ? 'text-tint-amber-ink'
                        : 'text-dim'
                )}
              >
                · {stanceInfo.label}
              </span>
            </div>

            {(discountBonus !== 0 || flagMarkup > 0) && (
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                {discountBonus !== 0 && (
                  <span className="inline-flex items-center gap-1 text-accent">
                    <Sparkles className="h-3 w-3" />
                    {discountBonus > 0
                      ? `Haggled -${Math.round(discountBonus * 100)}%`
                      : `Markup +${Math.round(Math.abs(discountBonus) * 100)}%`}
                  </span>
                )}
                {flagMarkup > 0 && (
                  <span className="text-tint-amber-ink">· Shortage +{Math.round(flagMarkup * 100)}%</span>
                )}
              </div>
            )}
          </div>

          {/* LIVE SPOKEN SPEECH CAPTION (NO BOXED BUBBLE!) */}
          <div className="border-l-2 border-accent/65 pl-3.5">
            <Markdown
              text={`"${liveBanter}"`}
              className="font-body text-[14px] italic leading-relaxed text-ink/95"
            />
          </div>

          {/* SLEEK FLOATING ACTION PILLS */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={haggleUsed || stanceInfo.refused || busy || !buyerEntity}
              onClick={() => void handleHaggle()}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[11.5px] font-semibold backdrop-blur-md transition-all',
                !haggleUsed && !stanceInfo.refused
                  ? 'bg-accent/20 text-accent ring-1 ring-accent/55 hover:bg-accent hover:text-on-accent cursor-pointer'
                  : 'bg-bg/50 text-faint opacity-50 cursor-not-allowed'
              )}
            >
              <Handshake className="h-3.5 w-3.5" />
              <span>
                {haggleUsed
                  ? 'Haggled Today'
                  : `Haggle (${persuasionBonus >= 0 ? `+${persuasionBonus}` : persuasionBonus} vs DC ${haggleDc})`}
              </span>
            </button>

            {merchantToken && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    useDialogue.getState().openConversation(merchantToken.visitor.sheet, merchantToken.visitor.name)
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-bg/65 px-3.5 text-[11.5px] font-medium text-ink ring-1 ring-line/35 backdrop-blur-md transition-colors hover:ring-accent hover:text-accent cursor-pointer"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Talk</span>
                </button>
                <button
                  type="button"
                  onClick={() => onInspect(merchantToken.visitor.sheet)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full bg-bg/55 px-3 text-[11px] font-medium text-dim backdrop-blur-md transition-colors hover:bg-bg/85 hover:text-ink cursor-pointer"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Inspect</span>
                </button>
              </>
            )}
          </div>
        </div>
      </aside>

      {/* 3. RIGHT STAGE: ILLUSTRATED WARE GALLERY & VELVET COUNTER SHOWCASE */}
      <main
        className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden"
        style={{
          background:
            'linear-gradient(to right, transparent 0%, color-mix(in srgb, var(--color-bg) 56%, transparent) 10%, color-mix(in srgb, var(--color-bg) 84%, transparent) 100%)'
        }}
      >
        {/* TOP NAVIGATION & PURSE STRIP */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-6 pt-4 pb-2.5 select-none">
          <div className="flex items-center gap-1.5">
            {([
              { id: 'buy' as const, label: 'Counter', count: stockItems.length, icon: <Store className="h-3.5 w-3.5" /> },
              { id: 'sell' as const, label: 'Your Satchel', count: bag?.items.length ?? 0, icon: <ShoppingBag className="h-3.5 w-3.5" /> },
              { id: 'buyback' as const, label: 'Buyback', count: shopState?.buyback.length ?? 0, icon: <RotateCcw className="h-3.5 w-3.5" /> }
            ]).map((t) => {
              const active = tab === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id)
                    setSelectedKey(null)
                  }}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold backdrop-blur-md transition-all cursor-pointer',
                    active
                      ? 'bg-accent text-on-accent shadow-lg'
                      : 'bg-bg/55 text-dim hover:bg-bg/80 hover:text-ink'
                  )}
                >
                  {t.icon}
                  <span>{t.label}</span>
                  <span className={cn('font-data text-[10.5px]', active ? 'opacity-90' : 'text-faint')}>{t.count}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2.5">
            {/* Party Purse Portraits when multiple companions */}
            {partyTokens.length > 1 && (
              <div className="flex items-center gap-1">
                {partyTokens.map((p) => {
                  const active = p.visitor.sheet === buyerToken?.visitor.sheet
                  const name = showName(p.visitor.name)
                  return (
                    <button
                      key={p.visitor.sheet}
                      type="button"
                      onClick={() => setBuyerSheet(p.visitor.sheet)}
                      title={`Shop as ${name}`}
                      className={cn(
                        'h-7 w-7 overflow-hidden rounded-full bg-bg/70 transition-all cursor-pointer',
                        active ? 'scale-105 ring-2 ring-accent' : 'ring-1 ring-line/40 opacity-70 hover:opacity-100'
                      )}
                    >
                      {p.visitor.image ? (
                        <AssetMedia id={p.visitor.image} className="h-full w-full object-cover object-top" />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-[9.5px] font-bold text-ink">
                          {name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Gold Purse & Slim Weight Readout */}
            <div className="flex items-center gap-3 rounded-full bg-bg/65 px-3.5 py-1.5 backdrop-blur-md">
              <span className="inline-flex items-center gap-1.5 font-data text-[13px] font-extrabold text-accent">
                <Coins className="h-3.5 w-3.5" />
                <span>{bag?.gold ?? 0} GP</span>
              </span>
              <span className="h-3.5 w-px bg-line/40" />
              <span
                title={`Carry Weight: ${Math.round(carriedWeight * 10) / 10} / ${maxCarry} lb`}
                className={cn(
                  'inline-flex items-center gap-1 font-data text-[11px] font-semibold',
                  weightPct >= 95 ? 'text-alert' : 'text-dim'
                )}
              >
                <Weight className="h-3 w-3 text-tint-cyan" />
                <span>
                  {Math.round(carriedWeight * 10) / 10}/{maxCarry}
                </span>
              </span>
            </div>

            {clockLabel && (
              <span className="hidden xl:inline font-data text-[10.5px] text-faint">{clockLabel}</span>
            )}

            {canPaintShopBackdrop && (
              <button
                type="button"
                onClick={handlePaintBackdrop}
                title="Generate or pick a painted shop interior backdrop"
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-bg/55 px-3 text-[11px] font-medium text-dim backdrop-blur-md transition-colors hover:bg-bg/85 hover:text-accent cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-accent" />
                <span className="hidden sm:inline">Shop Art</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              title="Leave shop (Esc)"
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-bg/65 px-3.5 text-[11px] font-semibold text-ink/90 backdrop-blur-md transition-colors hover:bg-bg/95 hover:text-accent cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Leave</span>
            </button>
          </div>
        </header>

        {/* QUIET FILTER BAR FOR COUNTER WARES */}
        {tab === 'buy' && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 px-6 pb-3">
            <div className="flex items-center gap-1">
              {(['all', 'gear', 'consumable', 'misc'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                    category === cat
                      ? 'bg-accent/18 text-accent'
                      : 'text-dim hover:bg-bg/45 hover:text-ink'
                  )}
                >
                  {cat === 'all' ? 'All' : cat === 'gear' ? 'Gear' : cat === 'consumable' ? 'Consumables' : 'Curios'}
                </button>
              ))}
            </div>

            <div className="relative min-w-[140px] flex-1 max-w-[260px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search counter…"
                className="h-7 w-full rounded-full bg-bg/50 pl-8 pr-3 text-[11.5px] text-ink placeholder:text-faint backdrop-blur-sm focus:bg-bg/75 focus:outline-none focus:ring-1 focus:ring-accent/55"
              />
            </div>

            <BrowsePick
              value={sortPrice}
              options={SORT_OPTIONS}
              placeholder="Sort"
              searchable={false}
              onChange={(v) => setSortPrice((v as 'none' | 'asc' | 'desc') || 'none')}
              className="h-7 w-36 text-[11px]"
              popoverClassName="w-48 p-1.5"
            />
          </div>
        )}

        {/* ILLUSTRATED PICTURE-FORWARD WARE GALLERY (NO SPREADSHEET ROWS!) */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4">
          {tab === 'buy' ? (
            loading ? (
              <div className="py-16 text-center font-body text-[14px] italic text-dim">Laying wares across the counter…</div>
            ) : stanceInfo.refused ? (
              <div className="py-16 text-center font-body text-[14px] text-alert">
                {merchantName} refuses to deal with your party while your factions are hostile.
              </div>
            ) : stockItems.length === 0 ? (
              <div className="py-16 text-center font-body text-[14px] italic text-faint">
                Nothing matching that on the counter right now.
              </div>
            ) : (
              <div
                className="grid gap-3.5"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(146px, 1fr))' }}
              >
                {stockItems.map((entry) => {
                  const { row, item, meta, price, compare } = entry
                  const tip = itemTip(item, undefined, catalog)
                  const gold = bag?.gold ?? 0
                  const canAfford = Boolean(bag && gold >= price)
                  const key = `buy:${row.itemId}`
                  const isSelected = focusedBuy?.row.itemId === row.itemId

                  return (
                    <div
                      key={key}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedKey(key)}
                      onDoubleClick={() => canAfford && void handleBuy(row.itemId, meta.label, 1)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedKey(key)
                        }
                      }}
                      onMouseEnter={(e) => {
                        showTip(e.currentTarget, tip.title, tip.body, 'top')
                        setHoveredWare({ label: meta.label, price, affordable: canAfford })
                      }}
                      onMouseLeave={() => {
                        hideTip('component')
                        setHoveredWare((cur) => (cur?.label === meta.label ? null : cur))
                      }}
                      className={cn(
                        'group/tile relative aspect-square overflow-hidden rounded-sm transition-all duration-200 cursor-pointer select-none',
                        isSelected
                          ? 'ring-2 ring-accent shadow-[0_12px_32px_color-mix(in_srgb,var(--color-accent)_28%,transparent)] scale-[1.02]'
                          : 'ring-1 ring-line/30 hover:ring-accent/70 hover:scale-[1.02]',
                        !canAfford && 'opacity-75'
                      )}
                    >
                      <GameArtTile
                        image={meta.image}
                        label={meta.label}
                        category="item"
                        size="fill"
                        className="!border-0 !ring-0"
                      />

                      {/* Quantity pip top-left */}
                      {row.qty > 1 && (
                        <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-bg/75 px-2 py-0.5 font-data text-[10px] font-bold text-ink backdrop-blur-sm">
                          ×{row.qty}
                        </span>
                      )}

                      {/* Subtle Gear badge */}
                      {compare && (
                        <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-tint-cyan/25 p-1 text-tint-cyan backdrop-blur-sm" style={row.qty > 1 ? { left: '3rem' } : undefined}>
                          <Shield className="h-3 w-3" />
                        </span>
                      )}

                      {/* 1-Click Paint / Pick Item Art button on hover */}
                      <button
                        type="button"
                        onClick={(e) => handlePaintItem(e, row.itemId, meta.label, meta.description, meta.image)}
                        title={`Generate or pick artwork for ${meta.label}`}
                        className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-bg/75 text-dim opacity-0 backdrop-blur-md transition-all group-hover/tile:opacity-100 hover:bg-bg hover:text-accent cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </button>

                      {/* Clean floating caption over bottom artwork gradient */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/80 to-transparent px-2.5 pb-2 pt-8">
                        <div className="truncate font-display text-[13.5px] font-semibold leading-tight text-ink drop-shadow">
                          {meta.label}
                        </div>
                        <div className="mt-0.5 flex items-center justify-between gap-1">
                          <span className={cn('font-data text-[12px] font-extrabold', canAfford ? 'text-accent' : 'text-alert/90')}>
                            {price} GP
                          </span>
                          {!canAfford && (
                            <span className="font-data text-[9.5px] text-dim">-{price - gold}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          ) : tab === 'sell' ? (
            !bag ? (
              <div className="py-16 text-center font-body text-[14px] italic text-faint">
                Active character has no satchel.
              </div>
            ) : bag.items.length === 0 ? (
              <div className="py-16 text-center font-body text-[14px] italic text-faint">
                Your satchel is empty.
              </div>
            ) : (
              <div
                className="grid gap-3.5"
                style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(146px, 1fr))' }}
              >
                {bag.items.map((item) => {
                  const meta = itemMeta(item, catalog)
                  const unitPrice = sellPrice(item, effectiveSellRate)
                  const tip = itemTip(item, undefined, catalog)
                  const key = `sell:${item.uid}`
                  const isSelected = focusedSell?.uid === item.uid

                  return (
                    <div
                      key={key}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedKey(key)}
                      onDoubleClick={() => effectiveSellRate > 0 && void handleSell(item.uid, meta.label, 1)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setSelectedKey(key)
                        }
                      }}
                      onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                      onMouseLeave={() => hideTip('component')}
                      className={cn(
                        'group/tile relative aspect-square overflow-hidden rounded-sm transition-all duration-200 cursor-pointer select-none',
                        isSelected
                          ? 'ring-2 ring-accent shadow-[0_12px_32px_color-mix(in_srgb,var(--color-accent)_28%,transparent)] scale-[1.02]'
                          : 'ring-1 ring-line/30 hover:ring-accent/70 hover:scale-[1.02]'
                      )}
                    >
                      <GameArtTile
                        image={meta.image}
                        label={meta.label}
                        category="item"
                        size="fill"
                        className="!border-0 !ring-0"
                      />

                      {item.count > 1 && (
                        <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-bg/75 px-2 py-0.5 font-data text-[10px] font-bold text-ink backdrop-blur-sm">
                          ×{item.count}
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={(e) => handlePaintItem(e, item.id, meta.label, meta.description, meta.image)}
                        title={`Generate or pick artwork for ${meta.label}`}
                        className="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-bg/75 text-dim opacity-0 backdrop-blur-md transition-all group-hover/tile:opacity-100 hover:bg-bg hover:text-accent cursor-pointer"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </button>

                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/80 to-transparent px-2.5 pb-2 pt-8">
                        <div className="truncate font-display text-[13.5px] font-semibold leading-tight text-ink drop-shadow">
                          {meta.label}
                        </div>
                        <span className="font-data text-[12px] font-extrabold text-accent">
                          +{unitPrice} GP
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          ) : (shopState?.buyback.length ?? 0) === 0 ? (
            <div className="py-16 text-center font-body text-[14px] italic text-faint">
              Items you sell during this visit rest on the counter for exact-price buyback.
            </div>
          ) : (
            <div
              className="grid gap-3.5"
              style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(146px, 1fr))' }}
            >
              {shopState!.buyback.map((entry) => {
                const tpl = catalog?.template(ITEM_TEMPLATES, entry.itemId)
                const img = typeof tpl?.image === 'string' ? tpl.image : ''
                const previewItem = tpl ? asItem(tpl) : null
                const tip = previewItem ? itemTip(previewItem, undefined, catalog) : null
                const key = `bb:${entry.uid}`
                const isSelected = focusedBuyback?.uid === entry.uid
                const canAfford = Boolean(bag && bag.gold >= entry.price)

                return (
                  <div
                    key={key}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedKey(key)}
                    onDoubleClick={() => canAfford && void handleBuyback(entry.uid, entry.label)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setSelectedKey(key)
                      }
                    }}
                    onMouseEnter={(e) => tip && showTip(e.currentTarget, tip.title, tip.body, 'top')}
                    onMouseLeave={() => hideTip('component')}
                    className={cn(
                      'relative aspect-square overflow-hidden rounded-sm transition-all duration-200 cursor-pointer select-none',
                      isSelected
                        ? 'ring-2 ring-accent shadow-xl scale-[1.02]'
                        : 'ring-1 ring-line/30 hover:ring-accent/70 hover:scale-[1.02]',
                      !canAfford && 'opacity-70'
                    )}
                  >
                    <GameArtTile image={img} label={entry.label} category="item" size="fill" className="!border-0 !ring-0" />
                    {entry.qty > 1 && (
                      <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-bg/75 px-2 py-0.5 font-data text-[10px] font-bold text-ink backdrop-blur-sm">
                        ×{entry.qty}
                      </span>
                    )}
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-bg via-bg/80 to-transparent px-2.5 pb-2 pt-8">
                      <div className="truncate font-display text-[13.5px] font-semibold leading-tight text-ink drop-shadow">
                        {entry.label}
                      </div>
                      <span className="font-data text-[12px] font-extrabold text-accent">{entry.price} GP</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* BOTTOM COUNTER VELVET SHOWCASE STRIP (FOCUSED ITEM DETAIL + 1-CLICK TRADE) */}
        <footer className="shrink-0 border-t border-line/25 bg-gradient-to-t from-bg/95 via-bg/80 to-bg/55 px-6 py-4 backdrop-blur-md">
          {focusedBuy ? (
            (() => {
              const { row, item, meta, price, compare } = focusedBuy
              const gold = bag?.gold ?? 0
              const canAfford1 = Boolean(bag && gold >= price)
              const canAfford5 = Boolean(bag && row.qty >= 5 && gold >= price * 5)
              const itemWeight = Number(item.params.weight || 0)
              const wouldEncumber = carriedWeight + itemWeight > maxCarry

              return (
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={(e) => handlePaintItem(e, row.itemId, meta.label, meta.description, meta.image)}
                    title="Click to generate or pick artwork for this item"
                    className="group/art relative h-[74px] w-[74px] shrink-0 overflow-hidden rounded-sm shadow-xl ring-1 ring-accent/40 cursor-pointer"
                  >
                    <GameArtTile image={meta.image} label={meta.label} category="item" size="fill" className="!border-0 !ring-0" />
                    <span className="absolute inset-0 flex items-center justify-center bg-bg/65 text-accent opacity-0 transition-opacity group-hover/art:opacity-100">
                      <Sparkles className="h-4 w-4" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h2 className="truncate font-display text-[20px] font-bold leading-tight text-ink">{meta.label}</h2>
                      <span className="font-data text-[11px] text-faint">In stock ×{row.qty}</span>
                      {itemWeight > 0 && (
                        <span className="inline-flex items-center gap-1 font-data text-[11px] text-dim">
                          <Scale className="h-3 w-3" />
                          {itemWeight} lb
                        </span>
                      )}
                      {compare && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-tint-cyan">
                          <Shield className="h-3 w-3" />
                          {compare.equippedName
                            ? `vs ${compare.equippedName}${compare.weightDelta ? ` (${compare.weightDelta > 0 ? `+${compare.weightDelta}` : compare.weightDelta} lb)` : ''}`
                            : `Fits ${compare.slotLabel}`}
                        </span>
                      )}
                      {wouldEncumber && <span className="text-[11px] font-semibold text-tint-amber-ink">· Heavy</span>}
                    </div>
                    <p className="mt-1 line-clamp-2 font-body text-[13px] leading-snug text-dim">
                      {meta.description || 'Laid out across the merchant counter.'}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={!canAfford1 || busy || stanceInfo.refused}
                      onClick={() => void handleBuy(row.itemId, meta.label, 1)}
                      className={cn(
                        'inline-flex h-10 items-center gap-2 rounded-full px-5 text-[12.5px] font-bold transition-all',
                        canAfford1 && !stanceInfo.refused
                          ? 'bg-accent text-on-accent shadow-lg hover:brightness-110 cursor-pointer'
                          : 'bg-bg/50 text-faint opacity-50 cursor-not-allowed'
                      )}
                    >
                      <span>{canAfford1 ? `Buy · ${price} GP` : `Need ${price - gold} GP`}</span>
                    </button>
                    {row.qty >= 5 && (
                      <button
                        type="button"
                        disabled={!canAfford5 || busy || stanceInfo.refused}
                        onClick={() => void handleBuy(row.itemId, meta.label, 5)}
                        className={cn(
                          'inline-flex h-10 items-center rounded-full px-3.5 font-data text-[11.5px] font-bold transition-all',
                          canAfford5 && !stanceInfo.refused
                            ? 'bg-bg/70 text-ink ring-1 ring-line/50 hover:ring-accent hover:text-accent cursor-pointer'
                            : 'bg-bg/40 text-faint opacity-45 cursor-not-allowed'
                        )}
                      >
                        ×5
                      </button>
                    )}
                  </div>
                </div>
              )
            })()
          ) : focusedSell ? (
            (() => {
              const meta = itemMeta(focusedSell, catalog)
              const unitPrice = sellPrice(focusedSell, effectiveSellRate)
              return (
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={(e) => handlePaintItem(e, focusedSell.id, meta.label, meta.description, meta.image)}
                    title="Click to generate or pick artwork for this item"
                    className="group/art relative h-[74px] w-[74px] shrink-0 overflow-hidden rounded-sm shadow-xl ring-1 ring-line/40 cursor-pointer"
                  >
                    <GameArtTile image={meta.image} label={meta.label} category="item" size="fill" className="!border-0 !ring-0" />
                    <span className="absolute inset-0 flex items-center justify-center bg-bg/65 text-accent opacity-0 transition-opacity group-hover/art:opacity-100">
                      <Sparkles className="h-4 w-4" />
                    </span>
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h2 className="truncate font-display text-[20px] font-bold leading-tight text-ink">{meta.label}</h2>
                      <span className="font-data text-[11px] text-faint">Carried ×{focusedSell.count}</span>
                      <span className="font-data text-[11px] text-dim">{Number(focusedSell.params.weight || 0)} lb</span>
                    </div>
                    <p className="mt-1 line-clamp-2 font-body text-[13px] leading-snug text-dim">
                      {meta.description || 'Carried in your travel satchel.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={effectiveSellRate <= 0 || busy}
                    onClick={() => void handleSell(focusedSell.uid, meta.label, 1)}
                    className={cn(
                      'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-5 text-[12.5px] font-bold transition-all',
                      effectiveSellRate > 0
                        ? 'bg-accent text-on-accent shadow-lg hover:brightness-110 cursor-pointer'
                        : 'bg-bg/50 text-faint opacity-50 cursor-not-allowed'
                    )}
                  >
                    <span>Sell One · +{unitPrice} GP</span>
                  </button>
                </div>
              )
            })()
          ) : focusedBuyback ? (
            (() => {
              const tpl = catalog?.template(ITEM_TEMPLATES, focusedBuyback.itemId)
              const img = typeof tpl?.image === 'string' ? tpl.image : ''
              const desc = typeof tpl?.description === 'string' ? tpl.description : ''
              const canAfford = Boolean(bag && bag.gold >= focusedBuyback.price)
              return (
                <div className="flex flex-wrap items-center gap-4">
                  <div className="h-[74px] w-[74px] shrink-0 overflow-hidden rounded-sm shadow-xl ring-1 ring-line/40">
                    <GameArtTile image={img} label={focusedBuyback.label} category="item" size="fill" className="!border-0 !ring-0" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-display text-[20px] font-bold leading-tight text-ink">
                      {focusedBuyback.label}
                    </h2>
                    <p className="mt-1 line-clamp-2 font-body text-[13px] leading-snug text-dim">
                      {desc || `Sold earlier this visit (×${focusedBuyback.qty}).`}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford || busy}
                    onClick={() => void handleBuyback(focusedBuyback.uid, focusedBuyback.label)}
                    className={cn(
                      'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-5 text-[12.5px] font-bold transition-all',
                      canAfford
                        ? 'bg-accent text-on-accent shadow-lg hover:brightness-110 cursor-pointer'
                        : 'bg-bg/50 text-faint opacity-50 cursor-not-allowed'
                    )}
                  >
                    <span>Buy Back · {focusedBuyback.price} GP</span>
                  </button>
                </div>
              )
            })()
          ) : (
            <div className="py-3 text-center font-body text-[13px] italic text-faint">
              Select any piece on the counter to examine it closely.
            </div>
          )}
        </footer>
      </main>
    </div>
  )
}
