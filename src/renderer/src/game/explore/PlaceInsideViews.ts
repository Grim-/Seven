import { Container } from 'pixi.js'
import { tilesInView, type HeldMap, type WorldMapOutline } from '@shared/mapLayers'
import { mapSpace } from '@shared/mapLayers/completeMap'
import { insideArea, insidesInView, type PlaceInside } from '@shared/game/placeInsides'
import type { Bounds } from '@shared/shapes'
import { noteFailure } from '../../store/problems'
import type { GameEngine } from '../engine/GameEngine'
import { MapView } from '../map/MapView'

/** Holds a stored map a chunk at a time, for the map inside a place. */
export type InsideChunks = (outline: WorldMapOutline) => HeldMap

const sameBox = (a: Bounds, b: Bounds): boolean => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h

/** Whether two looks at a place draw the same: the same stored map, in the same spot. */
const sameInside = (a: PlaceInside, b: PlaceInside): boolean =>
  a.outline.use.map === b.outline.use.map && a.outline.version === b.outline.version && a.door.destinationLayer === b.door.destinationLayer &&
  sameBox(a.box, b.box) && sameBox(a.inner, b.inner)

/** One place's map drawn over its entrance: held a chunk at a time, only while it is shown. */
class InsideView {
  readonly root = new Container()
  private view: MapView | null = null
  private gone = false
  private area: Bounds | null = null
  private zoom = 1
  private stopListening: () => void = () => undefined

  constructor(
    readonly inside: PlaceInside,
    private engine: GameEngine,
    readonly held: HeldMap
  ) {
    const { box, inner, scale, outline } = inside
    // The map inside is drawn from its own 0,0, which its corner need not be.
    this.root.position.set(box.x - inner.x * scale, box.y - inner.y * scale)
    this.root.scale.set(scale)
    this.root.eventMode = 'none'
    // Objects inside are pictures only here: the place is entered by its door, into the space it arrives in.
    MapView.load(mapSpace(outline.use.instance, inside.door.destinationLayer), engine.assets, this.held, (target) => {
      target.eventMode = 'none'
    })
      .then((view) => {
        if (this.gone) return view.destroy()
        this.view = view
        this.root.addChild(view.root)
        view.onPainted = (all) => (all ? this.draw() : this.engine.invalidate())
        view.onTilesNeeded = () => this.read()
        this.stopListening = this.held.listen(() => this.draw())
        this.draw()
      })
      .catch(noteFailure('play', 'Could not draw the map inside ' + outline.use.instance.name))
  }

  /** Follows what is on screen (the outer map's pixels) at this zoom. */
  look(area: Bounds, zoom: number): void {
    this.area = insideArea(this.inside, area)
    this.zoom = zoom * this.inside.scale
    this.draw()
    this.read()
  }

  /** Reads the chunks on screen that are drawn from their tiles. */
  private read(): void {
    const view = this.view
    if (this.gone || !view || !this.area) return
    const seen = [{ space: this.inside.door.destinationLayer, ...tilesInView(this.area, this.held.outline.tile) }]
    const skip = view.pictured()
    this.held
      .need(seen, skip)
      .then(() => {
        if (!this.gone) this.held.keep(seen, skip)
      })
      .catch(noteFailure('play', 'Could not read the map inside ' + this.held.outline.name))
  }

  private draw(): void {
    if (this.gone || !this.view || !this.area) return
    this.view.zoomed(this.zoom)
    this.view.show(this.area)
    this.engine.invalidate()
  }

  destroy(): void {
    this.gone = true
    this.stopListening()
    this.view?.destroy()
    this.root.destroy({ children: true })
  }
}

/** The maps inside places on the stage, each drawn over its entrance once it is big enough on screen and in view. */
export class PlaceInsideViews {
  readonly root = new Container()
  private shown = new Map<string, InsideView>()

  constructor(
    private engine: GameEngine,
    private chunks: InsideChunks
  ) {
    this.root.eventMode = 'none'
  }

  /** Shows the places in view at this zoom; the rest are let go, with their chunks. */
  look(insides: readonly PlaceInside[], area: Bounds, zoom: number): void {
    const wanted = insidesInView(insides, zoom, area)
    const keys = new Set(wanted.map((i) => i.place))
    for (const [key, view] of this.shown) {
      const now = wanted.find((i) => i.place === key)
      if (keys.has(key) && now && sameInside(view.inside, now)) continue
      view.destroy()
      this.shown.delete(key)
    }
    for (const inside of wanted) {
      let view = this.shown.get(inside.place)
      if (!view) {
        view = new InsideView(inside, this.engine, this.chunks(inside.outline))
        this.shown.set(inside.place, view)
        this.root.addChild(view.root)
      }
      view.look(area, zoom)
    }
  }

  destroy(): void {
    for (const view of this.shown.values()) view.destroy()
    this.shown.clear()
    this.root.destroy({ children: true })
  }
}
