import { useCallback, useEffect, useState } from 'react'
import { Sparkles, UserPlus } from 'lucide-react'
import type { Catalog, EntityRecord } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { nextNodeForPort, type Storyboard, type StoryNode, type StoryScrollChoice } from '@shared/game/storyboards'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { EntryPicker } from '../library/EntryPicker'
import { Markdown } from '../chat/Markdown'
import { MoodGlow } from '../shell/MoodGlow'
import { openMetaScene } from '../worldEvents/useMetaScene'
import { useDialogue } from './dialogue/dialogueStore'
import { bringHere } from './bringHere'
import { STAGE_DIRECTION_SPEAKER } from './hud/AgentNarrationStream'
import { zoneMoodLight } from './hud/RegionBanner'
import { StageBackdrop, type StageDayPhase } from './stageVisuals'
import { StoryScrollView } from './StoryScrollView'

interface StoryboardRunnerProps {
  world: string
  storyboardId: string
  save: GameSave | null
  playerSheet: string | null
  playerGame: EntityRecord | null
  catalog: Catalog | null
  dayPhase?: StageDayPhase
  onFinish: () => void
}

/**
 * Full-viewport Play View Storyboard Graph Runner.
 * Walks a `Storyboard` graph node-by-node: fade-black curtains, illustrated comic narration,
 * *Pathfinder: WOTR* branching Story Scrolls, preset / DM-synthesized character setup,
 * actor movement, Hades dialogue handoff, Meta-Event confrontation, atmosphere shifts, and atomic `WorldMutation[]`.
 */
export function StoryboardRunner({
  world,
  storyboardId,
  save,
  playerSheet,
  playerGame,
  catalog,
  dayPhase = 'day',
  onFinish
}: StoryboardRunnerProps) {
  const [board, setBoard] = useState<Storyboard | null>(null)
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null)
  const [curtainReady, setCurtainReady] = useState(false)
  const [synthPrompt, setSynthPrompt] = useState('')
  const [pickingPreset, setPickingPreset] = useState(false)

  useEffect(() => {
    let alive = true
    void engine('storyboards.get', { world, id: storyboardId })
      .then((loaded) => {
        if (!alive) return
        if (!loaded || !loaded.nodes.length) {
          onFinish()
          return
        }
        setBoard(loaded)
        setCurrentNodeId(loaded.entryNodeId || loaded.nodes[0].id)
      })
      .catch((err) => {
        failed('Could not load storyboard')(err)
        onFinish()
      })
    return () => {
      alive = false
    }
  }, [world, storyboardId, onFinish])

  const currentNode: StoryNode | null = board && currentNodeId ? (board.nodes.find((n) => n.id === currentNodeId) ?? null) : null

  const completeAndExit = useCallback(() => {
    void engine('storyboards.markCompleted', { world, id: storyboardId }).catch(() => undefined)
    onFinish()
  }, [world, storyboardId, onFinish])

  const advancePort = useCallback(
    (fromNode: StoryNode, portId: string) => {
      if (!board) return
      const next = nextNodeForPort(board, fromNode.id, portId)
      if (!next) {
        completeAndExit()
        return
      }
      setCurrentNodeId(next.id)
    },
    [board, completeAndExit]
  )

  // Auto-executing non-interactive graph nodes (branch, world_mutation, atmosphere, move_actor, dialogue, meta_event, curtain timer)
  useEffect(() => {
    if (!board || !currentNode) return
    setCurtainReady(false)

    if (currentNode.kind === 'curtain') {
      const ms = Math.max(350, currentNode.data.durationMs ?? 900)
      const timer = setTimeout(() => setCurtainReady(true), ms)
      return () => clearTimeout(timer)
    }

    if (currentNode.kind === 'branch') {
      const flagKey = currentNode.data.flag?.trim() || ''
      const val = flagKey ? save?.flags?.[flagKey] : undefined
      const expected = currentNode.data.expected?.trim() ?? ''
      const matched = expected ? String(val ?? '') === expected : Boolean(val)
      advancePort(currentNode, matched ? 'true' : 'false')
      return
    }

    if (currentNode.kind === 'world_mutation') {
      const muts = currentNode.data.mutations ?? []
      void (muts.length
        ? engine('worlds.applyMutations', { world, mutations: muts, actorSheet: playerSheet })
        : Promise.resolve({ applied: 0, log: [] })
      )
        .then((res) => {
          if (res.log.length) toast.info(currentNode.title, res.log.slice(0, 2).join(' · '))
          advancePort(currentNode, 'next')
        })
        .catch((err) => {
          failed('Could not apply storyboard mutations')(err)
          advancePort(currentNode, 'next')
        })
      return
    }

    if (currentNode.kind === 'atmosphere') {
      const weather = currentNode.data.weather || 'clear'
      void engine('worlds.applyMutations', {
        world,
        mutations: [
          {
            kind: 'set_atmosphere',
            weather,
            ...(currentNode.data.moodPreset ? { moodPreset: currentNode.data.moodPreset } : {}),
            ...(currentNode.data.moodStrength !== undefined ? { moodStrength: currentNode.data.moodStrength } : {}),
            ...(currentNode.data.ambientTrack ? { ambientTrack: currentNode.data.ambientTrack } : {})
          }
        ]
      })
        .then(() => advancePort(currentNode, 'next'))
        .catch((err) => {
          failed('Could not shift atmosphere')(err)
          advancePort(currentNode, 'next')
        })
      return
    }

    if (currentNode.kind === 'move_actor') {
      const actorRef = currentNode.data.actorRef?.trim()
      const placeKey = currentNode.data.placeKey?.trim()
      void (actorRef && placeKey
        ? engine('worlds.applyMutations', {
            world,
            mutations: [{ kind: 'move_npc', npcId: actorRef, placeKey, ...(currentNode.data.mapId ? { mapId: currentNode.data.mapId } : {}) }]
          })
        : Promise.resolve({ applied: 0, log: [] })
      )
        .then(() => advancePort(currentNode, 'next'))
        .catch(() => advancePort(currentNode, 'next'))
      return
    }

    if (currentNode.kind === 'dialogue') {
      const speaker = currentNode.data.speakerRef?.trim() || null
      completeAndExit()
      useDialogue.getState().openConversation(speaker, currentNode.title || speaker)
      return
    }

    if (currentNode.kind === 'meta_event') {
      const eventId = currentNode.data.eventId?.trim()
      completeAndExit()
      if (eventId) {
        void openMetaScene(world, eventId).catch(failed('Could not open Meta-Event'))
      }
      return
    }
    return undefined
  }, [board, currentNode, world, playerSheet, save?.flags, advancePort, completeAndExit])

  if (!board || !currentNode) return null

  // 1. CURTAIN BEAT (Fade Black / Fade In / Title Card)
  if (currentNode.kind === 'curtain') {
    return (
      <div
        onClick={() => advancePort(currentNode, 'next')}
        className="relative flex h-full w-full cursor-pointer flex-col items-center justify-center bg-canvas px-8 text-center transition-opacity duration-700 select-none"
      >
        <div className="flex max-w-xl flex-col items-center gap-4">
          {currentNode.data.caption && (
            <p className="font-serif text-[20px] italic leading-relaxed text-ink/90">
              {currentNode.data.caption}
            </p>
          )}
          <span
            className="font-ui text-[11px] font-semibold tracking-widest text-dim transition-opacity duration-500"
            style={{ opacity: curtainReady ? 0.9 : 0.25 }}
          >
            Click to continue
          </span>
        </div>
      </div>
    )
  }

  // 2. ILLUSTRATED NARRATION BEAT
  if (currentNode.kind === 'narration') {
    const moodLight = zoneMoodLight(currentNode.data.moodPreset, 0.35)
    return (
      <div
        onClick={() => advancePort(currentNode, 'next')}
        className="relative flex h-full w-full cursor-pointer flex-col items-center justify-end overflow-hidden bg-bg pb-16 pt-12 px-6 select-none"
      >
        <StageBackdrop backdropImage={currentNode.data.image ?? null} dayPhase={dayPhase} darken="medium" />
        {moodLight && (
          <div className="pointer-events-none absolute inset-0 z-[1] overflow-hidden">
            <MoodGlow light={moodLight} />
          </div>
        )}

        <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col gap-3 border-t-2 border-t-accent px-7 py-6 shadow-2xl">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-[20px] font-bold text-ink">{currentNode.title}</h2>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                completeAndExit()
              }}
              className="text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              Skip
            </button>
          </div>
          <Markdown text={currentNode.data.text || ''} className="font-serif text-[15.5px] leading-relaxed text-ink/92" />
          <div className="flex justify-end pt-1">
            <span className="font-display text-[12px] font-bold text-accent">Continue →</span>
          </div>
        </div>
      </div>
    )
  }

  // 3. PATHFINDER: WOTR ILLUSTRATED STORY SCROLL BEAT
  if (currentNode.kind === 'story_scroll') {
    return (
      <StoryScrollView
        world={world}
        node={currentNode}
        flags={save?.flags ?? {}}
        playerSheet={playerSheet}
        playerGame={playerGame}
        catalog={catalog}
        dayPhase={dayPhase}
        onPickPort={async (portId, choice?: StoryScrollChoice, roll?) => {
          const passed = roll ? roll.passed : true
          if (passed && choice?.mutations?.length) {
            await engine('worlds.applyMutations', {
              world,
              mutations: choice.mutations,
              actorSheet: playerSheet
            }).catch(failed('Could not apply choice outcome'))
          }
          advancePort(currentNode, portId)
        }}
        onImprovise={() => {
          completeAndExit()
          useDialogue.getState().openConversation(STAGE_DIRECTION_SPEAKER, 'Stage Direction')
        }}
        onUpdateImage={(assetId) => {
          const nextBoard: Storyboard = {
            ...board,
            nodes: board.nodes.map((n) =>
              n.id === currentNode.id ? { ...n, data: { ...n.data, image: assetId } } : n
            )
          }
          setBoard(nextBoard)
          void engine('storyboards.save', { world, storyboard: nextBoard, previousId: nextBoard.id }).catch(
            failed('Could not save scroll illustration')
          )
        }}
        onClose={completeAndExit}
      />
    )
  }

  // 4. CHARACTER SETUP BEAT (Pick Preset OR Instruct DM Agent to Synthesize Your Hero)
  if (currentNode.kind === 'character_setup') {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg p-6 select-none">
        <StageBackdrop backdropImage={currentNode.data.image ?? null} dayPhase={dayPhase} darken="deep" />
        <div className="shell-slate relative z-10 flex w-full max-w-2xl flex-col gap-5 border-t-2 border-t-accent p-7 shadow-2xl">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[10px] font-bold caps-8 text-accent">Opening · Character Origin</span>
            <h1 className="font-display text-[24px] font-bold text-ink">{currentNode.title}</h1>
            <p className="font-serif text-[14px] text-dim">
              Choose an existing character sheet to step into, or describe who you are so the DM can weave your origins into the opening.
            </p>
          </div>

          {currentNode.data.allowAgentSynthesis !== false && (
            <div className="flex flex-col gap-2">
              <textarea
                rows={3}
                value={synthPrompt}
                onChange={(e) => setSynthPrompt(e.target.value)}
                placeholder={currentNode.data.promptPlaceholder || 'Describe your character, calling, and past…'}
                className="resize-none border border-line/60 tone-well-80 p-3 font-serif text-[14px] leading-relaxed text-ink focus:border-accent focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (synthPrompt.trim()) {
                      void engine('worlds.applyMutations', {
                        world,
                        mutations: [{ kind: 'set_flag', flag: 'opening_character_prompt', value: synthPrompt.trim() }]
                      }).catch(() => undefined)
                    }
                    advancePort(currentNode, 'next')
                  }}
                  className="shell-slate flex h-9 items-center gap-2 border-l-2 border-l-accent px-4 font-display text-[12.5px] font-bold text-ink hover:text-accent cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-accent" />
                  {synthPrompt.trim() ? 'Weave This Character & Begin →' : 'Continue as Current Hero →'}
                </button>

                {currentNode.data.allowPresets !== false && (
                  <button
                    type="button"
                    onClick={() => setPickingPreset((v) => !v)}
                    className="shell-slate flex h-9 items-center gap-1.5 px-3.5 font-ui text-[12px] font-semibold text-dim hover:text-ink cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Choose Preset Sheet
                  </button>
                )}
              </div>
            </div>
          )}

          {pickingPreset && (
            <div className="max-h-64 overflow-y-auto border border-line/45 tone-well-60 p-2">
              <EntryPicker
                kind="sheet"
                title="Pick Character"
                inline
                onClose={() => setPickingPreset(false)}
                onPick={async (hit) => {
                  try {
                    await engine('worlds.setPlayer', { id: world, sheet: hit.id })
                    await bringHere(world, hit.id)
                    toast.success('Character Chosen', `Playing as ${hit.title}`)
                    setPickingPreset(false)
                    advancePort(currentNode, 'next')
                  } catch (err) {
                    failed('Could not pick character')(err)
                  }
                }}
              />
            </div>
          )}
        </div>
      </div>
    )
  }

  return null
}
