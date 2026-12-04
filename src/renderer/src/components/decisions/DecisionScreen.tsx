import { Dices, Film, MessageSquare } from 'lucide-react'
import { blankDecision, decisionModeLabel, type StoredDecision } from '@shared/storedDecision'
import { convertDecisionToStoryboard } from '@shared/game/storyboardConverters'
import { Button } from '../ui'
import { engine } from '../../lib/ipc'
import { openEntry } from '../../lib/library'
import { failed } from '../../lib/notify'
import { focusedConversation } from '../../lib/conversation'
import { useSessions } from '../../store/sessions'
import { useApp } from '../../store/app'
import { toast } from '../../store/toasts'
import type { KindScreenProps } from '../../registries/kinds'
import { DecisionEditor } from './DecisionEditor'
import { StoredScreen } from './StoredScreen'

function playInChat(d: StoredDecision) {
  const conv = focusedConversation()
  if (!conv) return toast.info('No chat open', 'Open a chat first, then use the decision.')
  useApp.getState().setView('chat')
  void useSessions.getState().send(conv, `@story_decision:${d.id}`)
}

async function convertToStoryboard(d: StoredDecision) {
  try {
    const graph = convertDecisionToStoryboard(d)
    const saved = await engine('storyboards.save', { world: '', storyboard: graph, previousId: null })
    toast.success('Converted to Storyboard', `Opened "${saved.title}" in the Node Graph Editor.`)
    openEntry('storyboard', saved.id)
  } catch (err) {
    failed('Could not convert decision')(err)
  }
}

export function DecisionScreen(props: KindScreenProps) {
  return (
    <StoredScreen<StoredDecision>
      {...props}
      what="story decision"
      event="decisions.changed"
      get={(id) => engine('decisions.get', { id })}
      save={(decision, previousId) => engine('decisions.save', { decision, previousId })}
      blank={blankDecision}
      badge={decisionModeLabel}
      Editor={DecisionEditor}
      actions={(d, flush) => (
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            icon={<Film />}
            title="Convert this legacy decision into an editable Storyboard Node Graph"
            onClick={() => void flush().then(() => convertToStoryboard(d))}
          >
            To Storyboard Graph
          </Button>
          <Button size="sm" variant="primary" icon={d.mode === 'roll' ? <Dices /> : <MessageSquare />} onClick={() => void flush().then(() => playInChat(d))}>
            {d.mode === 'roll' ? `Roll d${d.die}` : 'Pick'}
          </Button>
        </div>
      )}
    />
  )
}
