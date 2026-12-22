import { SignalPayload, type PayloadField } from '../../core'
import { CLASS_TEMPLATES } from '../../templateKinds'

/** It, or one of its classes, gained levels. */
export class LevelPayload extends SignalPayload {
  static readonly LABEL: string = 'Level up'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    level: { kind: 'number', label: 'Level', description: 'The level reached.', default: 0 },
    previous: { kind: 'number', label: 'Previous', description: 'The level before.', default: 0 },
    levelsGained: { kind: 'number', label: 'Levels gained', description: 'How many levels at once.', default: 0 },
    reason: { kind: 'text', label: 'Reason', description: 'Why.', default: '' },
    unspent: { kind: 'number', label: 'Unspent', description: 'Character levels not yet spent on a class.', default: 0 },
    classId: { kind: 'template', templateKind: CLASS_TEMPLATES, label: 'Class', description: 'The class that levelled, on a class level.', default: '' },
    label: { kind: 'text', label: 'Class name', description: 'That class\'s name.', default: '' },
    rewards: { kind: 'list', label: 'Rewards', description: 'The rewards reached.', default: [] }
  }

  declare level: number
  declare previous: number
  declare levelsGained: number
  declare reason: string
  declare unspent: number
  declare classId: string
  declare label: string
  declare rewards: string[]
}
