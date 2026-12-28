import { BiomePort, ColorPort, FloatPort, IntPort, MapPort, PolyPort, type IdentityPortOptions, type NumberPortOptions } from './types'
import type { PortOptions } from './NodePort'

/**
 * Ports that mean the same on every node that has them, each defined once with its hint. A node gives only where it
 * sits and its own numbers (default, span, section, optional); what the port is stays the same everywhere.
 */
type Placed<T> = Omit<T, 'hint'>

/** The map a node works on. */
export const mapInPort = (opts: Placed<PortOptions> = {}) => new MapPort('in', 'Map', { hint: 'The map it works on.', ...opts })

/** The map a node gives back. */
export const mapOutPort = (opts: Placed<PortOptions> = {}) => new MapPort('out', 'Map', { hint: 'The map it made or changed.', ...opts })

/** A node's own seed shift, on top of the map's seed. */
export const seedOffsetPort = (opts: Placed<NumberPortOptions> = {}) =>
  new IntPort('seedOffset', 'Seed Offset', { default: 0, span: { min: -9999, max: 9999, step: 1 }, section: 'Settings', hint: 'Shifts its random pattern without changing the map’s seed.', ...opts })

/** How much a node bends its shapes. */
export const warpPort = (opts: Placed<NumberPortOptions> = {}) =>
  new FloatPort('warp', 'Warp', { hint: 'How much it bends its shapes into organic curves. Takes a mask to vary it across the map.', ...opts })

/** How softly a node's edges fade. */
export const edgeSoftnessPort = (opts: Placed<NumberPortOptions> = {}) =>
  new FloatPort('softness', 'Edge Softness', { hint: 'How wide its edges fade from full to none.', ...opts })

/** A size as a share of the map. */
export const radiusPort = (opts: Placed<NumberPortOptions> = {}) =>
  new FloatPort('radius', 'Radius', { hint: 'Its size as a share of the map’s shorter side (0.5 reaches the edge from the centre).', ...opts })

/** A height field a node makes. */
export const heightOutPort = (opts: Placed<NumberPortOptions> = {}) => new FloatPort('height', 'Height', { hint: 'The height on each cell it made, 0–1.', ...opts })

/** A height field, or a map whose height is read. */
export const heightOrMapPort = (opts: Placed<PortOptions> = {}) =>
  new PolyPort('in', 'Height / Map', { hint: 'A height field, or a Map (its height channel is used).', ...opts })

/** A grid of numbered regions. */
export const regionsPort = (opts: Placed<NumberPortOptions> = {}) =>
  new FloatPort('shapes', 'Regions', { hint: 'Numbered regions (rooms, plates, islands): each cell holds its region’s number, 0 outside them.', ...opts })

/** A grid of numbered landmark spots. */
export const landmarksPort = (opts: Placed<NumberPortOptions> = {}) =>
  new FloatPort('anchors', 'Landmarks', { hint: 'Numbered landmark spots: each cell holds its spot’s number, 0 elsewhere.', ...opts })

/** What a node paints. */
export const fillPort = (opts: Placed<IdentityPortOptions> = {}) =>
  new BiomePort('fill', 'Fill', { hint: 'The Biome or Tile it paints (None clears to Empty).', stored: 'fresh_water', ...opts })

/** A colour per cell. */
export const colorFieldPort = (opts: Placed<PortOptions> = {}) => new ColorPort('color', 'Color', { hint: 'A colour on each cell: red, green, blue and alpha, each 0–1.', ...opts })

/** How far a selection's edge fades. */
export const blurPort = (opts: Placed<NumberPortOptions> = {}) =>
  new IntPort('blur', 'Blur', { default: 0, span: { min: 0, max: 16, step: 1 }, hint: 'How many cells the selection’s edge fades over (0 is a hard edge).', ...opts })

/** What a selection node picked. */
export const selectionPort = (opts: Placed<NumberPortOptions> = {}) =>
  new FloatPort('mask', 'Selection', { hint: '1 on the cells it selected, 0 elsewhere, fading over Blur.', ...opts })
