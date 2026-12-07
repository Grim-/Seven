import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Lock,
  Minus,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Swords,
  Trash2,
  Unlock,
  X
} from 'lucide-react'
import {
  Equipment,
  Inventory,
  Item,
  usableAbilities,
  type Ability
} from '@shared/game/components'
import { GameEntity, type Catalog } from '@shared/game/core'
import type { PlaceVisitor } from '@shared/maps'
import { cn } from '../../../lib/cn'
import { GameArtTile } from '../../../game/ui'
import { useViewPlace } from '../../../lib/viewPlace'
import { useLatest } from '../../../game/react/useLatest'
import { isTypingTarget } from '../../../store/keybinds'
import { toast } from '../../../store/toasts'
import { noteFailure } from '../../../store/problems'
import { CanvasDockBar, type ToolbarDock } from '../../canvasEditor'
import { openMenu, type MenuItem } from '../../ui'
import { hideTip, showTip } from '../../ui/TooltipHost'
import { useGameAct } from '../screens/useGameAct'
import { abilityMeta, itemMeta } from '../screens/gameMeta'
import { abilityTip, itemName, itemTip } from '../screens/itemTip'
import { useGameplaySettings } from '../settings/gameplaySettingsStore'
import {
  abilityBlockReason,
  canSpendTurnCost,
  runAbilityUse,
  runItemUse
} from '../state/combatGate'
import { useGameState } from '../state/gameStateStore'
import { useTargeting } from '../targeting/targetingStore'
import {
  ACTION_BAR_PAGES,
  ACTION_DRAG_MIME,
  ACTION_SLOT_SWAP_MIME,
  DEFAULT_TOTAL_SLOTS,
  PAGE_SLOT_STRIDE,
  clearActionSlot,
  clearAllActionSlots,
  fillActionSlots,
  setActionSlot,
  setCompactDragGhost,
  swapActionSlots,
  useActionSlots,
  type ActionDragPayload,
  type ActionSlotDef
} from './actionSlots'

export type ActionBarSlotSize = 'compact' | 'standard' | 'large'
export type ActionBarSectionKey = 'common' | 'abilities' | 'items'
export type ActionBarFilter = 'all' | ActionBarSectionKey

export interface ActionBarConfig {
  rows: 1 | 2 | 3 | 4
  /** Column split across the 3 resizable sections: [Common, Abilities, Items]. */
  sectionCols: [number, number, number]
  slotSize: ActionBarSlotSize
  showHotkeys: boolean
  slotsLocked: boolean
  page: number
}

const DEFAULT_CONFIG: ActionBarConfig = {
  rows: 2,
  sectionCols: [2, 8, 2],
  slotSize: 'standard',
  showHotkeys: true,
  slotsLocked: false,
  page: 1
}

const SLOT_PX: Record<ActionBarSlotSize, number> = {
  compact: 38,
  standard: 44,
  large: 50
}

// Per-page slot index offsets (within each 48-slot page):
// Abilities start at +0 (so existing bindings 0..23 stay right in Abilities on Page 1!)
// Items start at +32 (matching legacy TacticalActionDeck offset!)
// Common starts at +40 (8 dedicated slots per page)
const SECTION_OFFSETS: Record<ActionBarSectionKey, { offset: number; cap: number }> = {
  abilities: { offset: 0, cap: 32 },
  items: { offset: 32, cap: 8 },
  common: { offset: 40, cap: 8 }
}

function slotIndexFor(page: number, section: ActionBarSectionKey, localIndex: number): number {
  const base = (Math.max(1, Math.min(ACTION_BAR_PAGES, page)) - 1) * PAGE_SLOT_STRIDE
  const sec = SECTION_OFFSETS[section]
  return base + sec.offset + Math.min(localIndex, sec.cap - 1)
}

function targetModeTag(ability: Ability): string | null {
  const spec = ability.targeting()
  if (spec.mode === 'self') return 'SELF'
  if (spec.mode === 'cleave') return `CLV`
  if (spec.mode === 'multi') return spec.allowRepeat ? `×${spec.count}` : `${spec.count}T`
  if (spec.mode === 'group') return spec.side === 'ally' ? 'ALLY' : 'ALL'
  return null
}

function costShort(cost: string): string {
  if (cost === 'bonus') return 'BON'
  if (cost === 'free') return 'FREE'
  return 'ACT'
}

function cleanConfig(raw: Partial<ActionBarConfig> | undefined, base: ActionBarConfig): ActionBarConfig {
  const merged = { ...base, ...raw }
  const rows = ([1, 2, 3, 4].includes(merged.rows) ? merged.rows : base.rows) as 1 | 2 | 3 | 4
  const colsRaw = Array.isArray(merged.sectionCols) && merged.sectionCols.length === 3 ? merged.sectionCols : base.sectionCols
  const sectionCols: [number, number, number] = [
    Math.max(1, Math.min(6, Math.round(Number(colsRaw[0]) || 2))),
    Math.max(2, Math.min(12, Math.round(Number(colsRaw[1]) || 8))),
    Math.max(1, Math.min(6, Math.round(Number(colsRaw[2]) || 2)))
  ]
  const slotSize: ActionBarSlotSize =
    merged.slotSize === 'compact' || merged.slotSize === 'large' ? merged.slotSize : 'standard'
  const page = Math.max(1, Math.min(ACTION_BAR_PAGES, Math.round(Number(merged.page) || 1)))
  return {
    rows,
    sectionCols,
    slotSize,
    showHotkeys: merged.showHotkeys !== false,
    slotsLocked: Boolean(merged.slotsLocked),
    page
  }
}

export interface CanvasActionBarProps {
  barId: string
  visitor: PlaceVisitor | null
  catalog: Catalog | null
  defaultDock?: ToolbarDock
  defaultConfig?: Partial<ActionBarConfig>
  disabled?: boolean
  disabledHint?: string
  onTriggerAbility?: (ability: Ability) => void
  onTriggerItem?: (item: Item) => void
  leading?: ReactNode
  trailing?: ReactNode
  className?: string
}

/**
 * Fixed-size square CRPG Action Bar built on `CanvasDockBar`:
 * - Strictly uniform fixed square slots (38 / 44 / 50 px) — NEVER stretches horizontally
 * - 4 independent Pages (`▲ / ▼` pager, scroll wheel, Shift+1..4)
 * - 3 Resizable Sections (`Common | Abilities | Items`) with live draggable column dividers
 * - Row stepper (`1R–4R`), Slot Lock, Bar Position Lock, Dock Top/Bottom/Left/Right/Free
 */
export function CanvasActionBar({
  barId,
  visitor,
  catalog,
  defaultDock = 'bottom',
  defaultConfig,
  disabled = false,
  disabledHint,
  onTriggerAbility,
  onTriggerItem,
  leading,
  trailing,
  className
}: CanvasActionBarProps) {
  const baseConfig = cleanConfig(defaultConfig, DEFAULT_CONFIG)
  const [savedConfig, setSavedConfig] = useViewPlace<ActionBarConfig>(`canvasActionBar.v2.${barId}`, baseConfig)
  const config = cleanConfig(savedConfig, baseConfig)
  const updateConfig = (patch: Partial<ActionBarConfig>) => setSavedConfig(cleanConfig({ ...config, ...patch }, baseConfig))

  const [popover, setPopover] = useState<{ kind: 'config' } | { kind: 'assign'; slotIndex: number; section: ActionBarSectionKey } | null>(null)
  const [filter, setFilter] = useState<ActionBarFilter>('all')
  const [search, setSearch] = useState('')
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const [activeDivider, setActiveDivider] = useState<0 | 1 | null>(null)

  const world = useGameState((s) => s.world)
  const battle = useGameState((s) => s.battle)
  const targeting = useTargeting((s) => s.session)

  const sheet = visitor?.sheet ?? ''
  const hasGame = Boolean(visitor?.game && catalog)
  const { shown, act } = useGameAct(
    sheet,
    visitor?.game ?? (null as unknown as NonNullable<PlaceVisitor['game']>),
    catalog ?? (null as unknown as Catalog)
  )

  const entity = useMemo(() => {
    if (!hasGame || !shown || !catalog) return null
    return GameEntity.fromRecord(shown, catalog)
  }, [hasGame, shown, catalog])

  const abilities = useMemo(() => (entity ? usableAbilities(entity) : []), [entity])
  const items = useMemo(() => {
    if (!entity) return []
    const bag = entity.comp(Inventory)?.items ?? []
    const worn = entity.comp(Equipment)?.comps.filter((c): c is Item => c instanceof Item) ?? []
    return [...bag, ...worn].filter((i) => i.usable())
  }, [entity])

  const slots = useActionSlots(sheet || null, abilities, DEFAULT_TOTAL_SLOTS)

  const fireSlot = (slot: ActionSlotDef | null) => {
    if (!slot || disabled || !sheet) return
    if (slot.kind === 'ability') {
      const a = abilities.find((x) => x.uid === slot.uid || x.id === slot.id)
      if (!a) {
        toast.info('Unavailable', `${slot.label} is not currently available on this character.`)
        return
      }
      if (onTriggerAbility) {
        onTriggerAbility(a)
        return
      }
      runAbilityUse({ sheet, entity, ability: a, world, battle, act })
      return
    }
    const found = items.find((i) => i.uid === slot.uid || i.id === slot.id)
    if (!found) {
      toast.info('Unavailable', `${slot.label} is no longer in inventory.`)
      return
    }
    if (onTriggerItem) {
      onTriggerItem(found)
      return
    }
    runItemUse({ sheet, item: found, label: itemName(found, catalog), world, battle, act })
  }

  const latest = useLatest({ slots, fireSlot, disabled, config, updateConfig })

  // Hotkeys 1–9 fire Abilities section slots on the active page; Shift+1..4 switches page
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e)) return
      if (e.shiftKey && /^Digit[1-4]$/.test(e.code)) {
        const nextPage = Number(e.code.slice(5))
        if (nextPage >= 1 && nextPage <= ACTION_BAR_PAGES) {
          e.preventDefault()
          latest.current.updateConfig({ page: nextPage })
        }
        return
      }
      if (e.shiftKey || latest.current.disabled) return
      const kb = useGameplaySettings.getState().settings.keybinds
      for (let i = 1; i <= 9; i++) {
        const code = kb[`slot${i}`]?.code ?? `Digit${i}`
        if (e.code === code) {
          const idx = slotIndexFor(latest.current.config.page, 'abilities', i - 1)
          const slot = latest.current.slots[idx]
          if (slot) {
            e.preventDefault()
            latest.current.fireSlot(slot)
          }
          break
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [latest])

  const changePage = (delta: number) => {
    const next = ((config.page - 1 + delta + ACTION_BAR_PAGES) % ACTION_BAR_PAGES) + 1
    updateConfig({ page: next })
  }

  const changeRows = (delta: number) => {
    const next = Math.max(1, Math.min(4, config.rows + delta)) as 1 | 2 | 3 | 4
    updateConfig({ rows: next })
  }

  const startDividerDrag = (dividerIdx: 0 | 1) => (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const startX = e.clientX
    const startCols: [number, number, number] = [...config.sectionCols]
    const step = SLOT_PX[config.slotSize] + 3
    setActiveDivider(dividerIdx)

    const onMove = (ev: PointerEvent) => {
      const delta = Math.round((ev.clientX - startX) / step)
      const leftIdx = dividerIdx
      const rightIdx = dividerIdx + 1
      const minLeft = leftIdx === 1 ? 2 : 1
      const minRight = rightIdx === 1 ? 2 : 1
      const sum = startCols[leftIdx] + startCols[rightIdx]
      const nextLeft = Math.max(minLeft, Math.min(sum - minRight, startCols[leftIdx] + delta))
      const nextRight = sum - nextLeft
      const next: [number, number, number] = [...startCols]
      next[leftIdx] = nextLeft
      next[rightIdx] = nextRight
      updateConfig({ sectionCols: next })
    }

    const onUp = () => {
      setActiveDivider(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const autoFill = () => {
    if (!sheet) return
    const next = Array.from({ length: DEFAULT_TOTAL_SLOTS }, () => null as ActionSlotDef | null)
    abilities.slice(0, 32).forEach((a, i) => {
      next[slotIndexFor(1, 'abilities', i)] = {
        kind: 'ability',
        uid: a.uid,
        id: a.id,
        label: abilityMeta(a, catalog).label
      }
    })
    items.slice(0, 8).forEach((item, i) => {
      next[slotIndexFor(1, 'items', i)] = {
        kind: 'item',
        uid: item.uid,
        id: item.id,
        label: itemMeta(item, catalog).label
      }
    })
    // Fill directly via fillActionSlots for page 1 + setActionSlot for items
    fillActionSlots(
      sheet,
      abilities.map((a) => ({ kind: 'ability', uid: a.uid, id: a.id, label: abilityMeta(a, catalog).label })),
      DEFAULT_TOTAL_SLOTS
    )
    items.slice(0, 8).forEach((item, i) => {
      setActionSlot(
        sheet,
        slotIndexFor(1, 'items', i),
        { kind: 'item', uid: item.uid, id: item.id, label: itemMeta(item, catalog).label },
        DEFAULT_TOTAL_SLOTS
      )
    })
    toast.success('Action Bar Filled', `Bound ${abilities.length} abilities & ${Math.min(8, items.length)} items on Page 1.`)
  }

  const handleSlotMenu = (e: MouseEvent, slotIndex: number, section: ActionBarSectionKey, slot: ActionSlotDef | null) => {
    e.preventDefault()
    e.stopPropagation()
    if (!sheet) return
    const menuItems: MenuItem[] = [
      {
        label: slot ? 'Change Slot Binding…' : 'Assign Ability / Item…',
        icon: <Plus className="h-3.5 w-3.5" />,
        onSelect: () => {
          setSearch('')
          setPopover({ kind: 'assign', slotIndex, section })
        }
      },
      ...(slot
        ? [
            {
              label: 'Clear Slot',
              icon: <Trash2 className="h-3.5 w-3.5" />,
              danger: true,
              onSelect: () => clearActionSlot(sheet, slotIndex, DEFAULT_TOTAL_SLOTS)
            }
          ]
        : []),
      { separator: true, label: '' },
      {
        label: 'Configure Action Bar…',
        icon: <Settings2 className="h-3.5 w-3.5" />,
        onSelect: () => setPopover({ kind: 'config' })
      }
    ]
    openMenu(e, slot ? slot.label : `Page ${config.page} Slot`, menuItems)
  }

  const handleDragStart = (e: React.DragEvent, slotIndex: number, slot: ActionSlotDef) => {
    if (config.slotsLocked) {
      e.preventDefault()
      return
    }
    hideTip('component')
    e.dataTransfer.setData(ACTION_SLOT_SWAP_MIME, JSON.stringify({ index: slotIndex }))
    e.dataTransfer.effectAllowed = 'move'
    setCompactDragGhost(e, slot.label)
  }

  const handleDragOver = (e: React.DragEvent, slotIndex: number) => {
    if (config.slotsLocked) return
    if (
      e.dataTransfer.types.includes(ACTION_DRAG_MIME) ||
      e.dataTransfer.types.includes(ACTION_SLOT_SWAP_MIME)
    ) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'move'
      setOverIndex(slotIndex)
    }
  }

  const handleDrop = (e: React.DragEvent, slotIndex: number) => {
    e.preventDefault()
    setOverIndex(null)
    if (!sheet || config.slotsLocked) return

    const swapRaw = e.dataTransfer.getData(ACTION_SLOT_SWAP_MIME)
    if (swapRaw) {
      try {
        const parsed = JSON.parse(swapRaw) as { index?: unknown }
        if (typeof parsed.index === 'number' && parsed.index !== slotIndex) {
          swapActionSlots(sheet, parsed.index, slotIndex, DEFAULT_TOTAL_SLOTS)
          return
        }
      } catch (err) {
        noteFailure('play', 'Could not swap action slots')(err)
      }
    }

    const actionRaw = e.dataTransfer.getData(ACTION_DRAG_MIME)
    if (actionRaw) {
      try {
        const payload = JSON.parse(actionRaw) as ActionDragPayload
        setActionSlot(
          sheet,
          slotIndex,
          { kind: payload.kind, uid: payload.uid, id: payload.id, label: payload.label },
          DEFAULT_TOTAL_SLOTS
        )
        toast.info('Slot Bound', `${payload.label} bound on Page ${config.page}`)
      } catch (err) {
        noteFailure('play', 'Could not drop onto action slot')(err)
      }
    }
  }

  if (!visitor) return null

  const slotPx = SLOT_PX[config.slotSize]
  const q = search.trim().toLowerCase()
  const filteredAbilities = abilities.filter((a) => {
    const m = abilityMeta(a, catalog)
    return !q || m.label.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || a.id.toLowerCase().includes(q)
  })
  const filteredItems = items.filter((i) => {
    const m = itemMeta(i, catalog)
    return !q || m.label.toLowerCase().includes(q) || m.description.toLowerCase().includes(q) || i.id.toLowerCase().includes(q)
  })

  const barMenuItems: MenuItem[] = [
    {
      label: 'Configure Sections & Rows…',
      icon: <Settings2 className="h-3.5 w-3.5" />,
      onSelect: () => setPopover({ kind: 'config' })
    },
    {
      label: config.slotsLocked ? 'Unlock Slot Dragging' : 'Lock Slot Dragging',
      icon: config.slotsLocked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />,
      onSelect: () => updateConfig({ slotsLocked: !config.slotsLocked })
    },
    {
      label: 'Auto-Fill Page 1 from Character',
      icon: <Sparkles className="h-3.5 w-3.5" />,
      onSelect: autoFill
    },
    {
      label: 'Clear All Slots',
      icon: <Trash2 className="h-3.5 w-3.5" />,
      danger: true,
      onSelect: () => sheet && clearAllActionSlots(sheet, DEFAULT_TOTAL_SLOTS)
    }
  ]

  const renderSlotCell = (section: ActionBarSectionKey, localIdx: number, hotkeyNum: number | null) => {
    const slotIndex = slotIndexFor(config.page, section, localIdx)
    const slot = slots[slotIndex]
    const isOver = overIndex === slotIndex
    const dimmed = filter !== 'all' && filter !== section

    if (!slot) {
      return (
        <button
          key={`${section}-${localIdx}`}
          type="button"
          style={{ width: slotPx, height: slotPx }}
          onClick={() => {
            setSearch('')
            setPopover({ kind: 'assign', slotIndex, section })
          }}
          onContextMenu={(e) => handleSlotMenu(e, slotIndex, section, null)}
          onDragOver={(e) => handleDragOver(e, slotIndex)}
          onDragLeave={() => setOverIndex((p) => (p === slotIndex ? null : p))}
          onDrop={(e) => handleDrop(e, slotIndex)}
          title={`Empty ${section} slot — click to assign or drag an ability/item here`}
          className={cn(
            'relative flex shrink-0 items-center justify-center border border-dashed transition-colors cursor-pointer',
            isOver
              ? 'border-accent bg-accent/20 text-accent'
              : 'border-line/30 tone-well-45 text-faint/40 hover:border-line-strong hover:text-dim',
            dimmed && 'opacity-25'
          )}
        >
          <Plus className="h-3 w-3" />
          {config.showHotkeys && hotkeyNum !== null && (
            <span className="pointer-events-none absolute left-1 top-0.5 font-data text-[8px] font-bold text-faint/55 leading-none">
              {hotkeyNum}
            </span>
          )}
        </button>
      )
    }

    const ability = slot.kind === 'ability' ? abilities.find((a) => a.uid === slot.uid || a.id === slot.id) : null
    const item = slot.kind === 'item' ? items.find((i) => i.uid === slot.uid || i.id === slot.id) : null
    const missing = !ability && !item
    const cost = ability ? String(ability.params.action || 'action') : item ? String(item.params.action || 'action') : 'action'
    const blockReason = missing
      ? 'Not currently available on this character.'
      : disabled
        ? (disabledHint ?? 'Cannot act right now.')
        : ability
          ? abilityBlockReason({ battle, sheet, entity, ability, catalog })
          : !canSpendTurnCost(battle, sheet, cost)
            ? `${cost === 'bonus' ? 'Bonus action' : 'Action'} already used this turn`
            : null
    const affordable = !blockReason
    const isAiming = Boolean(
      (ability && targeting?.kind !== 'item' && targeting?.abilityUid === ability.uid) ||
        (item && targeting?.kind === 'item' && targeting?.abilityUid === item.uid)
    )
    const aMeta = ability ? abilityMeta(ability, catalog) : null
    const iMeta = item ? itemMeta(item, catalog) : null
    const artImage = aMeta?.image ?? iMeta?.image ?? ''
    const modeTag = ability ? targetModeTag(ability) : null
    const labelText = aMeta?.label ?? iMeta?.label ?? slot.label
    const baseTip = ability
      ? abilityTip(ability, catalog)
      : item
        ? itemTip(item, undefined, catalog)
        : { title: slot.label, body: <span className="text-[11px] text-faint">Not currently available on this character.</span> }
    const tip = blockReason
      ? {
          title: baseTip.title,
          body: (
            <div className="flex flex-col gap-1.5">
              <div className="border border-alert/50 bg-alert/10 px-2 py-1 text-[10.5px] font-semibold text-alert">
                {blockReason}
              </div>
              {baseTip.body}
            </div>
          )
        }
      : baseTip

    return (
      <button
        key={`${section}-${localIdx}`}
        type="button"
        aria-disabled={!affordable}
        style={{ width: slotPx, height: slotPx }}
        draggable={!config.slotsLocked}
        onDragStart={(e) => handleDragStart(e, slotIndex, slot)}
        onDragOver={(e) => handleDragOver(e, slotIndex)}
        onDragLeave={() => setOverIndex((p) => (p === slotIndex ? null : p))}
        onDrop={(e) => handleDrop(e, slotIndex)}
        onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
        onMouseLeave={() => hideTip('component')}
        onClick={() => {
          hideTip('component')
          if (!affordable) return
          fireSlot(slot)
        }}
        onContextMenu={(e) => {
          hideTip('component')
          handleSlotMenu(e, slotIndex, section, slot)
        }}
        className={cn(
          'relative flex shrink-0 items-center justify-center overflow-hidden border p-0 transition-colors',
          isOver && 'ring-2 ring-accent',
          dimmed && 'opacity-25',
          isAiming
            ? 'border-accent bg-accent/25 ring-1 ring-accent cursor-pointer'
            : affordable
              ? 'border-line/60 tone-well-80 hover:border-accent cursor-pointer'
              : 'border-line/30 tone-well-40 opacity-40 grayscale-[35%] cursor-not-allowed'
        )}
      >
        <GameArtTile
          image={artImage}
          label={labelText}
          category={ability ? 'ability' : 'item'}
          size={config.slotSize === 'compact' ? 'sm' : config.slotSize === 'large' ? 'md' : 'sm'}
          hotkey={config.showHotkeys && hotkeyNum !== null ? hotkeyNum : undefined}
          badge={modeTag ?? (ability ? costShort(cost) : null)}
          count={item ? item.count : undefined}
          selected={isAiming}
          className="h-full w-full border-0"
        />
      </button>
    )
  }

  const dropdownContent =
    popover?.kind === 'config' ? (
      <div className="flex w-[320px] flex-col gap-3 p-3 font-ui text-[11px]">
        <div className="flex items-center justify-between border-b border-line/40 pb-1.5">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">ACTION BAR CONFIG</span>
          <button type="button" onClick={() => setPopover(null)} className="text-dim hover:text-ink cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-dim">Rows</span>
          <div className="flex gap-1">
            {([1, 2, 3, 4] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => updateConfig({ rows: r })}
                className={cn(
                  'h-6 w-8 border font-data text-[10.5px] font-bold cursor-pointer',
                  config.rows === r ? 'border-accent bg-accent/20 text-accent' : 'border-line/50 tone-well-80 text-dim hover:text-ink'
                )}
              >
                {r}R
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-dim">Square slot size</span>
          <div className="flex gap-1">
            {(
              [
                { id: 'compact', label: '38px' },
                { id: 'standard', label: '44px' },
                { id: 'large', label: '50px' }
              ] as const
            ).map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => updateConfig({ slotSize: sz.id })}
                className={cn(
                  'h-6 border px-2 font-data text-[10px] font-bold cursor-pointer',
                  config.slotSize === sz.id ? 'border-accent bg-accent/20 text-accent' : 'border-line/50 tone-well-80 text-dim hover:text-ink'
                )}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
          <span className="font-label text-[9.5px] font-bold caps-5 text-faint">
            Section Columns (or drag dividers directly on the bar)
          </span>
          {(
            [
              { idx: 0, label: 'Common', min: 1, max: 6 },
              { idx: 1, label: 'Abilities', min: 2, max: 12 },
              { idx: 2, label: 'Items', min: 1, max: 6 }
            ] as const
          ).map((sec) => (
            <div key={sec.label} className="flex items-center justify-between">
              <span className="text-dim">{sec.label}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={config.sectionCols[sec.idx] <= sec.min}
                  onClick={() => {
                    const next: [number, number, number] = [...config.sectionCols]
                    next[sec.idx] = Math.max(sec.min, next[sec.idx] - 1)
                    updateConfig({ sectionCols: next })
                  }}
                  className="flex h-6 w-6 items-center justify-center border border-line/50 tone-well-80 text-dim hover:border-accent hover:text-ink disabled:opacity-35 cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="w-7 text-center font-data font-bold text-ink">{config.sectionCols[sec.idx]}</span>
                <button
                  type="button"
                  disabled={config.sectionCols[sec.idx] >= sec.max}
                  onClick={() => {
                    const next: [number, number, number] = [...config.sectionCols]
                    next[sec.idx] = Math.min(sec.max, next[sec.idx] + 1)
                    updateConfig({ sectionCols: next })
                  }}
                  className="flex h-6 w-6 items-center justify-center border border-line/50 tone-well-80 text-dim hover:border-accent hover:text-ink disabled:opacity-35 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1.5 border-t border-line/35 pt-2">
          {(
            [
              { key: 'showHotkeys', label: 'Show 1–9 keys' },
              { key: 'slotsLocked', label: 'Lock slot drag' }
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => updateConfig({ [t.key]: !config[t.key] })}
              className={cn(
                'flex items-center justify-between border px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer',
                config[t.key] ? 'border-accent/60 bg-accent/15 text-ink' : 'border-line/40 tone-well-70 text-dim hover:text-ink'
              )}
            >
              <span>{t.label}</span>
              <span className={cn('h-2 w-2', config[t.key] ? 'bg-accent' : 'bg-line')} />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 border-t border-line/35 pt-2">
          <button
            type="button"
            onClick={() => {
              autoFill()
              setPopover(null)
            }}
            className="flex flex-1 items-center justify-center gap-1 border border-accent/60 bg-accent/15 py-1 text-[10px] font-bold text-accent hover:bg-accent/25 cursor-pointer"
          >
            <Sparkles className="h-3 w-3" />
            <span>Auto-Fill Page 1</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (sheet) clearAllActionSlots(sheet, DEFAULT_TOTAL_SLOTS)
              setPopover(null)
            }}
            className="flex items-center justify-center gap-1 border border-line/50 tone-well-80 px-2.5 py-1 text-[10px] font-bold text-dim hover:border-alert hover:text-alert cursor-pointer"
          >
            <Trash2 className="h-3 w-3" />
            <span>Clear</span>
          </button>
        </div>
      </div>
    ) : popover?.kind === 'assign' ? (
      <div className="flex max-h-[340px] w-[320px] flex-col gap-2 p-3 font-ui text-[11px]">
        <div className="flex items-center justify-between border-b border-line/40 pb-1.5">
          <span className="font-label text-[10px] font-bold caps-8 text-accent">
            ASSIGN {popover.section.toUpperCase()} SLOT · PAGE {config.page}
          </span>
          <button type="button" onClick={() => setPopover(null)} className="text-dim hover:text-ink cursor-pointer">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 border border-line/50 tone-well-85 px-2 py-1">
          <Search className="h-3.5 w-3.5 text-faint" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter abilities or items…"
            autoFocus
            className="w-full bg-transparent text-[11px] text-ink outline-none placeholder:text-faint"
          />
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
          {filteredAbilities.length > 0 && (
            <>
              <span className="px-1 pt-0.5 font-label text-[9px] font-bold caps-8 text-faint">ABILITIES</span>
              {filteredAbilities.map((a) => {
                const m = abilityMeta(a, catalog)
                const tag = targetModeTag(a)
                return (
                  <button
                    key={a.uid}
                    type="button"
                    onClick={() => {
                      if (!sheet) return
                      setActionSlot(
                        sheet,
                        popover.slotIndex,
                        { kind: 'ability', uid: a.uid, id: a.id, label: m.label },
                        DEFAULT_TOTAL_SLOTS
                      )
                      setPopover(null)
                    }}
                    className="flex items-center gap-2 border border-line/40 tone-well-70 px-2 py-1.5 text-left hover:border-accent hover:bg-accent/10 cursor-pointer"
                  >
                    <GameArtTile image={m.image} label={m.label} category="ability" size="xs" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold text-ink">{m.label}</span>
                      {m.description && <span className="truncate text-[10px] text-faint">{m.description}</span>}
                    </div>
                    {tag && (
                      <span className="border border-line/50 tone-panel-90 px-1 text-[8.5px] font-bold text-dim">
                        {tag}
                      </span>
                    )}
                    <span className="text-[8.5px] font-bold text-faint">
                      {costShort(String(a.params.action || 'action'))}
                    </span>
                  </button>
                )
              })}
            </>
          )}

          {filteredItems.length > 0 && (
            <>
              <span className="px-1 pt-1 font-label text-[9px] font-bold caps-8 text-faint">ITEMS</span>
              {filteredItems.map((i) => {
                const m = itemMeta(i, catalog)
                return (
                  <button
                    key={i.uid}
                    type="button"
                    onClick={() => {
                      if (!sheet) return
                      setActionSlot(
                        sheet,
                        popover.slotIndex,
                        { kind: 'item', uid: i.uid, id: i.id, label: m.label },
                        DEFAULT_TOTAL_SLOTS
                      )
                      setPopover(null)
                    }}
                    className="flex items-center gap-2 border border-line/40 tone-well-70 px-2 py-1.5 text-left hover:border-accent hover:bg-accent/10 cursor-pointer"
                  >
                    <GameArtTile image={m.image} label={m.label} category="item" size="xs" count={i.count} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold text-ink">{m.label}</span>
                      {m.description && <span className="truncate text-[10px] text-faint">{m.description}</span>}
                    </div>
                    <span className="font-data text-[9.5px] text-faint">×{i.count}</span>
                  </button>
                )
              })}
            </>
          )}

          {filteredAbilities.length === 0 && filteredItems.length === 0 && (
            <div className="py-4 text-center text-[11px] text-faint">
              No matching abilities or items on this character.
            </div>
          )}
        </div>
      </div>
    ) : null

  const [commonCols, abilityCols, itemCols] = config.sectionCols
  const commonCount = Math.min(SECTION_OFFSETS.common.cap, commonCols * config.rows)
  const abilityCount = Math.min(SECTION_OFFSETS.abilities.cap, abilityCols * config.rows)
  const itemCount = Math.min(SECTION_OFFSETS.items.cap, itemCols * config.rows)
  const wheelBoxRef = useRef<HTMLDivElement>(null)
  const changePageRef = useRef(changePage)
  changePageRef.current = changePage

  useEffect(() => {
    const el = wheelBoxRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) >= 8) {
        e.preventDefault()
        changePageRef.current(e.deltaY > 0 ? 1 : -1)
      }
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  return (
    <CanvasDockBar
      storageKey={`canvasActionBar.pos.${barId}`}
      title="Action Bar"
      defaultDock={defaultDock}
      collapsedIcon={<Swords className="h-4 w-4" />}
      collapsedTitle="Action Bar — hover to expand · right-click to configure"
      extraMenuItems={barMenuItems}
      dropdown={dropdownContent}
      dropdownOpen={popover !== null}
      hideChrome
      className={cn('z-30', className)}
    >
      {({ layout, vertical, updateLayout }) => {
        const anyLocked = layout.locked || config.slotsLocked
        const toggleAllLock = () => {
          const next = !anyLocked
          updateLayout({ locked: next })
          updateConfig({ slotsLocked: next })
        }

        return (
        <div
          ref={wheelBoxRef}
          className="flex flex-col"
        >
          <div className={cn('flex items-stretch', vertical && 'flex-col')}>
            {leading && <div className="flex shrink-0 items-center p-1.5">{leading}</div>}

            {/* BAR PAGER (1..4) */}
            <div
              title="Switch Action Bar Page (▲ / ▼, mouse wheel, or Shift+1..4)"
              className={cn(
                'flex shrink-0 items-center justify-between tone-well-60 px-1 py-1',
                vertical ? 'flex-row border-b border-line/35' : 'w-6 flex-col border-r border-line/35'
              )}
            >
              <button
                type="button"
                onClick={() => changePage(-1)}
                className="flex h-4 w-4 items-center justify-center text-dim hover:text-accent cursor-pointer"
              >
                <ChevronUp className="h-3 w-3" />
              </button>
              <span className="font-data text-[10px] font-bold leading-none text-accent">{config.page}</span>
              <button
                type="button"
                onClick={() => changePage(1)}
                className="flex h-4 w-4 items-center justify-center text-dim hover:text-accent cursor-pointer"
              >
                <ChevronDown className="h-3 w-3" />
              </button>
            </div>

            {disabled && disabledHint ? (
              <div className="flex min-h-[44px] items-center px-3 text-[11px] text-dim">{disabledHint}</div>
            ) : (
              <div className={cn('flex items-stretch p-1.5', vertical && 'flex-col gap-1.5')}>
                {/* SECTION 1: COMMON */}
                <div
                  className="grid gap-[3px]"
                  style={{
                    gridTemplateColumns: `repeat(${vertical ? config.rows : commonCols}, ${slotPx}px)`
                  }}
                >
                  {Array.from({ length: commonCount }, (_, i) => renderSlotCell('common', i, null))}
                </div>

                {/* DRAGGABLE DIVIDER 1 */}
                {!vertical && (
                  <div
                    onPointerDown={startDividerDrag(0)}
                    title="Drag left/right to resize Common vs Abilities columns"
                    className="group flex w-3 shrink-0 cursor-col-resize items-center justify-center"
                  >
                    <div
                      className={cn(
                        'h-4/5 w-[3px] border-x transition-colors',
                        activeDivider === 0
                          ? 'border-accent bg-accent/40'
                          : 'border-accent/35 bg-accent/10 group-hover:border-accent group-hover:bg-accent/30'
                      )}
                    />
                  </div>
                )}

                {/* SECTION 2: ABILITIES & SPELLS (HOTKEYS 1–9) */}
                <div
                  className="grid gap-[3px]"
                  style={{
                    gridTemplateColumns: `repeat(${vertical ? config.rows : abilityCols}, ${slotPx}px)`
                  }}
                >
                  {Array.from({ length: abilityCount }, (_, i) =>
                    renderSlotCell('abilities', i, i < 9 ? i + 1 : null)
                  )}
                </div>

                {/* DRAGGABLE DIVIDER 2 */}
                {!vertical && (
                  <div
                    onPointerDown={startDividerDrag(1)}
                    title="Drag left/right to resize Abilities vs Items columns"
                    className="group flex w-3 shrink-0 cursor-col-resize items-center justify-center"
                  >
                    <div
                      className={cn(
                        'h-4/5 w-[3px] border-x transition-colors',
                        activeDivider === 1
                          ? 'border-accent bg-accent/40'
                          : 'border-accent/35 bg-accent/10 group-hover:border-accent group-hover:bg-accent/30'
                      )}
                    />
                  </div>
                )}

                {/* SECTION 3: ITEMS */}
                <div
                  className="grid gap-[3px]"
                  style={{
                    gridTemplateColumns: `repeat(${vertical ? config.rows : itemCols}, ${slotPx}px)`
                  }}
                >
                  {Array.from({ length: itemCount }, (_, i) => renderSlotCell('items', i, null))}
                </div>
              </div>
            )}

            {/* OPTIONAL TRAILING (e.g. Battle End Turn — fills exact bar height, zero dead space) */}
            {trailing && (
              <div
                className={cn(
                  'flex shrink-0 items-stretch p-1.5',
                  vertical ? 'justify-center border-t border-line/35' : 'border-l border-line/35'
                )}
              >
                {trailing}
              </div>
            )}
          </div>

          {/* SINGLE SLIM BOTTOM CHROME RAIL: FILTERS + PAGE/COLS + ROWS + CONFIG + LOCK + COLLAPSE */}
          <div className="flex h-[22px] items-center justify-between gap-2 border-t border-line/35 tone-well-85 px-1.5">
            {!vertical && !disabled ? (
              <div className="flex items-center gap-0.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'common', label: 'Common' },
                    { id: 'abilities', label: 'Abilities' },
                    { id: 'items', label: 'Items' }
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={cn(
                      'px-1.5 py-px font-label text-[8px] font-bold caps-5 transition-colors cursor-pointer',
                      filter === tab.id ? 'bg-accent text-on-accent' : 'text-faint hover:text-ink'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-1.5">
              {!vertical && (
                <span className="font-data text-[8.5px] text-faint">
                  P{config.page}/{ACTION_BAR_PAGES} · {commonCols}|{abilityCols}|{itemCols}
                </span>
              )}

              <div className="flex items-center gap-0.5 border-l border-line/40 pl-1.5" title="Rows (1R–4R)">
                <button
                  type="button"
                  disabled={config.rows <= 1}
                  onClick={() => changeRows(-1)}
                  className="flex h-4 w-3.5 items-center justify-center text-dim hover:text-accent disabled:opacity-30 cursor-pointer"
                >
                  <Minus className="h-2.5 w-2.5" />
                </button>
                <span className="w-4 text-center font-data text-[8.5px] font-bold text-ink">{config.rows}R</span>
                <button
                  type="button"
                  disabled={config.rows >= 4}
                  onClick={() => changeRows(1)}
                  className="flex h-4 w-3.5 items-center justify-center text-dim hover:text-accent disabled:opacity-30 cursor-pointer"
                >
                  <Plus className="h-2.5 w-2.5" />
                </button>
              </div>

              <div className="flex items-center gap-0.5 border-l border-line/40 pl-1.5">
                <button
                  type="button"
                  onClick={() => setPopover((p) => (p?.kind === 'config' ? null : { kind: 'config' }))}
                  title="Configure Action Bar (sections, slot size, hotkeys, auto-fill)"
                  className={cn(
                    'flex h-4 w-4 items-center justify-center transition-colors cursor-pointer',
                    popover?.kind === 'config' ? 'text-accent' : 'text-faint hover:text-ink'
                  )}
                >
                  <Settings2 className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={toggleAllLock}
                  title={anyLocked ? 'Unlock Action Bar position & slots' : 'Lock Action Bar position & slots'}
                  className={cn(
                    'flex h-4 w-4 items-center justify-center transition-colors cursor-pointer',
                    anyLocked ? 'text-accent' : 'text-faint hover:text-ink'
                  )}
                >
                  {anyLocked ? <Lock className="h-2.5 w-2.5" /> : <Unlock className="h-2.5 w-2.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => updateLayout({ collapsed: !layout.collapsed })}
                  title={layout.collapsed ? 'Pin Action Bar open' : 'Collapse Action Bar to hover icon'}
                  className="flex h-4 w-4 items-center justify-center text-faint hover:text-ink cursor-pointer"
                >
                  {layout.collapsed ? <ChevronRight className="h-3 w-3" /> : <ChevronLeft className="h-3 w-3" />}
                </button>
              </div>
            </div>
          </div>
        </div>
        )
      }}
    </CanvasDockBar>
  )
}
