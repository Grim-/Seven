import { registerComponent, type Verb } from '../../core'
import type { ProvidesViews } from '../../interfaces/ProvidesViews'
import type { RestSpot, RestTerms } from '../../interfaces/RestSpot'
import { BUFF_TEMPLATES } from '../../templateKinds'
import { RestPieceView } from '../../views/defs/RestPieceView'
import type { PieceView } from '../../views/PieceView'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

export class ShortRest extends WorldPiece {
  static readonly type: string = 'world.shortRest'
  static readonly DESCRIPTION: string = 'The party takes a short rest: advances the clock, refills short-rest pools, and rolls for an ambush if the area is unsafe.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    safe: { kind: 'flag' as const, default: false, description: 'If true, skips unsafe-area ambush checks.' },
    ambushModifier: { kind: 'number' as const, default: 1, min: 0, max: 3, description: 'Multiplier on unsafe-area ambush chance (e.g. 0.5 for a concealed tent).' },
    label: { kind: 'text' as const, default: 'Field Camp', description: 'Label for this rest.' }
  }
  static readonly SENTENCE: string = 'Take a short rest'
  static readonly AIMS: boolean = false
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
  static readonly DESCRIPTION: string = 'The party takes a long rest: advances the clock, refills pools, can set the respawn point, and rolls for an ambush if the area is unsafe.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    safe: { kind: 'flag' as const, default: false, description: 'If true, avoids camp ambushes and applies the Well Rested buff.' },
    setsRespawn: { kind: 'flag' as const, default: false, description: 'If true, sets the party respawn point here.' },
    ambushModifier: { kind: 'number' as const, default: 1, min: 0, max: 3, description: 'Multiplier on unsafe-area ambush chance (e.g. 0.6 for a quality tent).' },
    wellRestedBuff: { kind: 'template' as const, templateKind: BUFF_TEMPLATES, default: '', description: 'Optional buff granted on completing this rest.' },
    label: { kind: 'text' as const, default: 'Camp', description: 'Label shown if this sets a respawn point.' }
  }
  static readonly SENTENCE: string = 'Take a long rest'
  static readonly AIMS: boolean = false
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

export class RestPoint extends WorldPiece implements RestSpot, ProvidesViews {
  static readonly type: string = 'world.restPoint'
  static readonly LABEL: string = 'Rest Point'
  static readonly DESCRIPTION: string = 'A safe place to rest (a bed, an inn hearth, a sanctuary): resting here sets the party respawn point, can grant Well Rested, and is never ambushed.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    label: { kind: 'text' as const, default: 'Safe Rest Point', description: 'Name of this rest point, also used for the respawn point (e.g. "The Rusty Anchor").' },
    allowShort: { kind: 'flag' as const, default: true, description: 'Allow taking a Short Rest here.' },
    allowLong: { kind: 'flag' as const, default: true, description: 'Allow taking a Long Rest here.' },
    costGold: { kind: 'number' as const, default: 0, min: 0, description: 'Optional gold cost for a Long Rest (e.g. inn room fee).' },
    setsRespawn: { kind: 'flag' as const, default: true, description: 'Save this location as the party respawn point on Long Rest.' },
    wellRestedBuff: { kind: 'template' as const, templateKind: BUFF_TEMPLATES, default: 'well_rested', description: 'Buff applied when completing a safe Long Rest here.' },
    safe: { kind: 'flag' as const, default: true, description: 'Safe rest points avoid camp ambush events.' }
  }
  static readonly SENTENCE: string = 'Rest at {label}'
  static readonly ICON: string = 'BedDouble'

  get restLabel(): string {
    return String(this.params.label ?? '').trim() || (this.entity?.named ?? '')
  }

  get allowShortRest(): boolean {
    return this.params.allowShort !== false
  }

  restTerms(): RestTerms {
    return {
      allowLong: this.params.allowLong !== false,
      costGold: Math.max(0, Number(this.params.costGold ?? 0)),
      setsRespawn: this.params.setsRespawn !== false,
      wellRestedBuff: String(this.params.wellRestedBuff ?? ''),
      safe: this.params.safe !== false
    }
  }

  views(): PieceView[] {
    return [new RestPieceView(this)]
  }

  affordances(): Verb[] {
    return [{ id: 'world.rest', label: 'Rest at {name}', rank: 20 }]
  }

  handle(event: ActionEvent): void {
    const p = this.params
    this.send(event, 'open_rest_point', {
      label: String(p.label ?? '').trim() || (this.entity?.named ?? ''),
      allowShort: p.allowShort !== false,
      allowLong: p.allowLong !== false,
      costGold: Math.max(0, Number(p.costGold ?? 0)),
      setsRespawn: p.setsRespawn !== false,
      wellRestedBuff: String(p.wellRestedBuff ?? ''),
      safe: p.safe !== false
    })
    this.report(event, {}, `Rest point: ${String(p.label ?? '').trim() || (this.entity?.named ?? '')}.`)
    this.next(event)
  }
}

registerComponent(ShortRest)
registerComponent(LongRest)
registerComponent(RestPoint)
