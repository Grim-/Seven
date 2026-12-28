import type { CardAskProps, UiRequestState } from '@shared/types'
import { StatusLine, answer, later, type RequestPlace } from '../../registries/ui-requests'
import { AnsweringAbove } from '../play/AnsweringAbove'
import { DecisionCardFrame } from '../play/DecisionCardFrame'
import { AttemptPrompt } from './AttemptPrompt'

/** An agent played a card that asks the player what they do. */
export function CardAskCard({ ui, place }: { ui: UiRequestState; place: RequestPlace }) {
  const p = ui.props as CardAskProps
  if (place === 'inline' && ui.status === 'pending') return <AnsweringAbove tag="Card" question={p.question} />
  const open = ui.status === 'pending' || ui.status === 'expired'
  const said = typeof ui.answer === 'string' ? ui.answer : ''
  return (
    <DecisionCardFrame tag="Card" question={p.question} status={<StatusLine ui={ui} />}>
      {open && (
        <AttemptPrompt
          hint={p.hint}
          playLabel="Answer"
          onGo={(text) => void answer(ui, text, `${p.card}\nWhat I do: "${text}"`)}
          onCancel={() => void later(ui, `${p.card}\nI haven't decided what I do yet.`)}
        />
      )}
      {said && <div className="text-[13px] text-ink/90">{said}</div>}
    </DecisionCardFrame>
  )
}
