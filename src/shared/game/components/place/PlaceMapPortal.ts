import { mapSpaces } from '../../../mapLayers/completeMap'
import type { DestinationContext, DestinationRecord } from '../../crossing/Destination'
import type { Passage } from '../../interfaces/Passage'
import { Component, registerComponent, type TooltipRow } from '../../core'

/**
 * Pure data-defined ECS component attached to a Place (or child exit room)
 * that transitions the party onto another playable tactical/region map when entered.
 */
export class PlaceMapPortal extends Component implements Passage {
  static readonly type: string = 'place.map_portal'
  static readonly LABEL: string = 'Map Portal'
  static readonly ICON: string = 'MapPin'
  static readonly DESCRIPTION: string =
    'Entering this Place transitions the party onto another playable map at a chosen place or coordinate, optionally passing travel time.'
  static readonly PARAMS = {
    targetMapId: {
      kind: 'entry' as const,
      entryKind: 'map',
      label: 'map',
      default: '',
      description: 'Map that entering this place leads to.'
    },
    spawnPlaceKey: {
      kind: 'worldPlace' as const,
      label: 'arrive at place',
      default: '',
      description: 'Optional destination Place on the target map where the party arrives.'
    },
    spawnLayer: {
      kind: 'mapSpace' as const,
      host: 'targetMapId',
      label: 'layer',
      default: '',
      description: 'Map layer of the target map that coordinates are in (empty: its first map layer).'
    },
    spawnX: {
      kind: 'number' as const,
      min: -1,
      max: 100000,
      default: -1,
      editedWith: 'targetMapId',
      description: 'Optional explicit X pixel coordinate on the target map (-1 uses spawnPlaceKey or map center).'
    },
    spawnY: {
      kind: 'number' as const,
      min: -1,
      max: 100000,
      default: -1,
      editedWith: 'targetMapId',
      description: 'Optional explicit Y pixel coordinate on the target map (-1 uses spawnPlaceKey or map center).'
    },
    travelMinutes: {
      kind: 'number' as const,
      min: 0,
      max: 10080,
      default: 0,
      description: 'In-world minutes that pass while travelling through this portal.'
    },
    requiredFlag: {
      kind: 'storyFlag' as const,
      default: '',
      description: 'Optional story flag that must be truthy before this passage can be entered.'
    },
    lockedMessage: {
      kind: 'text' as const,
      default: 'The way ahead is sealed.',
      description: 'Message displayed if requiredFlag is not yet set.'
    }
  }

  get targetMapId(): string {
    return String(this.params.targetMapId || '').trim()
  }

  get spawnPlaceKey(): string {
    return String(this.params.spawnPlaceKey || '').trim()
  }

  get spawnLayer(): string {
    return String(this.params.spawnLayer || '').trim()
  }

  get spawnX(): number {
    const n = Number(this.params.spawnX)
    return Number.isFinite(n) ? n : -1
  }

  get spawnY(): number {
    const n = Number(this.params.spawnY)
    return Number.isFinite(n) ? n : -1
  }

  get travelMinutes(): number {
    const n = Number(this.params.travelMinutes)
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
  }

  get requiredFlag(): string {
    return String(this.params.requiredFlag || '').trim()
  }

  get lockedMessage(): string {
    return String(this.params.lockedMessage ?? '').trim()
  }

  /** Where it leads: a place on its map, a spot there, else wherever arrivals to it stand. Null until it has a map. */
  destination(ctx: DestinationContext): DestinationRecord | null {
    const map = this.targetMapId
    if (!map) return null
    if (this.spawnPlaceKey) return { type: 'place', place: this.spawnPlaceKey, map }
    if (this.spawnX < 0 || this.spawnY < 0) return { type: 'map', map }
    const use = ctx.use(map)
    // A point with no map layer named is in the map's first.
    const layer = this.spawnLayer || (use ? mapSpaces(use.instance)[0]?.id : '') || ''
    return { type: 'spot', point: { map, layer, at: { x: Math.round(this.spawnX), y: Math.round(this.spawnY) } } }
  }

  travelTime(): number {
    return this.travelMinutes
  }

  sealedFor(flags: Record<string, string | number | boolean>): string | null {
    return this.requiredFlag && !flags[this.requiredFlag] ? this.lockedMessage : null
  }


  tooltipRows(): TooltipRow[] {
    const rows: TooltipRow[] = [{ label: 'Leads To', value: this.targetMapId || 'Linked map' }]
    if (this.travelMinutes > 0) rows.push({ label: 'Travel Time', value: `${this.travelMinutes} min` })
    if (this.requiredFlag) rows.push({ label: 'Requires', value: this.requiredFlag })
    return rows
  }
}

registerComponent(PlaceMapPortal)
