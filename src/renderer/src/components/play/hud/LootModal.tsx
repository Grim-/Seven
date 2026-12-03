import { useCallback, useEffect, useState } from 'react'
import { Coins, Hammer, KeyRound, Lock, PackageOpen, Sparkles, X } from 'lucide-react'
import type { ComponentRecord } from '@shared/game/core'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { cn } from '../../../lib/cn'
import { GameArtTile } from '../../../game/ui/GameArtTile'
import { hideTip, showTip } from '../../ui/TooltipHost'
import type { LootModalPayload } from '../state/playModeStore'

interface ContainerItem {
  uid: string
  itemId: string
  name: string
  image: string | null
  description: string
  quantity: number
  record: ComponentRecord
}

interface ContainerData {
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
  items: ContainerItem[]
  actorGold: number
  actorItems: ContainerItem[]
}

interface LootModalProps {
  world: string
  actorSheet: string
  payload: LootModalPayload
  onClose: () => void
}

/**
 * Illustrated Play Window for looting Map Object `Container`s (chests, crates, shelves)
 * and Fallen NPC / Creature bodies (`Mortality.lootable`), plus `Lockable` unlocking.
 * Uses strictly fixed square 52px sockets (`repeat(4, 52px)`) per Seven's UI sizing rules.
 */
export function LootModal({ world, actorSheet, payload, onClose }: LootModalProps) {
  const [data, setData] = useState<ContainerData | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await engine('objects.openContainer', {
        world,
        sourceKind: payload.sourceKind,
        mapId: payload.mapId,
        objectId: payload.objectId,
        npcSheet: payload.npcSheet,
        actorSheet
      })
      setData(res)
    } catch (err) {
      failed('Could not open container')(err)
      onClose()
    }
  }, [world, payload.sourceKind, payload.mapId, payload.objectId, payload.npcSheet, actorSheet, onClose])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const runUnlock = async (method: 'key' | 'pick' | 'force') => {
    if (!payload.mapId || !payload.objectId || busy) return
    setBusy(true)
    try {
      const res = await engine('objects.unlock', {
        world,
        mapId: payload.mapId,
        objectId: payload.objectId,
        actorSheet,
        method
      })
      if (res.unlocked) toast.success('Unlocked', res.message)
      else toast.info('Locked', res.message)
      setData(res.container)
    } catch (err) {
      failed('Could not unlock')(err)
    } finally {
      setBusy(false)
    }
  }

  const runTransfer = async (direction: 'take' | 'put' | 'take_all' | 'take_gold', itemUid?: string) => {
    if (busy) return
    setBusy(true)
    try {
      const next = await engine('objects.transfer', {
        world,
        sourceKind: payload.sourceKind,
        mapId: payload.mapId,
        objectId: payload.objectId,
        npcSheet: payload.npcSheet,
        actorSheet,
        direction,
        itemUid
      })
      setData(next)
      hideTip()
    } catch (err) {
      failed('Transfer failed')(err)
    } finally {
      setBusy(false)
    }
  }

  const renderSlot = (item: ContainerItem | null, idx: number, onClick?: () => void, actionHint?: string) => (
    <button
      key={item ? item.uid : `empty-${idx}`}
      type="button"
      disabled={!item || busy}
      onClick={onClick}
      onMouseEnter={(e) => {
        if (!item) return
        const lines = [item.description || 'No description.', actionHint].filter(Boolean).join('\n')
        showTip(e.currentTarget, item.name, lines, 'top')
      }}
      onMouseLeave={() => hideTip('component')}
      className={cn(
        'relative flex h-[52px] w-[52px] items-center justify-center border transition-all',
        item
          ? 'border-line/70 tone-well-80 hover:border-accent hover:-translate-y-0.5 cursor-pointer'
          : 'border-line/25 tone-well-40 opacity-50 cursor-default'
      )}
    >
      {item && (
        <GameArtTile
          image={item.image}
          label={item.name}
          category="item"
          size="md"
          count={item.quantity > 1 ? item.quantity : undefined}
        />
      )}
    </button>
  )

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-bg/65 backdrop-blur-[2px] p-4">
      <div className="shell-slate flex w-full max-w-[560px] flex-col border-t-2 border-t-accent shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-line/35 px-4 py-3">
          <div className="flex items-center gap-2">
            {data?.locked ? (
              <Lock className="h-4 w-4 text-warn" />
            ) : (
              <PackageOpen className="h-4 w-4 text-accent" />
            )}
            <h2 className="font-display text-[16px] font-bold text-ink">
              {data?.title || payload.title || 'Container'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center text-dim hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Loading */}
        {!data && (
          <div className="px-5 py-8 text-center font-serif text-[13px] italic text-dim">
            Inspecting…
          </div>
        )}

        {/* Locked state */}
        {data && data.locked && data.lockInfo && (
          <div className="flex flex-col items-center gap-4 px-6 py-7 text-center">
            <div className="flex h-12 w-12 items-center justify-center border border-warn/50 bg-warn/10 text-warn">
              <Lock className="h-6 w-6" />
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-serif text-[14.5px] text-ink">{data.lockInfo.lockedMessage}</p>
              <span className="font-data text-[11px] text-dim">
                Lock DC {data.lockInfo.dc} ({data.lockInfo.skill.replace(/_/g, ' ')})
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {data.lockInfo.hasKey && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runUnlock('key')}
                  className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-ok px-3.5 font-display text-[12px] font-bold text-ink hover:text-ok cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Unlock with Key
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void runUnlock('pick')}
                className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-accent px-3.5 font-display text-[12px] font-bold text-ink hover:text-accent cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Pick Lock (DC {data.lockInfo.dc})
              </button>
              {data.lockInfo.breakable && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runUnlock('force')}
                  className="shell-slate flex h-9 items-center gap-1.5 border-l-2 border-l-warn px-3.5 font-display text-[12px] font-bold text-ink hover:text-warn cursor-pointer"
                >
                  <Hammer className="h-3.5 w-3.5" />
                  Force Open
                </button>
              )}
            </div>
          </div>
        )}

        {/* Unlocked Loot Grid (Container ⇄ Satchel) */}
        {data && !data.locked && (
          <div className="flex flex-col gap-4 p-4">
            <div className="grid grid-cols-2 gap-4">
              {/* Left: Container / Fallen Body */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[12px] font-bold text-ink">{data.title}</span>
                  {data.gold > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runTransfer('take_gold')}
                      className="inline-flex items-center gap-1 font-data text-[11px] font-bold text-warn hover:text-accent cursor-pointer"
                      title="Take all gold"
                    >
                      <Coins className="h-3.5 w-3.5" />
                      {data.gold} GP
                    </button>
                  )}
                </div>
                <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(4, 52px)' }}>
                  {Array.from({ length: Math.max(8, Math.min(16, data.capacity)) }).map((_, i) => {
                    const it = data.items[i] ?? null
                    return renderSlot(it, i, it ? () => void runTransfer('take', it.uid) : undefined, 'Click to take')
                  })}
                </div>
              </div>

              {/* Right: Player Satchel */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="font-display text-[12px] font-bold text-ink">Your Satchel</span>
                  <span className="inline-flex items-center gap-1 font-data text-[11px] text-dim">
                    <Coins className="h-3.5 w-3.5 text-warn/80" />
                    {data.actorGold} GP
                  </span>
                </div>
                <div className="grid gap-1.5" style={{ gridTemplateColumns: 'repeat(4, 52px)' }}>
                  {Array.from({ length: Math.max(8, Math.min(16, Math.max(8, data.actorItems.length + 2))) }).map((_, i) => {
                    const it = data.actorItems[i] ?? null
                    return renderSlot(it, i, it ? () => void runTransfer('put', it.uid) : undefined, 'Click to stow')
                  })}
                </div>
              </div>
            </div>

            {/* Footer actions */}
            <div className="flex items-center justify-between border-t border-line/30 pt-3">
              <span className="font-ui text-[11px] text-dim">
                Click items to transfer between {data.title} and your satchel.
              </span>
              <div className="flex items-center gap-2">
                {(data.items.length > 0 || data.gold > 0) && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runTransfer('take_all')}
                    className="shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-accent px-3.5 font-display text-[12px] font-bold text-ink hover:text-accent cursor-pointer"
                  >
                    Take All
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="shell-slate flex h-8 items-center px-3 font-ui text-[11.5px] font-semibold text-dim hover:text-ink cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
