import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Pause, X } from 'lucide-react'
import { buildActorStoryVars, type StoryboardPresentation } from '@shared/game/storyboards'
import { getStoryNode } from './storyboard/registry'
import { useScreenRuns, useShowsRun } from './storyboard/screenRuns'
import { StageFxHost } from './storyboard/StageFx'
import { StoryboardEngine } from './storyboard/StoryboardEngine'
import type { HostState, StoryboardRunnerProps } from './storyboard/types'

export type { ChatStoryboardHandoff } from './storyboard/types'

export function StoryboardRunner({
                                   world,
                                   storyboardId,
                                   run = null,
                                   board = null,
                                   onSaveBoard,
                                   sessionId = null,
                                   save,
                                   playerSheet,
                                   playerGame,
                                   catalog,
                                   dayPhase = 'day',
                                   initialVars = null,
                                   startNodeId = null,
                                   restart = false,
                                   launchKey,
                                   mode,
                                   onComplete,
                                   onChatHandoff,
                                   onCancel,
                                   onFinish
                                 }: StoryboardRunnerProps) {
  const [expandedToStage, setExpandedToStage] = useState(false)
  const host: HostState = {
    world,
    storyboardId,
    run,
    board,
    onSaveBoard,
    sessionId,
    save,
    playerSheet,
    playerGame,
    catalog,
    dayPhase,
    startNodeId,
    restart,
    onComplete,
    onChatHandoff,
    onCancel,
    onFinish
  }

  const hostRef = useRef(host)
  hostRef.current = host
  const initialVarsRef = useRef(initialVars)
  initialVarsRef.current = initialVars

  const [vm, setVm] = useState(() => new StoryboardEngine(hostRef.current, initialVarsRef.current))
  vm.updateHost(host)

  useEffect(() => {
    setExpandedToStage(false)
    const instance = new StoryboardEngine(hostRef.current, initialVarsRef.current)
    setVm(instance)
    void instance.start()
    return () => instance.dispose()
  }, [world, storyboardId, board?.id, run?.id, launchKey])

  const snap = useSyncExternalStore(vm.subscribe, vm.getSnapshot)
  const showsRun = useShowsRun(world.trim() || sessionId || 'chat', snap.runRef?.id ?? null)
  const pauseRequest = useScreenRuns((s) => s.pauseRequest)
  useEffect(() => {
    if (!pauseRequest || pauseRequest !== snap.runRef?.id) return
    useScreenRuns.setState({ pauseRequest: null })
    vm.pause()
  }, [pauseRequest, snap.runRef?.id, vm])
  const mergedFlags = useMemo(() => {
    const raw = { ...(save?.flags ?? {}), ...snap.localFlags }
    const actorVars = buildActorStoryVars({
      playerSheet,
      party: save?.party,
      flags: raw
    })
    return { ...actorVars, ...raw }
  }, [save?.flags, save?.party, playerSheet, snap.localFlags])

  if (!showsRun) return null
  if (!snap.board || !snap.currentNode) return null
  if (!getStoryNode(snap.currentNode.kind)?.Stage) return null

  const effectiveMode: StoryboardPresentation = expandedToStage ? 'stage' : (mode ?? snap.board.presentation ?? 'stage')
  const stageContent = (
    <StageFxHost node={snap.currentNode} tick={snap.stepTick}>
      {(shown, shownKey) => {
        const Stage = getStoryNode(shown.kind)?.Stage
        return Stage ? (
          <Stage
            key={shownKey}
            node={shown}
            engine={vm}
            world={world}
            isStandalone={!world.trim()}
            save={save}
            playerSheet={playerSheet}
            playerGame={playerGame}
            catalog={catalog}
            dayPhase={dayPhase}
            mergedFlags={mergedFlags}
            activeMoodScope={snap.activeMoodScope}
            activeWeather={snap.activeWeather}
          />
        ) : null
      }}
    </StageFxHost>
  )

  if (effectiveMode === 'inline') {
    return (
      <div className="shell-slate relative flex min-h-[300px] max-h-[62vh] w-full flex-col overflow-hidden border border-accent/45 shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line/40 tone-well-80 px-3 py-1.5">
          <span className="truncate font-display text-[12px] font-bold text-ink">{snap.board.title}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Leave this storyboard where it is; resume it from the Storyboards widget"
              onClick={vm.pause}
              className="font-ui text-[10.5px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              Pause
            </button>
            <button
              type="button"
              onClick={() => setExpandedToStage(true)}
              className="font-ui text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
            >
              Full Stage
            </button>
            <button
              type="button"
              onClick={vm.handleExit}
              className="font-ui text-[10.5px] font-semibold text-dim hover:text-ink cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
        <div className="relative flex min-h-0 flex-1 overflow-y-auto">
          {stageContent}
        </div>
      </div>
    )
  }

  const runControls = (
    <div className="absolute left-3 top-3 z-[80] flex items-center gap-1 opacity-60 transition-opacity hover:opacity-100">
      <button
        type="button"
        title="Pause: leave the storyboard where it is and resume it later from the Storyboards widget"
        onClick={vm.pause}
        className="shell-slate flex h-7 items-center gap-1 px-2 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
      >
        <Pause className="h-3 w-3" /> Pause
      </button>
      <button
        type="button"
        title="Exit: stop this storyboard run"
        onClick={vm.handleExit}
        className="shell-slate flex h-7 items-center gap-1 px-2 font-ui text-[11px] font-semibold text-dim hover:text-alert cursor-pointer"
      >
        <X className="h-3 w-3" /> Exit
      </button>
    </div>
  )

  if (expandedToStage) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-bg">
        <button
          type="button"
          onClick={() => setExpandedToStage(false)}
          className="shell-slate fixed right-4 top-3 z-[60] px-2.5 py-1 font-ui text-[11px] font-semibold text-dim hover:text-ink cursor-pointer"
        >
          Back to Inline
        </button>
        <div className="relative flex min-h-0 flex-1">
          {stageContent}
          {runControls}
        </div>
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {stageContent}
      {runControls}
    </div>
  )
}
