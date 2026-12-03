import { useMemo, useState } from 'react'
import { CornerDownLeft, Radio, Search, Skull, Sparkles, UserRound } from 'lucide-react'
import { Communicator, Equipment, Inventory, Item } from '@shared/game/components'
import type { Catalog, GameEntity } from '@shared/game/core'
import { isNpcAlive } from '@shared/game/npcRoles'
import { npcActorId, type WorldNpc } from '@shared/worldNpcs'
import { AssetMedia } from '../../pictures/AssetMedia'
import { Markdown } from '../../chat/Markdown'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { cn } from '../../../lib/cn'
import { toast } from '../../../store/toasts'
import { useSessions } from '../../../store/sessions'
import { findGameplaySession } from '../gameplaySession'
import { sendParleyToChat } from '../parleyBridge'
import { useGameState } from '../state/gameStateStore'
import { useCurrentSave } from '../useSaves'
import { itemMeta } from './gameMeta'
import { registerGameScreen, type ScreenProps } from './registry'

interface ResolvedCommunicator {
  component: Communicator
  name: string
  image: string
}

/**
 * Pure ECS resolution — NO keyword or tag string-matching!
 * A character has a communicator if and only if:
 * 1. The entity itself owns a `Communicator` component (e.g. innate telepathy), OR
 * 2. Any equipped item owns a `Communicator` component, OR
 * 3. Any carried inventory item owns a `Communicator` component with `requiresEquipped === false`.
 */
function findCommunicatorComponent(entity: GameEntity, catalog: Catalog): ResolvedCommunicator | null {
  const direct = entity.comp(Communicator)
  if (direct) {
    return {
      component: direct,
      name: direct.deviceTitle || 'Communicator',
      image: ''
    }
  }

  const worn = (entity.comp(Equipment)?.comps ?? []).filter((c): c is Item => c instanceof Item)
  for (const item of worn) {
    const comm = item.comp(Communicator)
    if (comm) {
      const meta = itemMeta(item, catalog)
      return { component: comm, name: comm.deviceTitle || meta.label, image: meta.image }
    }
  }

  const bag = entity.comp(Inventory)?.items ?? []
  for (const item of bag) {
    const comm = item.comp(Communicator)
    if (comm && !comm.requiresEquipped) {
      const meta = itemMeta(item, catalog)
      return { component: comm, name: comm.deviceTitle || meta.label, image: meta.image }
    }
  }

  return null
}

/**
 * Diegetic Long-Distance Communicator powered strictly by the `Communicator` ECS component.
 * Conditionally visible ONLY when the character owns a `Communicator` component (directly or on an item).
 */
function SendingStoneScreen({ entity, catalog, visitor }: ScreenProps) {
  const worldId = useGameState((s) => s.world) ?? ''
  const save = useCurrentSave(worldId)
  const resolved = useMemo(() => findCommunicatorComponent(entity, catalog), [entity, catalog])

  const npcs: WorldNpc[] =
    useLive(
      () => (worldId ? engine('npcs.list', { world: worldId, layer: 'play' }) : Promise.resolve([])),
      ['npcs.changed', 'saves.changed'],
      [worldId]
    ) ?? []

  const sessions = useSessions((s) => s.list)
  const gameplaySession = findGameplaySession(sessions, worldId || null, save?.id ?? null)
  const sessionId = gameplaySession?.id ?? null
  const sessionMessages = useSessions((s) => (sessionId ? s.messages[sessionId] : undefined))
  const sessionRunning = useSessions((s) => (sessionId ? Boolean(s.running[sessionId]) : false))

  const [search, setSearch] = useState('')
  const [selectedNpcId, setSelectedNpcId] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const canReachDead = Boolean(resolved?.component.canContactDead)

  const contacts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return npcs
      .filter((n) => !n.archetype)
      .filter((n) => !q || n.title.toLowerCase().includes(q) || (n.faction ?? '').toLowerCase().includes(q))
      .sort((a, b) => {
        const aliveDiff = Number(isNpcAlive(b, b.game, catalog)) - Number(isNpcAlive(a, a.game, catalog))
        return aliveDiff !== 0 ? aliveDiff : a.title.localeCompare(b.title)
      })
  }, [npcs, search, catalog])

  const activeNpc = contacts.find((n) => n.id === selectedNpcId) ?? contacts[0] ?? null
  const activeAlive = activeNpc ? isNpcAlive(activeNpc, activeNpc.game, catalog) : false
  const canReachActive = Boolean(activeNpc && (activeAlive || canReachDead))

  const latestReply = useMemo(() => {
    if (!sessionMessages?.length) return null
    for (let i = sessionMessages.length - 1; i >= 0; i--) {
      const m = sessionMessages[i]
      if (m.role !== 'assistant') continue
      const txt = m.parts
        .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
        .map((p) => p.text)
        .join('')
        .trim()
      if (txt) return txt
    }
    return null
  }, [sessionMessages])

  const deviceLabel = resolved?.name ?? 'Communicator'
  const channelLabel = resolved?.component.channel ?? 'arcane'

  const transmit = () => {
    const trimmed = message.trim()
    if (!trimmed || !activeNpc || !worldId) return
    if (!canReachActive) {
      toast.info(deviceLabel, `Only silence answers — ${activeNpc.title} has fallen.`)
      return
    }
    const targetRef = npcActorId(worldId, activeNpc.id)
    sendParleyToChat({
      npcSheet: targetRef,
      npcName: activeNpc.title,
      worldId,
      saveId: save?.id ?? null,
      playerSheet: visitor.sheet,
      playerName: visitor.name,
      placeKey: null,
      said: `[Via ${deviceLabel} (${channelLabel}) — long-distance transmission to ${activeNpc.title}${!activeAlive ? ' (spirit/fallen)' : ''}] ${trimmed}`,
      script: activeAlive ? (activeNpc.script ?? null) : null,
      flags: save?.flags
    })
    setMessage('')
    toast.info(deviceLabel, `Transmitted to ${activeNpc.title}`)
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col gap-3 overflow-hidden text-ink">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 70% 55% at 50% 15%, color-mix(in srgb, var(--color-tint-cyan) 16%, transparent), transparent 72%)'
        }}
      />

      {/* TOP CONTACT MEDALLION STRIP */}
      <div className="relative z-10 flex shrink-0 flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Radio className={cn('h-4 w-4 text-tint-cyan', sessionRunning && 'animate-pulse')} />
            <span className="font-display text-[15px] font-bold text-ink">{deviceLabel}</span>
            <span className="font-data text-[9.5px] text-faint">{channelLabel}</span>
          </div>
          <div className="relative w-36">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Attune…"
              className="h-6 w-full bg-well/65 pl-6 pr-2 text-[11px] text-ink placeholder:text-faint focus:outline-none focus:ring-1 focus:ring-tint-cyan/60"
            />
          </div>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {contacts.length === 0 ? (
            <span className="font-body text-[12px] italic text-faint">No contacts found in this world.</span>
          ) : (
            contacts.map((npc) => {
              const alive = isNpcAlive(npc, npc.game, catalog)
              const reachable = alive || canReachDead
              const active = npc.id === activeNpc?.id
              return (
                <button
                  key={npc.id}
                  type="button"
                  onClick={() => setSelectedNpcId(npc.id)}
                  title={
                    alive
                      ? npc.title
                      : canReachDead
                        ? `${npc.title} (Fallen · Spirit Channel)`
                        : `${npc.title} (Fallen · No Signal)`
                  }
                  className={cn(
                    'relative h-11 w-11 shrink-0 overflow-hidden transition-all cursor-pointer',
                    active
                      ? 'scale-105 ring-2 ring-tint-cyan shadow-[0_0_18px_color-mix(in_srgb,var(--color-tint-cyan)_35%,transparent)]'
                      : 'ring-1 ring-line/40 opacity-75 hover:opacity-100',
                    !reachable && 'grayscale opacity-50'
                  )}
                >
                  {npc.image ? (
                    <AssetMedia id={npc.image} className="h-full w-full object-cover object-top" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-bg/80 font-display text-[11px] font-bold text-tint-cyan">
                      {npc.title.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  {!alive && (
                    <span className="absolute inset-0 flex items-center justify-center bg-bg/55 text-alert">
                      <Skull className="h-3.5 w-3.5" />
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      </div>

      {/* CENTER: LUMINOUS RESONANCE PORTRAIT + LATEST REPLY */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto px-2 pt-2">
        {activeNpc ? (
          <>
            <div className="relative flex flex-col items-center gap-1.5">
              <div
                className={cn(
                  'relative h-28 w-28 overflow-hidden shadow-2xl',
                  canReachActive
                    ? 'ring-2 ring-tint-cyan/70 shadow-[0_0_32px_color-mix(in_srgb,var(--color-tint-cyan)_28%,transparent)]'
                    : 'ring-1 ring-alert/50 grayscale opacity-60'
                )}
              >
                {activeNpc.image ? (
                  <AssetMedia id={activeNpc.image} className="h-full w-full object-cover object-top" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-bg/75 text-tint-cyan/60">
                    <UserRound className="h-10 w-10" />
                  </div>
                )}
              </div>
              <span className="font-display text-[18px] font-bold text-ink">{activeNpc.title}</span>
              <span className={cn('text-[11px]', canReachActive ? 'text-tint-cyan' : 'text-alert')}>
                {activeAlive
                  ? (activeNpc.faction || 'Signal clear')
                  : canReachDead
                    ? 'Spirit resonance open'
                    : 'Silence — Fallen'}
              </span>
            </div>

            {latestReply ? (
              <div className="w-full border-l-2 border-tint-cyan/60 pl-3.5 py-1 font-body text-[13.5px] leading-relaxed text-ink/95">
                <Markdown text={latestReply} />
              </div>
            ) : (
              <p className="text-center font-body text-[13px] italic text-dim">
                {sessionRunning
                  ? 'Listening through the ether…'
                  : canReachActive
                    ? `Send a message via ${deviceLabel} to ${activeNpc.title}.`
                    : `Cold silence answers. ${activeNpc.title} cannot be reached.`}
              </p>
            )}
          </>
        ) : (
          <div className="my-auto flex flex-col items-center gap-2 text-dim">
            <Sparkles className="h-8 w-8 text-tint-cyan/50" />
            <span className="font-body text-[13px] italic">Select a recipient.</span>
          </div>
        )}
      </div>

      {/* BOTTOM MINIMAL TRANSMISSION LINE */}
      <div className="relative z-10 flex shrink-0 items-center gap-2 border-t border-line/20 pt-2.5">
        <input
          type="text"
          value={message}
          disabled={!canReachActive || sessionRunning}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              transmit()
            }
          }}
          placeholder={
            activeNpc
              ? canReachActive
                ? `Transmit to ${activeNpc.title}…`
                : 'No resonance…'
              : 'Choose a recipient…'
          }
          className="h-9 flex-1 bg-transparent font-body text-[13.5px] text-ink placeholder:text-faint/75 focus:outline-none disabled:opacity-45"
        />
        <button
          type="button"
          disabled={!message.trim() || !canReachActive || sessionRunning}
          onClick={transmit}
          className={cn(
            'shell-slate flex h-8 items-center gap-1.5 border-l-2 border-l-tint-cyan px-3 font-display text-[12px] font-bold transition-all',
            message.trim() && canReachActive && !sessionRunning
              ? 'text-tint-cyan hover:bg-tint-cyan hover:text-on-accent cursor-pointer'
              : 'text-faint opacity-40 cursor-not-allowed'
          )}
        >
          <span>Send</span>
          <CornerDownLeft className="h-3 w-3" />
        </button>
      </div>
    </div>
  )
}

registerGameScreen({
  id: 'sending_stone',
  label: 'Communicator',
  key: 'm',
  icon: <Radio />,
  order: 50,
  defaultSize: { w: 420, h: 560 },
  when: (entity, catalog) => Boolean(findCommunicatorComponent(entity, catalog)),
  Screen: SendingStoneScreen
})
