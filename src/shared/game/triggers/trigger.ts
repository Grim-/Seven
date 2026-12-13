import type { ShapeForm } from '@shared/shapes'
import { cleanComponents, cleanInteractionPoints } from '../core/params'
import type { ComponentDef } from '../core/registry'
import {
  cleanStoryboardBinding,
  storyboardBindingLabel,
  type Storyboard,
  type StoryboardBinding
} from '../storyboards'

export type TriggerFires = 'enter' | 'interact'

export interface TriggerDef extends StoryboardBinding {
  id: string
  name: string
  shape: ShapeForm
  fires: TriggerFires
  once: boolean
  needsItem: string
  needsFlag: string
  hiddenIfFlag?: string
  setsFlag: string
  interactionPoints?: ComponentDef[]
  comps: ComponentDef[]
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {}
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export function cleanTrigger(raw: unknown, shape: ShapeForm | null, worldId = ''): TriggerDef | null {
  const v = obj(raw)
  const id = str(v.id).trim()
  if (!shape || !id) return null

  const binding = cleanStoryboardBinding(v, worldId, `trig_${id}`)
  const hiddenIfFlag = str(v.hiddenIfFlag).trim()

  return {
    id,
    name: str(v.name).trim() || 'Trigger',
    shape,
    fires: v.fires === 'enter' || v.fires === 'interact' ? v.fires : 'interact',
    once: v.once === true,
    needsItem: str(v.needsItem).trim(),
    needsFlag: str(v.needsFlag).trim(),
    ...(hiddenIfFlag ? { hiddenIfFlag } : {}),
    setsFlag: str(v.setsFlag).trim(),
    ...binding,
    interactionPoints: cleanInteractionPoints(v.interactionPoints),
    comps: cleanComponents(v.comps)
  }
}

export interface NewTriggerOptions {
  name?: string
  fires?: TriggerFires
  once?: boolean
  storyboardId?: string
  graph?: Storyboard | null
}

export function newTrigger(shape: ShapeForm, opts: NewTriggerOptions = {}): TriggerDef {
  return {
    id: crypto.randomUUID(),
    name: opts.name?.trim() || 'Trigger',
    shape,
    fires: opts.fires ?? 'interact',
    once: opts.once ?? false,
    needsItem: '',
    needsFlag: '',
    setsFlag: '',
    ...(opts.storyboardId ? { storyboardId: opts.storyboardId } : {}),
    ...(opts.graph ? { graph: opts.graph } : {}),
    comps: []
  }
}

export function triggerBadgeLabel(trigger: TriggerDef): string {
  return storyboardBindingLabel(trigger)
}
