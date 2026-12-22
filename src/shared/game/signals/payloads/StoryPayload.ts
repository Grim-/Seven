import { SignalPayload, type PayloadField } from '../../core'

/** Something happened in the story to this one. */
export class StoryPayload extends SignalPayload {
  static readonly LABEL: string = 'Story moment'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    tag: { kind: 'text', label: 'Tag', description: 'What kind of moment.', default: '' },
    summary: { kind: 'text', label: 'Summary', description: 'What happened.', default: '' },
    detail: { kind: 'text', label: 'Detail', description: 'More about it.', default: '' },
    flags: { kind: 'record', label: 'Flags', description: 'Story flags it sets for class conditions.', default: {} }
  }

  declare tag: string
  declare summary: string
  declare detail: string
  declare flags: Record<string, unknown>
}
