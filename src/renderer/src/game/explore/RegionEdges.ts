import { BlurFilter, Container, Graphics } from 'pixi.js'
import { ownerBorders, splitBorders, type OwnerBorder, type Segment } from '@shared/game/cellBorders'
import { MapCells } from '@shared/game/cells/MapCells'
import { spaceArea, type MapSpace } from '@shared/maps'
import { chunksInView, chunksSpan } from '@shared/mapLayers/chunk'
import type { Bounds } from '@shared/shapes'
import type { GameEngine } from '../engine/GameEngine'

/** How long (seconds) the edges of a region just entered stay forward before settling back. */
const ARRIVAL_SECONDS = 2.5

function trace(g: Graphics, segments: readonly Segment[]): Graphics {
  for (const [a, b] of segments) g.moveTo(a.x, a.y).lineTo(b.x, b.y)
  return g
}

/**
 * Regions on the Play stage as soft edges only (no fills or tints) where one region meets another. The edges of the
 * region the player is in come forward when they cross into it, then settle back.
 */
export class RegionEdges {
  readonly root = new Container()
  private soft = new Graphics()
  private here = new Graphics()
  private drawn: { map: MapSpace; owners: Readonly<Record<string, string>> | undefined; region: string | null; seen: string; borders: OwnerBorder[] } | null = null
  /** What is on screen, in the map's pixels; only the edges of the chunks it sees are drawn. */
  private area: Bounds | null = null
  private wanted: { map: MapSpace; owners: Readonly<Record<string, string>> | undefined; region: string | null } | null = null

  constructor(private engine: GameEngine) {
    this.root.eventMode = 'none'
    this.soft.filters = [new BlurFilter({ strength: 4 })]
    this.here.filters = [new BlurFilter({ strength: 2 })]
    this.root.addChild(this.soft, this.here)
  }

  /** The space whose regions are drawn, who owns each of its cells, and the region the player is in. */
  set(map: MapSpace, owners: Readonly<Record<string, string>> | undefined, region: string | null): void {
    this.wanted = { map, owners, region }
    this.draw()
  }

  /** Follows what is on screen: edges are worked out and drawn only for the chunks in view. */
  show(area: Bounds): void {
    this.area = area
    this.draw()
  }

  private draw(): void {
    const want = this.wanted
    if (!want || !this.area) return
    const { map, owners, region } = want
    const chunks = chunksInView(spaceArea(map), map.tile, this.area)
    const seen = chunks.map((c) => c.key).join(' ')
    const last = this.drawn
    if (last && last.map === map && last.owners === owners && last.region === region && last.seen === seen) return
    const same = last && last.map === map && last.owners === owners && last.seen === seen
    const span = chunksSpan(chunks, map.tile)
    const cells = MapCells.of(map)
    const borders = same ? last.borders : span ? ownerBorders(cells, owners ?? {}, cells.inArea(span)) : []
    this.drawn = { map, owners, region, seen, borders }
    const t = this.engine.theme
    const { normal, active } = splitBorders(borders, region ? [region] : [])
    this.soft.clear()
    trace(this.soft, [...normal, ...active]).stroke({ width: 6, color: t.text, alpha: 0.16, cap: 'round', join: 'round' })
    this.here.clear()
    trace(this.here, active).stroke({ width: 3, color: t.accent, alpha: 0.55, cap: 'round', join: 'round' })
    if (region && last && last.region !== region) {
      this.here.alpha = 1
      this.engine.tweens.to(this.here, { alpha: 0.3 }, ARRIVAL_SECONDS)
    } else if (!last || last.region !== region) {
      this.here.alpha = 0.3
    }
    this.engine.invalidate()
  }

  destroy(): void {
    this.root.destroy({ children: true })
  }
}
