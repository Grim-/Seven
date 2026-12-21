import { useState } from 'react'
import { Activity, BookOpen, Dices, Image as ImageIcon, Layers, MapPin, Plus, Unlink } from 'lucide-react'
import { formatAlmanacClock, isGameplayScene, type SessionSceneBinding } from '@shared/almanac'
import type { SessionMeta } from '@shared/types'
import { applyChatPlaceStage, useSessionPlaceStage } from '../backdrop/ChatPlaceStage'
import { openPlaceStageSlate, usePlaceStageCatalog } from '../worlds/usePlaceStage'
import { useAlmanacsList, useSceneUi } from './SceneStrip'
import { BrowseList, Button, Popover, Segmented, StatusBadge, Tooltip } from '../ui'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'

/**
 * Unified top-bar control combining visual `Chat Place` staging (does not mutate game worlds
 * on standalone chats) and `World & Scene` binding (assigning this chat/agent to an Almanac,
 * World, or DM Mode with WorldPulse).
 */
export function ChatStagePlaceButton({
  session,
  onOpenBeats,
  onOpenBackdrop
}: {
  session: SessionMeta | null
  onOpenBeats?: () => void
  onOpenBackdrop?: () => void
}) {
  const { almanacs } = useAlmanacsList()
  const { placeRef, resolved, isLiveWorld } = useSessionPlaceStage(session?.id ?? null)
  const sceneBarOpen = useSceneUi((s) => (session ? Boolean(s.openFor[session.id]) : false))
  const setSceneBarOpen = useSceneUi((s) => s.setOpen)
  const scene = session?.scene ?? null
  const { parsed, canonicalValue, createWorldId, selectedPlace, options, createNewPlace } =
    usePlaceStageCatalog(placeRef, scene?.worldId ?? null)
  const [tab, setTab] = useState<'place' | 'world'>('place')
  const [busy, setBusy] = useState(false)

  if (!session) return null

  const isMeta = scene?.mode === 'meta'
  const isGameplay = isGameplayScene(scene)
  const dmOn = Boolean(session.dmMode)
  const boundAlmanac = scene?.almanacId ? almanacs.find((a) => a.id === scene.almanacId) ?? null : null
  const clockSec = scene?.worldTime ?? boundAlmanac?.currentTime ?? 0
  const hasWorldBinding = Boolean(isMeta || isGameplay || boundAlmanac || dmOn)
  const placeName = resolved?.placeName ?? null
  const hasPlace = Boolean(placeName || placeRef)

  const handleSelectPlace = async (nextRef: string | null, close?: () => void) => {
    setBusy(true)
    try {
      await applyChatPlaceStage({
        sessionId: session.id,
        scene,
        prevPlaceName: placeName,
        nextPlaceRef: nextRef
      })
      close?.()
    } catch (err) {
      failed('Could not change chat place')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleBindAlmanac = async (almanacId: string | null) => {
    setBusy(true)
    try {
      const nextScene: SessionSceneBinding | null = almanacId
        ? {
            ...(scene ?? { almanacId: '', where: '', characters: [] }),
            almanacId
          }
        : scene?.stagePlaceRef
          ? { almanacId: '', where: '', characters: [], stagePlaceRef: scene.stagePlaceRef }
          : null
      await engine('sessions.setScene', { id: session.id, scene: nextScene })
    } catch (err) {
      failed('Could not update world scene binding')(err)
    } finally {
      setBusy(false)
    }
  }

  const handleToggleDmMode = async () => {
    setBusy(true)
    try {
      const nextOn = !dmOn
      await engine('sessions.setDmMode', { id: session.id, on: nextOn })
      toast.info(nextOn ? 'DM Mode enabled' : 'DM Mode off')
    } catch (err) {
      failed('Could not toggle DM mode')(err)
    } finally {
      setBusy(false)
    }
  }

  const primaryLabel = isMeta
    ? session.title.replace(/^Meta · /, '')
    : isGameplay
      ? boundAlmanac?.title ?? scene?.worldId ?? 'World'
      : boundAlmanac
        ? boundAlmanac.title
        : placeName ?? 'Place & World'

  const secondaryLabel =
    hasWorldBinding && placeName && placeName !== primaryLabel
      ? placeName
      : boundAlmanac || (isGameplay && scene?.worldTime != null)
        ? formatAlmanacClock(clockSec)
        : null

  return (
    <Popover
      align="start"
      side="bottom"
      className="w-[340px] gap-2.5 p-2.5 font-ui"
      title="Chat Place & World Scene"
      trigger={
        <Tooltip
          title="Place & World Scene"
          body={
            isLiveWorld
              ? 'Bound to a live World save — switching places here records a WorldPulse travel beat.'
              : hasWorldBinding
                ? 'Bound to an Almanac / World scene. Click to switch place, world, or DM mode.'
                : hasPlace
                  ? 'Visual Chat Place only (does not mutate any game world). Click to change or bind a World.'
                  : 'Set a visual Place for this chat, or assign this chat to a World / Almanac / DM Mode.'
          }
        >
          <span
            className={cn(
              'inline-flex h-7 cursor-pointer items-center gap-1.5 border px-2 text-[11.5px] transition-colors',
              isGameplay
                ? 'border-secondary-ink/60 bg-secondary-ink/10 text-ink hover:border-secondary-ink'
                : hasWorldBinding || hasPlace || sceneBarOpen
                  ? 'border-accent/55 bg-accent/10 text-ink hover:border-accent'
                  : 'border-line/60 tone-well-50 text-dim hover:border-line hover:text-ink'
            )}
          >
            {hasWorldBinding ? (
              <BookOpen className={cn('h-3.5 w-3.5 shrink-0', isGameplay ? 'text-secondary-ink' : 'text-accent')} />
            ) : (
              <MapPin className={cn('h-3.5 w-3.5 shrink-0', hasPlace ? 'text-accent' : 'text-dim')} />
            )}
            <span className="max-w-[130px] truncate font-semibold">{primaryLabel}</span>
            {secondaryLabel && (
              <>
                <span className="text-faint">·</span>
                <span className="max-w-[96px] truncate text-[10.5px] text-dim">{secondaryLabel}</span>
              </>
            )}
            {dmOn && <StatusBadge tone="ok">DM</StatusBadge>}
          </span>
        </Tooltip>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-2.5">
          <Segmented
            value={tab}
            options={[
              { value: 'place', label: 'Chat Place' },
              { value: 'world', label: 'World & Scene' }
            ]}
            onChange={(v) => setTab(v as 'place' | 'world')}
          />

          {tab === 'place' ? (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 text-[11px] text-dim">
                <span>
                  {isLiveWorld
                    ? 'Live World location (sends a WorldPulse travel beat).'
                    : 'Visual stage for this chat only (does not alter worlds).'}
                </span>
              </div>

              <div className="max-h-56 overflow-y-auto border border-line/45 tone-well-40 p-1">
                {options.length === 0 ? (
                  <div className="px-2 py-4 text-center text-[11px] text-faint">No World Places defined yet.</div>
                ) : (
                  <BrowseList
                    value={canonicalValue}
                    options={options}
                    placeholder="Filter places across all worlds…"
                    clearLabel="No Place Stage"
                    onClear={placeRef ? () => void handleSelectPlace(null, close) : undefined}
                    onPick={(val) => void handleSelectPlace(val, close)}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line/40 pt-2">
                <div className="flex items-center gap-1">
                  {createWorldId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Plus className="h-3.5 w-3.5" />}
                      disabled={busy}
                      onClick={() => {
                        close()
                        createNewPlace((ref) => void handleSelectPlace(ref))
                      }}
                    >
                      New Place
                    </Button>
                  )}
                  {onOpenBackdrop && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<ImageIcon className="h-3.5 w-3.5" />}
                      onClick={() => {
                        close()
                        onOpenBackdrop()
                      }}
                    >
                      Background…
                    </Button>
                  )}
                </div>
                {parsed && selectedPlace && (
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Layers className="h-3.5 w-3.5" />}
                    onClick={() => {
                      close()
                      openPlaceStageSlate(parsed.worldId, parsed.placeKey, String(selectedPlace.Name || parsed.placeKey))
                    }}
                  >
                    Edit Stage
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 border border-line/45 tone-well-50 px-2.5 py-2">
                <div className="flex min-w-0 flex-col">
                  <span className="font-label text-[9.5px] font-bold caps-10 text-dim">DM Mode &amp; World Awareness</span>
                  <span className="text-[11px] text-ink">
                    {dmOn ? 'Agent is acting as World DM' : 'Standard chat'}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant={dmOn ? 'primary' : 'secondary'}
                  icon={<Dices className="h-3.5 w-3.5" />}
                  disabled={busy}
                  onClick={() => void handleToggleDmMode()}
                >
                  {dmOn ? 'DM On' : 'Enable DM'}
                </Button>
              </div>

              <div className="flex flex-col gap-1">
                <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Assign World / Almanac</span>
                {almanacs.length === 0 ? (
                  <div className="border border-dashed border-line/50 px-2.5 py-3 text-center text-[11px] text-faint">
                    No Almanacs yet. Open the Scene bar to create one.
                  </div>
                ) : (
                  <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                    {almanacs.map((a) => {
                      const active = boundAlmanac?.id === a.id
                      return (
                        <button
                          key={a.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleBindAlmanac(a.id)}
                          className={cn(
                            'flex cursor-pointer items-center justify-between gap-2 border px-2.5 py-1.5 text-left text-[11.5px] transition-colors',
                            active
                              ? 'border-accent bg-accent/15 font-semibold text-ink'
                              : 'border-line/45 tone-well-50 text-dim hover:border-line hover:text-ink'
                          )}
                        >
                          <span className="truncate">{a.title}</span>
                          <span className="shrink-0 font-data text-[10px] text-faint">{formatAlmanacClock(a.currentTime)}</span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-line/40 pt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<BookOpen className="h-3.5 w-3.5" />}
                  onClick={() => {
                    setSceneBarOpen(session.id, !sceneBarOpen)
                    close()
                  }}
                >
                  {sceneBarOpen ? 'Hide Scene Bar' : 'Open Scene Bar'}
                </Button>
                <div className="flex items-center gap-1">
                  {onOpenBeats && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Activity className="h-3.5 w-3.5 text-accent" />}
                      onClick={() => {
                        close()
                        onOpenBeats()
                      }}
                    >
                      Beats
                    </Button>
                  )}
                  {boundAlmanac && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Unlink className="h-3.5 w-3.5 text-alert" />}
                      title="Unbind Almanac from this chat"
                      disabled={busy}
                      onClick={() => void handleBindAlmanac(null)}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </Popover>
  )
}
