import type { Carrier } from '../interfaces/Carrier'
import type { Animate } from '../interfaces/Animate'
import type { Boardable } from '../interfaces/Boardable'
import { mapPoint } from '../core/params'
import { CHARACTER_TEMPLATES } from '../templateKinds'
import { Component, registerComponent, type ConditionDef, type GameEntity, type TooltipRow, type Verb } from '../core'

export class VesselPort extends Component {
  static readonly type: string = 'vessel.port'
  static readonly LABEL: string = 'Port'
  static readonly ICON: string = 'Anchor'
  static readonly DESCRIPTION: string = 'A place this vessel can sail to.'
  static readonly PARAMS = {
    label: { kind: 'text' as const, default: '', description: 'Name shown on the sail action, e.g. "Saltmarsh harbour".' },
    destination: { kind: 'mapPoint' as const, default: null, description: 'Arrival map and landing point.' },
    passageHours: { kind: 'number' as const, default: 1, min: 0.01, description: 'Journey time between maps at normal travel speed.' }
  }

  canApply(host: Component | GameEntity): true | string {
    return host instanceof Vessel ? true : 'a port belongs inside a Vessel'
  }

  get destination() { return mapPoint(this.params.destination) }
  get passageSeconds(): number { return Number(this.params.passageHours) * 3600 }

  get title(): string {
    return String(this.params.label || this.destination?.place || this.destination?.map || (this.entity?.named ?? ''))
  }
}

export class VesselCrew extends Component {
  static readonly type = 'vessel.crew'
  static readonly LABEL = 'Crew member'
  static readonly DESCRIPTION = 'A crew role filled by a separate Being for each vehicle.'
  static readonly ICON = 'Users'
  static readonly PARAMS = {
    member: { kind: 'template' as const, templateKind: CHARACTER_TEMPLATES, default: '', description: 'Character template for this crew member.' },
    duty: { kind: 'text' as const, default: '', description: 'Duty aboard the vehicle.' },
    station: { kind: 'mapPoint' as const, default: null, description: 'Optional position on the deck map.' }
  }

  canApply(host: Component | GameEntity): true | string {
    return host instanceof Vessel ? true : 'crew belong inside a Vessel'
  }

  actor = ''
  get member(): string { return String(this.params.member || '') }
  protected override saveState() { return { actor: this.actor } }
  protected override loadState(state: Record<string, unknown>) { this.actor = String(state.actor || '') }
  get duty(): string { return String(this.params.duty || '') }
  get station() { return mapPoint(this.params.station) }
}

export class Vessel extends Component implements Animate, Boardable, Carrier {
  static readonly type: string = 'vessel'
  static readonly LABEL: string = 'Vessel'
  static readonly ICON: string = 'Ship'
  static readonly DESCRIPTION: string = 'A ship, airship or caravan the party can board and travel in over in-world time. Give it a Locomotion for its speed and Ports for where it can go.'
  static readonly PARAMS = {
    hullImage: { kind: 'image' as const, default: '', description: 'Top-down hull artwork facing right.' },
    heading: { kind: 'number' as const, default: 0, min: 0, max: 360, description: 'Docked heading in degrees clockwise from east.' },
    interior: { kind: 'mapPoint' as const, default: null, description: 'Deck map and boarding spawn.' },
    capacity: { kind: 'number' as const, default: 8, min: 1, max: 200, description: 'Total places for passengers and assigned crew.' },
    crewRequired: { kind: 'number' as const, default: 0, min: 0, max: 200, description: 'Minimum living assigned crew needed to depart. Passengers do not count.' },
    segmentHours: { kind: 'number' as const, default: 1, min: 0.25, max: 24, step: 0.25, description: 'In-world hours per voyage step (each step can bring an encounter).' },
    dockAt: { kind: 'conditions' as const, default: [], description: 'Where the party may go ashore (checked on the vessel). Empty means anywhere it has stopped.', section: 'Conditions' }
  }

  animates(): true {
    return true
  }

  canApply(): true {
    return true
  }

  override tokenGlyphs(context: import('../core/Component').TokenContext): import('../core/Component').TokenGlyph[] {
    if (context.carried) return []
    const heading = context.heading ?? Number(this.params.heading ?? 0) * Math.PI / 180
    const count = context.aboard + this.crew.filter(c => c.actor).length
    return [{
      tone: 'cyan', mark: String(count),
      hull: { image: String(this.params.hullImage || ''), heading, crew: count }
    }]
  }

  get crew(): VesselCrew[] {
    return this.comps.filter((c): c is VesselCrew => c instanceof VesselCrew)
  }

  get ports(): VesselPort[] {
    return this.comps.filter((c): c is VesselPort => c instanceof VesselPort)
  }

  port(uid: string): VesselPort | null {
    return this.ports.find(p => p.uid === uid) ?? null
  }

  get interior() { return mapPoint(this.params.interior) }
  get interiorMap(): string { return this.interior?.map ?? '' }

  spaceInside() {
    const deck = this.interior
    return deck && { map: deck.map, spot: { layer: deck.layer, at: deck.at }, place: deck.place ?? '' }
  }

  get capacity(): number {
    return Math.max(1, Number(this.params.capacity) || 1)
  }

  get crewRequired(): number {
    return Math.max(0, Number(this.params.crewRequired) || 0)
  }

  get segmentSeconds(): number {
    return Math.max(900, (Number(this.params.segmentHours) || 1) * 3600)
  }

  get dockAt(): ConditionDef[] {
    return (this.params.dockAt as ConditionDef[]) ?? []
  }

  affordances(): Verb[] {
    return this.interiorMap ? [{ id: 'board', label: 'Board {name}', rank: 12 }] : []
  }

  tooltipRows(): TooltipRow[] {
    return [{ label: 'Vessel', value: `${this.capacity} aboard${this.ports.length ? `, ${this.ports.length} port${this.ports.length === 1 ? '' : 's'}` : ''}` }]
  }
}

registerComponent(VesselCrew)
registerComponent(VesselPort)
registerComponent(Vessel)
