import { registerComponent, type Verb } from '../../core'
import { BUFF_TEMPLATES } from '../../templateKinds'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

export class ShortRest extends WorldPiece {
  static readonly type: string = 'world.shortRest'
  static readonly DESCRIPTION: string = 'The party takes a short rest (e.g. via a camp item or trigger): advances the clock, refills short-rest pools, and rolls an ambush check if in an unsafe area.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    safe: { kind: 'flag' as const, default: false, description: 'If true, skips unsafe-area ambush checks.' },
    ambushModifier: { kind: 'number' as const, default: 1, min: 0, max: 3, description: 'Multiplier on unsafe-area ambush chance (e.g. 0.5 for a concealed tent).' },
    label: { kind: 'text' as const, default: 'Field Camp', description: 'Label for this rest.' }
  }
  static readonly SENTENCE: string = 'Take a short rest'
  static readonly ICON: string = 'Flame'

  affordances(): Verb[] {
    return [{ id: 'world.rest', label: 'Short rest at {name}', rank: 20 }]
  }

  handle(event: ActionEvent): void {
    const p = this.params
    this.send(event, 'short_rest', {
      safe: p.safe === true,
      ambushModifier: Number(p.ambushModifier ?? 1),
      label: String(p.label || 'Field Camp')
    })
    this.report(event, {}, 'Short rest.')
    this.next(event)
  }
}

export class LongRest extends WorldPiece {
  static readonly type: string = 'world.longRest'
  static readonly DESCRIPTION: string = 'The party takes a long rest (e.g. via a tent/bedroll or trigger): advances the clock, refills pools, optionally sets respawn, and rolls an ambush check if unsafe.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    safe: { kind: 'flag' as const, default: false, description: 'If true, avoids camp ambushes and applies the Well Rested buff.' },
    setsRespawn: { kind: 'flag' as const, default: false, description: 'If true, sets the party respawn point here.' },
    ambushModifier: { kind: 'number' as const, default: 1, min: 0, max: 3, description: 'Multiplier on unsafe-area ambush chance (e.g. 0.6 for a quality tent).' },
    wellRestedBuff: { kind: 'template' as const, templateKind: BUFF_TEMPLATES, default: '', description: 'Optional buff granted on completing this rest.' },
    label: { kind: 'text' as const, default: 'Camp', description: 'Label shown if this sets a respawn point.' }
  }
  static readonly SENTENCE: string = 'Take a long rest'
  static readonly ICON: string = 'Moon'

  affordances(): Verb[] {
    return [{ id: 'world.rest', label: 'Long rest at {name}', rank: 20 }]
  }

  handle(event: ActionEvent): void {
    const p = this.params
    this.send(event, 'long_rest', {
      safe: p.safe === true,
      setsRespawn: p.setsRespawn === true,
      ambushModifier: Number(p.ambushModifier ?? 1),
      wellRestedBuff: String(p.wellRestedBuff || ''),
      label: String(p.label || 'Camp')
    })
    this.report(event, {}, 'Long rest.')
    this.next(event)
  }
}

export class RestPoint extends WorldPiece {
  static readonly type: string = 'world.restPoint'
  static readonly LABEL: string = 'Rest Point'
  static readonly DESCRIPTION: string = 'A safe rest point on a map object or character (bed, inn hearth, sanctuary). Opens the in-Play Rest dialog, sets the party respawn point, grants Well Rested, and avoids camp ambushes.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    label: { kind: 'text' as const, default: 'Safe Rest Point', description: 'Name shown in the Rest dialog and as your Respawn Point (e.g. "The Rusty Anchor").' },
    allowShort: { kind: 'flag' as const, default: true, description: 'Allow taking a Short Rest here.' },
    allowLong: { kind: 'flag' as const, default: true, description: 'Allow taking a Long Rest here.' },
    costGold: { kind: 'number' as const, default: 0, min: 0, description: 'Optional gold cost for a Long Rest (e.g. inn room fee).' },
    setsRespawn: { kind: 'flag' as const, default: true, description: 'Save this location as the party respawn point on Long Rest.' },
    wellRestedBuff: { kind: 'template' as const, templateKind: BUFF_TEMPLATES, default: 'well_rested', description: 'Buff applied when completing a safe Long Rest here.' },
    safe: { kind: 'flag' as const, default: true, description: 'Safe rest points avoid camp ambush events.' }
  }
  static readonly SENTENCE: string = 'Rest at {label}'
  static readonly ICON: string = 'BedDouble'

  affordances(): Verb[] {
    return [{ id: 'world.rest', label: 'Rest at {name}', rank: 20 }]
  }

  handle(event: ActionEvent): void {
    const p = this.params
    this.send(event, 'open_rest_point', {
      label: String(p.label || 'Safe Rest Point'),
      allowShort: p.allowShort !== false,
      allowLong: p.allowLong !== false,
      costGold: Math.max(0, Number(p.costGold ?? 0)),
      setsRespawn: p.setsRespawn !== false,
      wellRestedBuff: String(p.wellRestedBuff ?? 'well_rested'),
      safe: p.safe !== false
    })
    this.report(event, {}, `Rest point: ${String(p.label || 'Safe Rest Point')}.`)
    this.next(event)
  }
}

registerComponent(ShortRest)
registerComponent(LongRest)
registerComponent(RestPoint)
