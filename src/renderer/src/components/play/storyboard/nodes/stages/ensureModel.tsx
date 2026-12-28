import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, ChevronRight, Cpu, Loader2, Play, Settings } from 'lucide-react'
import { interpolateStoryVars } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { failed } from '../../../../../lib/notify'
import { useAgents } from '../../../../../store/agents'
import { useApp } from '../../../../../store/app'
import { isRunnable, modelName, sortModels, useModels } from '../../../../../store/models'
import { useSessions } from '../../../../../store/sessions'
import { Button } from '../../../../ui'
import { loadingLabel, useModelLoad } from '../../../../models/modelLoad'
import { itemProgress, workAmount } from '../../../../work/shownWork'
import { InkStroke } from '../../../../play/hud/InkStroke'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import type { StageProps } from '../../types'

export function useAgentModelReadiness(explicitAgentId?: string | null, preferredModelId?: string | null) {
  const agents = useAgents((s) => s.list)
  const defaultAgentId = useSessions((s) => s.defaultAgentId)
  const models = useModels((s) => s.list)
  const host = useModels((s) => s.host)
  const loadModel = useModels((s) => s.load)

  const resolvedAgentId = explicitAgentId?.trim() || defaultAgentId
  const agent = useMemo(
    () => agents.find((a) => a.id === resolvedAgentId) ?? agents[0] ?? null,
    [agents, resolvedAgentId]
  )
  const agentModel = useMemo(
    () => (agent?.modelId ? models.find((m) => m.id === agent.modelId) ?? null : null),
    [agent?.modelId, models]
  )
  const isRemote = Boolean(agentModel?.remote)
  const runnableLocal = useMemo(
    () => sortModels(models.filter((m) => !m.remote && isRunnable(m)), host.modelId),
    [models, host.modelId]
  )
  const desiredLocalId = useMemo(() => {
    if (preferredModelId && runnableLocal.some((m) => m.id === preferredModelId)) return preferredModelId
    if (agent?.modelId && !isRemote && runnableLocal.some((m) => m.id === agent.modelId)) return agent.modelId
    if (host.modelId && runnableLocal.some((m) => m.id === host.modelId)) return host.modelId
    return runnableLocal[0]?.id ?? ''
  }, [preferredModelId, agent?.modelId, isRemote, host.modelId, runnableLocal])

  const localReady =
    host.status === 'ready' &&
    Boolean(host.modelId) &&
    (!preferredModelId || host.modelId === preferredModelId)
  const ready = isRemote || localReady
  const loading = !isRemote && host.status === 'loading'
  const activeLabel = isRemote
    ? (agentModel?.name ?? agent?.modelId ?? 'Remote Model')
    : modelName(models, host.modelId)

  return {
    agent,
    resolvedAgentId: agent?.id ?? resolvedAgentId,
    isRemote,
    runnableLocal,
    desiredLocalId,
    ready,
    loading,
    host,
    activeLabel,
    loadModel
  }
}

/**
 * Interactive Model Spool-Up Gate stage node (`ensure_model`).
 * Checks whether the target agent's model (remote or local host) is loaded and ready.
 * When unloaded, shows a clean visual model loader with live progress and auto-advances
 * the instant the model reaches `ready`.
 */
function EnsureModelStage({
  node,
  engine: vm,
  mergedFlags,
  dayPhase,
  activeMoodScope,
  activeWeather
}: StageProps) {
  const d = node.data
  const targetAgentId = d.agentId || vm.activeAgentId || ''
  const {
    agent,
    isRemote,
    runnableLocal,
    desiredLocalId,
    ready,
    loading,
    host,
    activeLabel,
    loadModel
  } = useAgentModelReadiness(targetAgentId, d.modelId)

  const [pickedId, setPickedId] = useState('')
  const autoLoadFiredRef = useRef(false)
  const advancedRef = useRef(false)
  const selectedId = pickedId && runnableLocal.some((m) => m.id === pickedId) ? pickedId : desiredLocalId

  const advance = () => {
    if (advancedRef.current) return
    advancedRef.current = true
    vm.advanceFromStage(node, 'next')
  }

  // Auto-advance immediately if already ready (or once spool-up finishes)
  useEffect(() => {
    if (!ready) return
    if (d.skipIfReady !== false || d.autoContinue !== false) {
      const timer = window.setTimeout(() => advance(), 220)
      return () => window.clearTimeout(timer)
    }
    return undefined
  }, [ready, d.skipIfReady, d.autoContinue])

  // Auto-load local model if requested and not already ready/loading
  useEffect(() => {
    if (autoLoadFiredRef.current || ready || loading || isRemote) return
    if (d.autoLoadModel === false || !selectedId) return
    autoLoadFiredRef.current = true
    void loadModel(selectedId).catch(failed('Could not load model'))
  }, [ready, loading, isRemote, d.autoLoadModel, selectedId, loadModel])

  const caption = interpolateStoryVars(
    d.caption?.trim() || 'Preparing the AI model before continuing…',
    mergedFlags
  )
  const load = useModelLoad(host.modelId)

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      darken="medium"
      className="flex h-full w-full items-center justify-center p-6"
    >
      <div className="shell-slate relative z-10 flex w-full max-w-xl flex-col gap-4 border-l-2 border-l-tint-cyan p-5 font-ui shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center border',
                ready
                  ? 'border-ok/60 bg-ok/15 text-ok'
                  : loading
                    ? 'border-tint-cyan/60 bg-tint-cyan/15 text-tint-cyan'
                    : 'border-accent/60 bg-accent/15 text-accent'
              )}
            >
              {ready ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : loading ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Cpu className="h-5 w-5" />
              )}
            </span>
            <div className="flex flex-col">
              <span className="font-label text-[9.5px] font-bold caps-12 text-tint-cyan">
                {agent ? `Agent · ${agent.name}` : 'Model Spool-Up Gate'}
              </span>
              <h2 className="font-display text-[19px] font-bold text-ink">{node.title || 'Spool Up Model'}</h2>
            </div>
          </div>
          <span
            className={cn(
              'shrink-0 border px-2 py-0.5 font-label text-[9.5px] font-bold caps-10',
              ready
                ? 'border-ok/50 bg-ok/12 text-ok'
                : loading
                  ? 'border-tint-cyan/50 bg-tint-cyan/12 text-tint-cyan'
                  : 'border-line/60 tone-well-70 text-dim'
            )}
          >
            {ready ? 'READY' : loading ? loadingLabel(load).toUpperCase() : 'UNLOADED'}
          </span>
        </div>

        <p className="text-[12.5px] leading-relaxed text-dim">{caption}</p>

        {loading && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-ink">Loading {modelName(useModels.getState().list, host.modelId || selectedId)}…</span>
              {load && workAmount(load) && <span className="font-data text-tint-cyan">{workAmount(load)}</span>}
            </div>
            <InkStroke value={load ? itemProgress(load) : null} className="w-full" />
          </div>
        )}

        {host.error && !ready && !loading && (
          <div className="flex items-start gap-2 border border-alert/50 bg-alert/10 p-2.5 text-[11.5px] text-alert">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{host.error}</span>
          </div>
        )}

        {!ready && !isRemote && runnableLocal.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Choose Local Model</span>
            <div className="grid max-h-44 grid-cols-1 gap-1 overflow-y-auto pr-1">
              {runnableLocal.map((m) => {
                const picked = m.id === selectedId
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={loading}
                    onClick={() => setPickedId(m.id)}
                    className={cn(
                      'flex items-center justify-between gap-2 border px-2.5 py-1.5 text-left transition-colors cursor-pointer disabled:opacity-50',
                      picked
                        ? 'border-tint-cyan bg-tint-cyan/15 text-ink'
                        : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                    )}
                  >
                    <span className="truncate font-display text-[12px] font-semibold text-ink">{m.name}</span>
                    {m.quant && <span className="shrink-0 font-data text-[10px] text-faint">{m.quant}</span>}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {!ready && !isRemote && runnableLocal.length === 0 && (
          <div className="flex items-center justify-between gap-3 border border-line/50 tone-well-70 p-3 text-[12px] text-dim">
            <span>No runnable local models found. Configure a local or remote model in Models.</span>
            <Button
              size="sm"
              variant="secondary"
              icon={<Settings className="h-3.5 w-3.5" />}
              onClick={() => useApp.getState().setView('models')}
            >
              Open Models
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-line/40 pt-3">
          <span className="truncate font-ui text-[11px] text-dim">
            {ready ? `Active: ${activeLabel}` : 'Waiting for model readiness…'}
          </span>
          <div className="flex items-center gap-2">
            {!ready && !isRemote && selectedId && (
              <Button
                size="sm"
                variant="primary"
                disabled={loading}
                icon={loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                onClick={() => void loadModel(selectedId).catch(failed('Could not load model'))}
              >
                {loading ? loadingLabel(load) : 'Load Model'}
              </Button>
            )}
            {ready && (
              <Button
                size="sm"
                variant="primary"
                icon={<ChevronRight className="h-3.5 w-3.5" />}
                onClick={advance}
              >
                Continue
              </Button>
            )}
          </div>
        </div>
      </div>
    </StageShell>
  )
}

registerStoryNode({
  kind: 'ensure_model',
  Stage: EnsureModelStage
})
