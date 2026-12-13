import { useEffect, useRef, useState } from 'react'
import type { AffordanceRequest, UiRequestState } from '@shared/types'
import { answer, type RequestPlace } from '../../registries/ui-requests'
import { failed } from '../../lib/notify'
import { Button } from '../ui'
import { doVerb, liveActions } from './verbs/live'

export function AffordanceRequestCard({ ui, place }: { ui: UiRequestState; place: RequestPlace }) {
  const { world, thing, verb } = ui.props as AffordanceRequest
  const [busy, setBusy] = useState(false)
  const sent = useRef(false)
  const pending = ui.status === 'pending'
  const actions = liveActions(world, thing)
  const selected = actions.find(a => a.id === verb)
  useEffect(() => {
    if (!pending || sent.current || place !== 'panel' || selected) return
    sent.current = true
    const result = verb ? 'Action unavailable' : actions.map(({ id, label }) => ({ id, label }))
    void answer(ui, result, JSON.stringify(result)).catch(failed('Could not return actions'))
  }, [ui, place, pending, actions, selected, verb])
  if (!pending || !selected || place !== 'panel') return <span className="text-dim">{selected?.label ?? 'Available actions'}</span>
  const perform = async () => {
    setBusy(true)
    try {
      const label = await doVerb(world, thing, selected.id)
      await answer(ui, label, label)
    } catch (error) {
      failed('Could not perform action')(error)
      await answer(ui, 'Action failed', 'Action failed')
    }
  }
  return <div className="flex gap-2">
    <Button disabled={busy} onClick={() => void perform().catch(failed('Could not return action'))}>{selected.label}</Button>
    <Button disabled={busy} variant="secondary" onClick={() => void answer(ui, null, 'Cancelled').catch(failed('Could not cancel action'))}>Cancel</Button>
  </div>
}
