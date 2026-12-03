import { useEffect, useMemo, useState } from 'react'
import {
  BedDouble,
  BookOpen,
  Flag,
  HeartPulse,
  MessageCircle,
  ScrollText,
  Skull,
  Sparkles,
  Store
} from 'lucide-react'
import {
  effectiveNpcRoles,
  isNpcAlive,
  type NpcRoles
} from '@shared/game/npcRoles'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import type { EntityRecord, Catalog } from '@shared/game/core'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { cn } from '../../lib/cn'
import { toast } from '../../store/toasts'
import { BrowsePick, type BrowseOption } from '../ui'
import { useCurrentSave } from './useSaves'

export interface NpcRolesEditorProps {
  world: string
  sheet: string
  game?: EntityRecord | null
  catalog?: Catalog | null
  isCreature?: boolean
}

/**
 * Composable Mortal NPC Roles editor:
 * Lets authors/GMs assign any mix of Talkable, Merchant, Innkeeper, Quest Giver,
 * Trainer, and Event Hook roles onto an NPC, plus toggle Living / Fallen mortality
 * (automatically suspending or restoring services and firing lifecycle flags).
 */
export function NpcRolesEditor({
  world,
  sheet,
  game = null,
  catalog = null,
  isCreature = false
}: NpcRolesEditorProps) {
  const npcRef = splitNpcRef(sheet)
  const targetWorld = npcRef?.world || world
  const npcId = npcRef?.id ?? null

  const save = useCurrentSave(targetWorld)
  const [npc, setNpc] = useState<WorldNpc | null>(null)
  const [saving, setSaving] = useState(false)

  const lootTables = useLive(() => engine('lootTables.list'), 'lootTables.changed') ?? []
  const worldEvents = useLive(
    () => engine('worldEvents.list', { worldId: targetWorld }),
    ['worldEvents.changed', 'saves.changed'],
    [targetWorld]
  ) ?? []

  useEffect(() => {
    if (!npcId || !targetWorld) {
      setNpc(null)
      return
    }
    let alive = true
    void engine('npcs.get', { id: npcId, world: targetWorld, layer: 'play' })
      .then((res) => {
        if (alive) setNpc(res)
      })
      .catch(() => {
        if (alive) setNpc(null)
      })
    return () => {
      alive = false
    }
  }, [npcId, targetWorld])

  const lootOptions = useMemo<BrowseOption[]>(
    () =>
      lootTables.map((t) => ({
        value: t.id,
        label: t.name,
        group: 'Loot & Shop Tables',
        note: `${t.entries.length} entries`
      })),
    [lootTables]
  )

  const eventOptions = useMemo<BrowseOption[]>(
    () =>
      worldEvents.map((e) => ({
        value: e.id,
        label: e.title,
        group: 'World Events',
        note: e.status
      })),
    [worldEvents]
  )

  if (!npcRef || !npc) return null

  const aliveNow = isNpcAlive(npc, game, catalog)
  const roles = effectiveNpcRoles(npc, isCreature)

  const persistNpc = async (patch: Partial<WorldNpc>, note?: string) => {
    if (saving) return
    setSaving(true)
    try {
      const next: WorldNpc = { ...npc, ...patch, updatedAt: Date.now() }
      const saved = await engine('npcs.save', {
        world: targetWorld,
        npc: next as unknown as Record<string, unknown>
      })
      setNpc(saved)
      if (note) toast.success(saved.title, note)
    } catch (err) {
      failed('Could not update NPC roles')(err)
    } finally {
      setSaving(false)
    }
  }

  const updateRoles = (patch: Partial<NpcRoles>, extra?: Partial<WorldNpc>) => {
    const merged: NpcRoles = { ...(npc.roles ?? {}), ...patch }
    void persistNpc({ ...extra, roles: merged })
  }

  const toggleMortality = async () => {
    const nextDead = aliveNow
    await persistNpc(
      { dead: nextDead },
      nextDead ? 'Marked fallen — services suspended until resurrected.' : 'Resurrected — roles & services restored!'
    )
    if (save?.id) {
      const flag = nextDead ? roles.eventHook?.onDeathFlag : roles.eventHook?.onResurrectFlag
      if (flag) {
        void engine('saves.setFlag', { id: save.id, flag }).catch(failed('Could not record lifecycle flag'))
      }
    }
  }

  return (
    <div className="flex flex-col gap-2.5 border border-line/45 tone-sidebar-20 p-2.5 font-ui">
      {/* HEADER + MORTALITY TOGGLE */}
      <div className="flex items-center justify-between gap-2 border-b border-line/35 pb-2">
        <div className="flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-accent" />
          <span className="font-label text-[10px] font-bold caps-5 text-ink">Roles &amp; Mortality</span>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void toggleMortality()}
          title={
            aliveNow
              ? 'Mark fallen — shuts down shop/inn/trainer services until resurrected'
              : 'Resurrect this character — restores all assigned roles and services'
          }
          className={cn(
            'inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer',
            aliveNow
              ? 'border-ok/50 bg-ok/10 text-ok hover:border-alert hover:bg-alert/15 hover:text-alert'
              : 'border-alert/60 bg-alert/15 text-alert hover:border-ok hover:bg-ok/15 hover:text-ok'
          )}
        >
          {aliveNow ? <HeartPulse className="h-3 w-3" /> : <Skull className="h-3 w-3" />}
          <span>{aliveNow ? 'Alive' : 'Fallen · Revive'}</span>
        </button>
      </div>

      {!aliveNow && (
        <div className="border border-alert/45 bg-alert/10 px-2 py-1.5 text-[10.5px] leading-snug text-alert">
          Fallen characters cannot trade, host inns, train, or speak until resurrected.
        </div>
      )}

      {/* ROLE PILLS */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            {
              key: 'talkable',
              label: 'Talkable',
              icon: MessageCircle,
              active: roles.talkable?.enabled !== false,
              toggle: () =>
                updateRoles({
                  talkable: { ...(roles.talkable ?? { enabled: true }), enabled: roles.talkable?.enabled === false }
                })
            },
            {
              key: 'merchant',
              label: 'Merchant',
              icon: Store,
              active: Boolean(roles.merchant?.enabled),
              toggle: () =>
                updateRoles({
                  merchant: {
                    ...(roles.merchant ?? { enabled: false }),
                    enabled: !roles.merchant?.enabled,
                    shopTitle: roles.merchant?.shopTitle || `${npc.title}'s Wares`,
                    buyRate: roles.merchant?.buyRate ?? 1,
                    sellRate: roles.merchant?.sellRate ?? 0.5
                  }
                })
            },
            {
              key: 'innkeeper',
              label: 'Innkeeper',
              icon: BedDouble,
              active: Boolean(roles.innkeeper?.enabled),
              toggle: () =>
                updateRoles({
                  innkeeper: {
                    ...(roles.innkeeper ?? { enabled: false }),
                    enabled: !roles.innkeeper?.enabled,
                    innName: roles.innkeeper?.innName || `${npc.title}'s Inn`,
                    costGold: roles.innkeeper?.costGold ?? 5,
                    setsRespawn: roles.innkeeper?.setsRespawn ?? true
                  }
                })
            },
            {
              key: 'quest',
              label: 'Quest Giver',
              icon: ScrollText,
              active: Boolean(roles.questGiver?.enabled),
              toggle: () =>
                updateRoles({
                  questGiver: {
                    ...(roles.questGiver ?? { enabled: false }),
                    enabled: !roles.questGiver?.enabled
                  }
                })
            },
            {
              key: 'trainer',
              label: 'Trainer',
              icon: BookOpen,
              active: Boolean(roles.trainer?.enabled),
              toggle: () =>
                updateRoles({
                  trainer: {
                    ...(roles.trainer ?? { enabled: false }),
                    enabled: !roles.trainer?.enabled,
                    specialty: roles.trainer?.specialty || 'Combat & Arts',
                    costGold: roles.trainer?.costGold ?? 25
                  }
                })
            },
            {
              key: 'event',
              label: 'Event Hook',
              icon: Flag,
              active: Boolean(roles.eventHook?.enabled),
              toggle: () =>
                updateRoles({
                  eventHook: {
                    ...(roles.eventHook ?? { enabled: false }),
                    enabled: !roles.eventHook?.enabled
                  }
                })
            }
          ] as const
        ).map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.key}
              type="button"
              disabled={saving}
              onClick={item.toggle}
              className={cn(
                'inline-flex items-center gap-1 border px-2 py-1 text-[10px] font-semibold transition-colors cursor-pointer',
                item.active
                  ? aliveNow
                    ? 'border-accent/70 bg-accent/15 text-accent'
                    : 'border-line/50 tone-well-60 text-faint line-through'
                  : 'border-line/40 tone-well-45 text-dim hover:border-line-strong hover:text-ink'
              )}
            >
              <Icon className="h-3 w-3 shrink-0" />
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>

      {/* MERCHANT CONFIG */}
      {roles.merchant?.enabled && (
        <div className="flex flex-col gap-1.5 border border-line/35 tone-well-50 p-2 text-[10.5px]">
          <span className="font-label text-[9px] font-bold caps-8 text-accent">MERCHANT COUNTER</span>
          <input
            type="text"
            defaultValue={roles.merchant.shopTitle ?? `${npc.title}'s Wares`}
            onBlur={(e) =>
              updateRoles({ merchant: { ...roles.merchant!, enabled: true, shopTitle: e.target.value.trim() } })
            }
            placeholder="Shop / Stall name…"
            className="h-6 border border-line/50 tone-panel-80 px-2 text-[11px] text-ink outline-none focus:border-accent"
          />
          <BrowsePick
            value={roles.merchant.tableId ?? npc.lootTableId ?? null}
            options={lootOptions}
            placeholder="Select stock table…"
            clearable
            onChange={(val) =>
              updateRoles(
                { merchant: { ...roles.merchant!, enabled: true, tableId: val ?? undefined } },
                { lootTableId: val ?? null }
              )
            }
            className="h-6 text-[10.5px]"
            popoverClassName="w-64 p-1.5"
          />
          <input
            type="text"
            defaultValue={roles.merchant.intro ?? ''}
            onBlur={(e) =>
              updateRoles({ merchant: { ...roles.merchant!, enabled: true, intro: e.target.value.trim() } })
            }
            placeholder="Merchant greeting / banter…"
            className="h-6 border border-line/50 tone-panel-80 px-2 text-[11px] text-ink outline-none focus:border-accent"
          />
        </div>
      )}

      {/* INNKEEPER CONFIG */}
      {roles.innkeeper?.enabled && (
        <div className="flex flex-col gap-1.5 border border-line/35 tone-well-50 p-2 text-[10.5px]">
          <span className="font-label text-[9px] font-bold caps-8 text-tint-cyan">INN &amp; SHELTER</span>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              defaultValue={roles.innkeeper.innName ?? `${npc.title}'s Inn`}
              onBlur={(e) =>
                updateRoles({ innkeeper: { ...roles.innkeeper!, enabled: true, innName: e.target.value.trim() } })
              }
              placeholder="Inn or sanctuary name…"
              className="h-6 min-w-0 flex-1 border border-line/50 tone-panel-80 px-2 text-[11px] text-ink outline-none focus:border-accent"
            />
            <input
              type="number"
              min={0}
              defaultValue={roles.innkeeper.costGold ?? 5}
              onBlur={(e) =>
                updateRoles({
                  innkeeper: { ...roles.innkeeper!, enabled: true, costGold: Math.max(0, Number(e.target.value) || 0) }
                })
              }
              title="Room cost in GP"
              className="h-6 w-16 border border-line/50 tone-panel-80 px-2 text-right font-data text-[11px] text-accent outline-none focus:border-accent"
            />
            <span className="text-[10px] text-faint">GP</span>
          </div>
        </div>
      )}

      {/* TRAINER CONFIG */}
      {roles.trainer?.enabled && (
        <div className="flex flex-col gap-1.5 border border-line/35 tone-well-50 p-2 text-[10.5px]">
          <span className="font-label text-[9px] font-bold caps-8 text-tint-purple">TRAINER / MENTOR</span>
          <input
            type="text"
            defaultValue={roles.trainer.specialty ?? ''}
            onBlur={(e) =>
              updateRoles({ trainer: { ...roles.trainer!, enabled: true, specialty: e.target.value.trim() } })
            }
            placeholder="Specialty (e.g., Blade arts, Fire magic)…"
            className="h-6 border border-line/50 tone-panel-80 px-2 text-[11px] text-ink outline-none focus:border-accent"
          />
        </div>
      )}

      {/* EVENT HOOK CONFIG */}
      {roles.eventHook?.enabled && (
        <div className="flex flex-col gap-1.5 border border-line/35 tone-well-50 p-2 text-[10.5px]">
          <span className="font-label text-[9px] font-bold caps-8 text-accent">WORLD EVENT &amp; LIFECYCLE HOOKS</span>
          <BrowsePick
            value={roles.eventHook.eventId ?? null}
            options={eventOptions}
            placeholder="Linked World Event…"
            clearable
            onChange={(val) =>
              updateRoles({ eventHook: { ...roles.eventHook!, enabled: true, eventId: val ?? undefined } })
            }
            className="h-6 text-[10.5px]"
            popoverClassName="w-64 p-1.5"
          />
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="text"
              defaultValue={roles.eventHook.onDeathFlag ?? ''}
              onBlur={(e) =>
                updateRoles({ eventHook: { ...roles.eventHook!, enabled: true, onDeathFlag: e.target.value.trim() } })
              }
              placeholder="OnDeath flag…"
              className="h-6 border border-line/50 tone-panel-80 px-2 text-[10.5px] text-ink outline-none focus:border-accent"
            />
            <input
              type="text"
              defaultValue={roles.eventHook.onResurrectFlag ?? ''}
              onBlur={(e) =>
                updateRoles({
                  eventHook: { ...roles.eventHook!, enabled: true, onResurrectFlag: e.target.value.trim() }
                })
              }
              placeholder="OnResurrect flag…"
              className="h-6 border border-line/50 tone-panel-80 px-2 text-[10.5px] text-ink outline-none focus:border-accent"
            />
          </div>
        </div>
      )}
    </div>
  )
}
