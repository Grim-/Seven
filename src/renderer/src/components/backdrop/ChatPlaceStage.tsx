import { useCallback, useState, type ReactNode } from 'react'
import { Layers, MapPin, Plus } from 'lucide-react'
import { isGameplayScene, type SessionSceneBinding } from '@shared/almanac'
import type { StageProp } from '@shared/game/storyboards'
import { formatPlaceStageRef, parsePlaceStageRef } from '@shared/stageSet'
import { engine } from '../../lib/ipc'
import { noteFailure } from '../../store/problems'
import { useSessions } from '../../store/sessions'
import { useChatStoryboards } from '../../store/chatStoryboards'
import type { Conversation } from '../../lib/conversation'
import { toast } from '../../store/toasts'
import { errorText } from '../../lib/format'
import { cn } from '../../lib/cn'
import { BrowseList, Button, Popover } from '../ui'
import { setBackdrop } from './backdropActions'
import { applyStandaloneFlagMutations } from '../play/storyboard/types'
import { StagePropsLayer } from '../play/storyboard/StagePropsLayer'
import { openPlaceStageSlate, usePlaceStage, usePlaceStageCatalog, type ResolvedPlaceStage } from '../worlds/usePlaceStage'
import { useLiveStageEdit } from '../worlds/PlaceStageEditor'

export interface SessionPlaceStageInfo {
  scene: SessionSceneBinding | null
  placeRef: string | null
  resolved: ResolvedPlaceStage | null
  isLiveWorld: boolean
}

/**
 * Resolves the active `World Place` Stage for any Chat session:
 * - Standalone chat: `scene.stagePlaceRef` (pure scene dressing — no world gates, no save mutations, no WorldPulse writes).
 * - Live World / DM chat: `scene.stagePlaceRef` or `@world:<worldId>/place/<placeKey>`.
 */
export function useSessionPlaceStage(sessionId: string | null): SessionPlaceStageInfo {
  const scene = useSessions((s) => (sessionId ? (s.list.find((x) => x.id === sessionId)?.scene ?? null) : null))
  const placeRef =
    scene?.stagePlaceRef ??
    (scene?.worldId && scene?.placeKey ? formatPlaceStageRef(scene.worldId, scene.placeKey) : null)
  const resolved = usePlaceStage(placeRef, scene?.worldId ?? null)
  const isLiveWorld = Boolean(scene && isGameplayScene(scene) && scene.saveId)
  return { scene, placeRef, resolved, isLiveWorld }
}

/**
 * Switches a chat's active Place Stage (used by both the Chat top-bar `ChatPlaceButton` and `BackdropPicker`).
 * - Clears any stale manual `chat` backdrop override so entering a Place changes the whole room cleanly
 *   (subsequent ambience/weather/mood tweaks still layer on top).
 * - Standalone chat: pure scene dressing (no WorldPulse Beat, no save mutations).
 * - Live World / DM chat: updates `placeKey` + `stagePlaceRef` and records a `travel` Beat on `WorldPulse`
 *   so the agent immediately knows the scene moved on its very next turn.
 */
export async function applyChatPlaceStage(opts: {
  sessionId: string
  scene: SessionSceneBinding | null
  prevPlaceName?: string | null
  nextPlaceRef: string | null
}): Promise<void> {
  const { sessionId, scene, prevPlaceName, nextPlaceRef } = opts
  const isLiveWorld = Boolean(scene && isGameplayScene(scene) && scene.saveId)
  const parsed = parsePlaceStageRef(nextPlaceRef, scene?.worldId ?? null)

  // Clear stale manual chat backdrop override when entering a Place so the Place Stage takes over cleanly.
  if (nextPlaceRef) {
    await setBackdrop('chat', null, sessionId, 10, null).catch(
      noteFailure('backdrop', 'Could not clear previous chat backdrop')
    )
  }

  const nextScene: SessionSceneBinding | null = nextPlaceRef
    ? {
        ...(scene ?? { almanacId: '', where: '', characters: [] }),
        stagePlaceRef: nextPlaceRef,
        ...(isLiveWorld && parsed ? { placeKey: parsed.placeKey } : {})
      }
    : scene
      ? { ...scene, stagePlaceRef: null }
      : null

  await engine('sessions.setScene', { id: sessionId, scene: nextScene })

  // In a live World / DM chat, switching Places via UI is a story beat — inform the agent via WorldPulse.
  if (isLiveWorld && scene?.saveId && parsed && parsed.placeKey !== scene.placeKey) {
    const playerSheet = scene.playerSheet || null
    const fromLabel = prevPlaceName?.trim() || scene.placeKey || null
    const summary = fromLabel
      ? `Scene shifted from ${fromLabel} to @place:${parsed.placeKey} (set by user)`
      : `Scene moved to @place:${parsed.placeKey} (set by user)`
    void engine('worlds.pulse.record', {
      saveId: scene.saveId,
      beat: {
        placeKey: parsed.placeKey,
        mapId: scene.mapId ?? undefined,
        category: 'travel',
        actor: playerSheet
          ? { kind: 'sheet', id: playerSheet, name: playerSheet }
          : { kind: 'world', id: 'user', name: 'Player' },
        origin: { kind: 'user', ...(playerSheet ? { asSheet: playerSheet } : {}) },
        summary,
        details: {
          source: 'chat_place_picker',
          fromPlace: scene.placeKey ?? null,
          toPlace: parsed.placeKey,
          stagePlaceRef: nextPlaceRef
        },
        notifyDm: Boolean(scene.notifyDmImmediately)
      }
    }).catch(noteFailure('worlds', 'Could not record WorldPulse location beat'))
  }
}

/**
 * Compact 1-click Place Stage switcher button for the Chat top bar (right beside `BackdropButton`)
 * and Cinema Chat rail. Works even on a brand-new chat (auto-creates the session when you pick a Place).
 */
export function ChatPlaceButton({
  sessionId,
  conv,
  trigger
}: {
  sessionId: string | null
  conv?: Conversation | null
  trigger?: ReactNode
}) {
  const { scene, placeRef, resolved, isLiveWorld } = useSessionPlaceStage(sessionId)
  const { parsed, canonicalValue, createWorldId, selectedPlace, options, createNewPlace } =
    usePlaceStageCatalog(placeRef, scene?.worldId ?? null)

  const label = resolved?.placeName ?? null

  const handlePick = async (ref: string | null) => {
    try {
      let targetId = sessionId
      if (!targetId) {
        if (!ref || !conv) return
        targetId = await useSessions.getState().ensureSession(conv)
      }
      await applyChatPlaceStage({
        sessionId: targetId,
        scene,
        prevPlaceName: resolved?.placeName ?? null,
        nextPlaceRef: ref
      })
    } catch (err) {
      toast.error('Could not change Place Stage', errorText(err))
    }
  }

  return (
    <Popover
      title={isLiveWorld ? 'Scene Place (Live World)' : 'Place Stage (Scene Dressing)'}
      trigger={
        trigger ?? (
          <span
            className={cn(
              'inline-flex h-7 items-center gap-1.5 border px-2 font-ui text-[11px] transition-colors cursor-pointer',
              label
                ? 'border-accent/55 bg-accent/12 text-ink hover:border-accent'
                : 'border-line/60 text-dim hover:border-line hover:text-ink'
            )}
            title={
              label
                ? `Active Place: ${label} (${isLiveWorld ? 'Live World — switching records a WorldPulse Beat' : 'Standalone scene dressing'})`
                : 'Set Place Stage for this chat'
            }
          >
            <MapPin className={cn('h-3.5 w-3.5 shrink-0', label ? 'text-accent' : 'text-dim')} />
            <span className="max-w-[140px] truncate">{label ?? 'Place'}</span>
          </span>
        )
      }
    >
      {(close) => (
        <div className="flex w-[min(24rem,92vw)] flex-col gap-2 p-2.5">
          <div className="flex items-center justify-between gap-2 border-b border-line/40 pb-1.5">
            <span className="font-label text-[10px] font-bold caps-10 text-accent-soft">
              {isLiveWorld ? 'Live World Place' : 'Place Stage'}
            </span>
            <div className="flex items-center gap-1">
              {createWorldId && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Plus className="h-3.5 w-3.5" />}
                  onClick={() => {
                    close()
                    createNewPlace((ref) => void handlePick(ref))
                  }}
                >
                  New
                </Button>
              )}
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
          <BrowseList
            options={options}
            value={canonicalValue}
            placeholder="Filter places across all worlds…"
            clearLabel="No Place Stage"
            onPick={(ref) => {
              void handlePick(ref)
              close()
            }}
            onClear={() => {
              void handlePick(null)
              close()
            }}
          />
          <p className="font-ui text-[10.5px] leading-snug text-dim">
            {isLiveWorld
              ? 'Live World chat: switching Places updates the room visuals and records a Beat on World Pulse.'
              : 'Standalone chat: loads the Place as visual scene dressing without affecting any world save.'}
          </p>
        </div>
      )}
    </Popover>
  )
}

/**
 * Renders a Place's interactive `StageProp[]` over Chat (Default, Tabletop, Cinema).
 * - Local visuals, SFX, hover states, and local flag toggles ALWAYS work (including in standalone scene-dressing chats).
 * - World/game mutations and `WorldPulse` Beats only fire when bound to a live World Save;
 *   in standalone chats, world mutations gracefully no-op without error.
 */
export function ChatPlaceStageProps({ sessionId }: { sessionId: string | null }) {
  const { scene, resolved, isLiveWorld } = useSessionPlaceStage(sessionId)
  const liveEdit = useLiveStageEdit((s) => s.active)
  const isEditingLive = Boolean(
    liveEdit && resolved && liveEdit.worldId === resolved.worldId && liveEdit.placeKey === resolved.placeKey
  )
  const [localFlags, setLocalFlags] = useState<Record<string, string | number | boolean>>({})
  const props = resolved?.stage?.props

  const handleInteract = useCallback(
    (prop: StageProp) => {
      const ix = prop.interaction
      if (!ix) return
      // Always apply local flag toggles/sets so props (like levers or hidden items) visually react in standalone mode too.
      if (ix.mutations?.length) {
        setLocalFlags((prev) => {
          const next = { ...prev }
          applyStandaloneFlagMutations(ix.mutations!, (key, value) => {
            if (value === null) {
              delete next[key]
            } else {
              next[key] = value
            }
          })
          return next
        })
      }

      // Run Storyboard right over this Chat and return straight back when it finishes
      if (ix.mode === 'run_storyboard' && ix.storyboardId) {
        const propLabel = prop.label?.trim() || prop.text?.trim() || 'stage element'
        useChatStoryboards.getState().launch(ix.storyboardId, 'in_chat', {
          propLabel,
          ...(resolved?.placeKey ? { placeKey: resolved.placeKey } : {})
        })
      }

      // Standalone chat = scene dressing only: gracefully no-op world mutations & WorldPulse writes.
      if (!isLiveWorld || !scene?.saveId) return

      const propLabel = prop.label?.trim() || prop.text?.trim() || 'stage prop'
      const summary = ix.actionText?.trim() || `Interacted with ${propLabel}`
      const playerSheet = scene.playerSheet || null

      // Record a rich Beat on the WorldPulse so the DM/Agent knows before its next turn.
      void engine('worlds.pulse.record', {
        saveId: scene.saveId,
        beat: {
          placeKey: resolved?.placeKey ?? scene.placeKey ?? undefined,
          mapId: scene.mapId ?? undefined,
          category: 'prop',
          actor: playerSheet
            ? { kind: 'sheet', id: playerSheet, name: playerSheet }
            : { kind: 'world', id: 'user', name: 'Player' },
          origin: { kind: 'user', ...(playerSheet ? { asSheet: playerSheet } : {}) },
          summary,
          details: {
            propId: prop.id,
            propLabel,
            mode: ix.mode,
            ...(ix.actionText ? { actionText: ix.actionText } : {}),
            ...(ix.mutations?.length ? { mutations: ix.mutations } : {})
          },
          notifyDm: Boolean(scene.notifyDmImmediately)
        }
      }).catch(noteFailure('worlds', 'Could not record WorldPulse beat'))
    },
    [isLiveWorld, scene, resolved?.placeKey]
  )

  if (!props?.length) return null

  return (
    <>
      <StagePropsLayer
        props={props}
        zBand="behind_cast"
        triggerKey={resolved?.placeKey ?? 'chat-stage'}
        flags={localFlags}
        editorMode={isEditingLive}
        selectedPropId={isEditingLive ? liveEdit?.selectedPropId ?? null : null}
        onSelectProp={isEditingLive ? liveEdit?.onSelectProp : undefined}
        onMoveResizeProp={isEditingLive ? liveEdit?.onMoveResizeProp : undefined}
        onInteract={handleInteract}
        className={isEditingLive ? 'z-[24]' : 'z-[2]'}
      />
      <StagePropsLayer
        props={props}
        zBand="over_cast"
        triggerKey={resolved?.placeKey ?? 'chat-stage'}
        flags={localFlags}
        editorMode={isEditingLive}
        selectedPropId={isEditingLive ? liveEdit?.selectedPropId ?? null : null}
        onSelectProp={isEditingLive ? liveEdit?.onSelectProp : undefined}
        onMoveResizeProp={isEditingLive ? liveEdit?.onMoveResizeProp : undefined}
        onInteract={handleInteract}
        className={isEditingLive ? 'z-[25]' : 'z-[5]'}
      />
      <StagePropsLayer
        props={props}
        zBand="over_ui"
        triggerKey={resolved?.placeKey ?? 'chat-stage'}
        flags={localFlags}
        editorMode={isEditingLive}
        selectedPropId={isEditingLive ? liveEdit?.selectedPropId ?? null : null}
        onSelectProp={isEditingLive ? liveEdit?.onSelectProp : undefined}
        onMoveResizeProp={isEditingLive ? liveEdit?.onMoveResizeProp : undefined}
        onInteract={handleInteract}
        className="z-[26]"
      />
    </>
  )
}
