import { mapSpaces } from '../../../mapLayers/completeMap'
import { entryLink, registerComponent, type TooltipRow, type Verb } from '../../core'
import type { DestinationContext, DestinationRecord } from '../../crossing/Destination'
import type { Passage } from '../../interfaces/Passage'
import type { ActionEvent } from '../Action'
import { WorldPiece } from './WorldPiece'

export type PassageMode = 'layer' | 'map' | 'scene' | 'world'

/**
 * Unified travel & passage component for Map Objects and Places.
 * Covers all four destinations in one place:
 * - `layer`: another layer/floor on the same map (stairs, ladders, trapdoors, underground)
 * - `map`: another map in this world (doors, gates, portals, optional layer & arrival spot or Place)
 * - `scene`: a World Place's Illustrated Visual Scene (taverns, shrines, camps)
 * - `world`: another Seven World (and optional arrival map)
 */
export class PassagePiece extends WorldPiece implements Passage {
  static readonly type: string = 'world.passage'
  static readonly AUTHORING: string = 'Travel & Entrances'
  static readonly LABEL: string = 'Passage'
  static readonly ICON: string = 'DoorOpen'
  static readonly DESCRIPTION: string =
    'Turns an object or place into a travel passage to another layer on this map, another map, a Visual Scene, or another World.'
  static readonly PARAMS = {
    ...WorldPiece.PARAMS_BASE,
    mode: {
      kind: 'choice' as const,
      choices: ['layer', 'map', 'scene', 'world'],
      labels: { layer: 'Layer on this map', map: 'Another map', scene: 'Visual Scene', world: 'Another world' },
      default: 'layer',
      description: 'What kind of destination this passage leads to.'
    },
    label: {
      kind: 'text' as const,
      default: '',
      description: 'Action label shown in Play View (e.g. "Go to 2nd Floor", "Enter Cave").'
    },
    map: {
      kind: 'entry' as const,
      entryKind: 'map',
      world: 'world',
      default: '',
      description: 'Destination map (for "Another map" or "Another world").'
    },
    layer: {
      kind: 'mapSpace' as const,
      host: 'map',
      default: '',
      description: 'Destination map layer/floor ID.'
    },
    arrivalX: {
      kind: 'number' as const,
      min: -1,
      max: 100000,
      default: -1,
      description: 'Arrival X coordinate in pixels (-1 uses map spawn or center).'
    },
    arrivalY: {
      kind: 'number' as const,
      min: -1,
      max: 100000,
      default: -1,
      description: 'Arrival Y coordinate in pixels (-1 uses map spawn or center).'
    },
    place: {
      kind: 'worldPlace' as const,
      default: '',
      description: 'Destination World Place (Visual Scene or Place on the target map).'
    },
    world: {
      kind: 'entry' as const,
      entryKind: 'world',
      default: '',
      description: 'Destination Seven World (for "Another world").'
    },
    ask: {
      kind: 'flag' as const,
      default: false,
      description: 'Show a confirmation button before travelling instead of going straight away.'
    },
    seconds: {
      kind: 'duration' as const,
      default: 0,
      min: 0,
      description: 'In-world travel duration in seconds (0 = instant for layers, or clock default for cross-map).'
    },
    requiredFlag: {
      kind: 'storyFlag' as const,
      default: '',
      description: 'Optional story flag that must be truthy before this passage can be used.'
    },
    lockedMessage: {
      kind: 'text' as const,
      default: 'The way ahead is sealed.',
      description: 'Message shown when requiredFlag is not set.'
    }
  }
  static readonly SENTENCE: string = 'Passage ({mode}) → {label}'

  get mode(): PassageMode {
    const raw = String(this.params.mode ?? 'layer')
    return raw === 'map' || raw === 'scene' || raw === 'world' ? raw : 'layer'
  }

  get actionLabel(): string {
    return String(this.params.label ?? '').trim()
  }

  get targetMapId(): string {
    return String(this.params.map ?? '').trim()
  }

  get targetLayerId(): string {
    return String(this.params.layer ?? '').trim()
  }

  get arrivalX(): number {
    const n = Number(this.params.arrivalX)
    return Number.isFinite(n) ? n : -1
  }

  get arrivalY(): number {
    const n = Number(this.params.arrivalY)
    return Number.isFinite(n) ? n : -1
  }

  get targetPlaceKey(): string {
    return String(this.params.place ?? '').trim()
  }

  get targetWorldId(): string {
    return String(this.params.world ?? '').trim()
  }

  get asks(): boolean {
    return this.params.ask === true
  }

  get seconds(): number {
    return Math.max(0, Number(this.params.seconds) || 0)
  }

  get requiredFlag(): string {
    return String(this.params.requiredFlag ?? '').trim()
  }

  get lockedMessage(): string {
    return String(this.params.lockedMessage ?? '').trim() || 'The way ahead is sealed.'
  }

  /** Whether this passage has a configured destination. */
  get configured(): boolean {
    if (this.mode === 'layer') return Boolean(this.targetLayerId)
    if (this.mode === 'map') return Boolean(this.targetMapId)
    if (this.mode === 'scene') return Boolean(this.targetPlaceKey)
    return Boolean(this.targetWorldId)
  }

  /** Builds a Crossing `DestinationRecord` for in-world travel (`layer`, `map`, or `scene`). Returns null for `world` or unconfigured. */
  destination(ctx?: Pick<DestinationContext, 'use'>, currentMapId = ''): DestinationRecord | null {
    if (this.mode === 'world') return null
    if (this.mode === 'scene') {
      return this.targetPlaceKey ? { type: 'place', place: this.targetPlaceKey } : null
    }
    const map = this.mode === 'layer' ? currentMapId.trim() : this.targetMapId
    if (!map) return null
    if (this.mode === 'map' && this.targetPlaceKey) {
      return { type: 'place', place: this.targetPlaceKey, map }
    }
    const hasPoint = this.arrivalX >= 0 && this.arrivalY >= 0
    if (hasPoint) {
      const use = ctx?.use(map)
      const layer = this.targetLayerId || (use ? mapSpaces(use.instance)[0]?.id : '') || ''
      if (layer) return { type: 'spot', point: { map, layer, at: { x: Math.round(this.arrivalX), y: Math.round(this.arrivalY) } } }
    }
    if (this.mode === 'layer' && this.targetLayerId) {
      const use = ctx?.use(map)
      const space = use ? mapSpaces(use.instance).find((l) => l.id === this.targetLayerId) : undefined
      const tile = use?.instance.tile
      const at =
        space && tile
          ? {
              x: Math.round((space.area.column + space.area.columns / 2) * tile.w),
              y: Math.round((space.area.row + space.area.rows / 2) * tile.h)
            }
          : { x: 0, y: 0 }
      return { type: 'spot', point: { map, layer: this.targetLayerId, at } }
    }
    return { type: 'map', map }
  }

  travelTime(): number {
    return Math.round(this.seconds / 60)
  }

  sealedFor(flags: Record<string, string | number | boolean>): string | null {
    return this.requiredFlag && !flags[this.requiredFlag] ? this.lockedMessage : null
  }

  affordances(): Verb[] {
    if (!this.configured) return []
    const label = this.actionLabel || (this.mode === 'layer' ? 'Use {name}' : this.mode === 'scene' ? 'Enter {name}' : 'Travel via {name}')
    return [{ id: 'world.travel', label, rank: 10 }]
  }

  tooltipRows(): TooltipRow[] {
    if (!this.configured) return []
    const rows: TooltipRow[] = [
      {
        label: 'Passage',
        value:
          this.actionLabel ||
          (this.mode === 'layer'
            ? 'Another floor'
            : this.mode === 'map'
              ? 'Another map'
              : this.mode === 'scene'
                ? 'Visual Scene'
                : 'Another world')
      }
    ]
    if (this.seconds > 0) rows.push({ label: 'Travel', value: `${Math.round(this.seconds / 60)} min` })
    if (this.requiredFlag) rows.push({ label: 'Requires', value: this.requiredFlag })
    return rows
  }

  handle(event: ActionEvent): void {
    const p = this.params
    if (this.mode === 'world') {
      this.send(event, 'change_world', { world: p.world, map: p.map })
      this.report(event, {}, `Goes to ${entryLink('world', String(p.world))}.`)
    } else {
      this.send(event, 'passage', { ...p })
      this.report(event, {}, this.actionLabel || `Travels through ${this.mode}.`)
    }
    this.next(event)
  }
}

registerComponent(PassagePiece)
