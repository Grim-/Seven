import { CheckCircle2, Film } from 'lucide-react'
import type { StoryboardRunResult } from '@shared/game/storyboards'
import type { StoryboardRequestProps, UiRequestState } from '@shared/types'
import { useConversation } from '../../lib/conversation'
import { setChatViewMode } from '../../lib/chatViewMode'
import { failed } from '../../lib/notify'
import { useApp } from '../../store/app'
import { usePlayHandoff } from '../../store/playHandoff'
import { StatusLine, answer, type RequestPlace } from '../../registries/ui-requests'
import { applyChatAtmosphere } from '../backdrop/backdropActions'
import { AnsweringAbove } from '../decisions/AnsweringAbove'
import { StoryboardRunner } from './StoryboardRunner'

function fallbackSummary(props: StoryboardRequestProps, res: StoryboardRunResult): string {
  const lines = res.chronicle.length ? res.chronicle.map((l) => `- ${l}`).join('\n') : ''
  return `[STORYBOARD COMPLETED — ${res.title || props.title}]\n${lines}${res.directive ? `\n\n${res.directive}` : ''}`.trim()
}

/**
 * Native `UiRequestCard` renderer for agent-invoked `run_storyboard` tool calls!
 * Runs the Storyboard interactively right inside the chat turn (inline or expandable to full stage)
 * and resolves the Result Packet (`chronicle`, `vars`, `directive`) directly back to the agent.
 */
export function StoryboardUiRequestCard({ ui, place }: { ui: UiRequestState; place: RequestPlace }) {
  const p = ui.props as StoryboardRequestProps
  const { sessionId } = useConversation()

  if (place === 'inline' && ui.status === 'pending') {
    return <AnsweringAbove tag="Storyboard" question={p.title} />
  }

  if (ui.status !== 'pending') {
    const done = ui.answer as Partial<StoryboardRunResult> | undefined
    return (
      <div className="shell-slate flex flex-col gap-1.5 border-l-2 border-l-accent p-3 text-[12px]">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-display font-bold text-ink">
            {done?.cancelled ? (
              <Film className="h-3.5 w-3.5 text-dim" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5 text-ok" />
            )}
            <span>{p.title}</span>
          </span>
          <StatusLine ui={ui} />
        </div>
        {done?.chronicle && done.chronicle.length > 0 && (
          <ul className="flex flex-col gap-0.5 pl-4 text-[11px] text-dim list-disc">
            {done.chronicle.slice(0, 4).map((line, i) => (
              <li key={i} className="line-clamp-1">{line}</li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  return (
    <StoryboardRunner
      world={p.world ?? ''}
      storyboardId={p.storyboardId}
      sessionId={sessionId}
      save={null}
      playerSheet={null}
      playerGame={null}
      catalog={null}
      initialVars={p.initialVars ?? null}
      mode={p.presentation ?? 'inline'}
      onComplete={(result) => {
        if (result.atmosphere && sessionId && p.world) {
          void applyChatAtmosphere(sessionId, result.atmosphere).catch(failed('Could not apply chat atmosphere'))
        }
        if (result.targetView === 'chat_default') setChatViewMode('default')
        else if (result.targetView === 'chat_tabletop') setChatViewMode('tabletop')
        else if (result.targetView === 'chat_cinema') setChatViewMode('cinema')
        else if (result.targetView === 'play_view') {
          usePlayHandoff.getState().request({
            worldId: result.targetWorldId || p.world || '',
            placeKey: result.targetPlaceKey,
            atmosphere: result.atmosphere,
            openingPrompt: result.directive,
            chronicle: result.includeChronicle ? result.chronicle : undefined
          })
          useApp.getState().setView('play')
        }
        void answer(ui, result, fallbackSummary(p, result))
      }}
      onCancel={() => {
        void answer(
          ui,
          { storyboardId: p.storyboardId, title: p.title, chronicle: [], vars: {}, includeChronicle: false, cancelled: true },
          `Cancelled storyboard "${p.title}".`
        )
      }}
      onFinish={() => undefined}
    />
  )
}
