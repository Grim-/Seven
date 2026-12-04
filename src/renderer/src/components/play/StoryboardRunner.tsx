import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { StoryboardPresentation } from '@shared/game/storyboards'
import { WeatherCanvasLayer } from './hud/WeatherCanvasLayer'
import { getStoryNode } from './storyboard/registry'
import { StageFxHost } from './storyboard/StageFx'
import { StoryboardEngine } from './storyboard/StoryboardEngine'
import type { HostState, StoryboardRunnerProps } from './storyboard/types'

export type { ChatStoryboardHandoff } from './storyboard/types'

export function StoryboardRunner({
                                   world,
                                   storyboardId,
                                   sessionId = null,
                                   save,
                                   playerSheet,
                                   playerGame,
                                   catalog,
                                   dayPhase = 'day',
                                   initialVars = null,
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
    sessionId,
    save,
    playerSheet,
    playerGame,
    catalog,
    dayPhase,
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
  }, [world, storyboardId])

  const snap = useSyncExternalStore(vm.subscribe, vm.getSnapshot)
  const mergedFlags = useMemo(() => ({ ...(save?.flags ?? {}), ...snap.localFlags }), [save?.flags, snap.localFlags])

  if (!snap.board || !snap.currentNode) return null
  if (!getStoryNode(snap.currentNode.kind)?.Stage) return null

  const effectiveMode: StoryboardPresentation = expandedToStage ? 'stage' : (mode ?? snap.board.presentation ?? 'stage')
  const stageContent = (
    <StageFxHost node={snap.currentNode} tick={snap.stepTick}>
      {(shown, shownKey) => {
        const Stage = getStoryNode(shown.kind)?.Stage
        const weather = shown.data.weather ?? snap.activeWeather
        return Stage ? (
          <>
            <Stage
              key={shownKey}
              node={shown}
              engine={vm}
              world={world}
              isStandalone={!world.trim()}
              playerSheet={playerSheet}
              playerGame={playerGame}
              catalog={catalog}
              dayPhase={dayPhase}
              mergedFlags={mergedFlags}
              activeMoodScope={snap.activeMoodScope}
            />
            {weather && <WeatherCanvasLayer weatherId={weather} />}
          </>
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
        </div>
      </div>
    )
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      {stageContent}
    </div>
  )
}
