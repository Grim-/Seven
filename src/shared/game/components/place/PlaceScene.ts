import { Component, registerComponent, type TooltipRow } from '../../core'
import { PART_ZONES } from '../../partGroups'

/**
 * Pure data-defined ECS component attached to a Place marking it as an enterable
 * full-viewport Illustrated Scene Stage (inn taproom, temple hall, campsite, tavern room).
 */
export class PlaceScene extends Component {
  static readonly type: string = 'place.scene'
  static readonly LABEL: string = 'Place Scene'
  static readonly ICON: string = 'Compass'
  static readonly GROUP = PART_ZONES
  static readonly DESCRIPTION: string =
    'Configures a Place as an enterable illustrated scene stage with custom backdrop, subtitle, optional travel time, and room actions.'
  static readonly PARAMS = {
    backdropImage: {
      kind: 'image' as const,
      default: '',
      description: 'Optional full-bleed painted scene image shown when inside this Place.'
    },
    subtitle: {
      kind: 'text' as const,
      default: '',
      description: 'Short atmospheric subtitle shown beneath the Place title.'
    },
    entryNote: {
      kind: 'text' as const,
      long: true,
      default: '',
      description: 'Opening vignette line shown when stepping into this Place.'
    },
    travelMinutes: {
      kind: 'number' as const,
      min: 0,
      max: 1440,
      default: 0,
      description: 'In-world minutes elapsed when navigating into this Place (0 for instant room transitions).'
    },
    allowCamp: {
      kind: 'flag' as const,
      default: false,
      description: 'Shows a direct Rest / Make Camp emblem inside this Place stage.'
    },
    allowNoticeBoard: {
      kind: 'flag' as const,
      default: false,
      description: 'Shows a direct Notice Board / Chronicle emblem inside this Place stage.'
    }
  }

  get backdropImage(): string {
    return String(this.params.backdropImage || '').trim()
  }

  get subtitle(): string {
    return String(this.params.subtitle || '').trim()
  }

  get entryNote(): string {
    return String(this.params.entryNote || '').trim()
  }

  get travelMinutes(): number {
    const n = Number(this.params.travelMinutes)
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
  }

  get allowCamp(): boolean {
    return Boolean(this.params.allowCamp)
  }

  get allowNoticeBoard(): boolean {
    return Boolean(this.params.allowNoticeBoard)
  }

  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Entry', value: 'Illustrated Scene' }]
    if (this.travelMinutes > 0) rows.push({ label: 'Travel Time', value: `${this.travelMinutes} min` })
    if (this.allowCamp) rows.push({ label: 'Amenities', value: 'Rest available' })
    return rows
  }
}

registerComponent(PlaceScene)
