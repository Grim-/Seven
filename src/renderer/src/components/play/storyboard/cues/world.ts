import type { EffectOutcome, ViewEvent } from '@shared/effects'
import { toast } from '../../../../store/toasts'
import { triggerOutcomeVfx } from '../../../vfx'
import { playViewEvents } from '../../viewActs'
import { registerRunCue } from './registry'

interface OutcomeCue {
  outcome?: EffectOutcome
  targets?: (string | null)[]
}

interface ViewCue {
  events?: ViewEvent[]
  title?: string
  world?: string
}

interface ToastCue {
  tone?: 'info' | 'success' | 'error'
  title?: string
  text?: string
}

registerRunCue('outcome', (data) => {
  const cue = data as OutcomeCue
  if (cue.outcome) triggerOutcomeVfx(cue.outcome, cue.targets ?? [])
})

registerRunCue('view', async (data, ctx) => {
  const cue = data as ViewCue
  if (!cue.events?.length) return
  await playViewEvents(cue.events, cue.title || ctx.title, cue.world ?? ctx.world)
})

registerRunCue('toast', (data, ctx) => {
  const cue = data as ToastCue
  const title = cue.title || ctx.title
  if (cue.tone === 'error') toast.error(title, cue.text)
  else if (cue.tone === 'success') toast.success(title, cue.text)
  else toast.info(title, cue.text)
})
