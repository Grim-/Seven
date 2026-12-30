import { IMAGE_TYPE, numberValue, portType, type GraphValue, type PortType } from '@shared/graphTypes'
import { NodePort, type PortOptions, type PortSpan } from './NodePort'

export const RANGE_HINT = 'Low and high: the node picks a number between them by its seed. Set both the same for exactly that number.'

export interface NumberPortOptions extends PortOptions {
  default?: number
  span?: PortSpan
}

export interface Vec2PortOptions extends PortOptions {
  default?: readonly [number, number]
  span?: PortSpan
}

export interface BoolPortOptions extends PortOptions {
  default?: boolean
}

export interface ColorPortOptions extends PortOptions {
  default?: readonly [number, number, number, number]
}

export interface IdentityPortOptions extends PortOptions {
  stored?: string
  default?: GraphValue
}

/** Float port: single number, per-cell mask/heightmap, or region ID grid (0 = empty, non-zero = region ID). */
export class FloatPort extends NodePort {
  readonly type: PortType = portType('float')
  declare readonly default?: GraphValue
  declare readonly span?: PortSpan

  constructor(id: string, label: string, opts: NumberPortOptions = {}) {
    super(id, label, opts)
    if (opts.default !== undefined) this.default = numberValue('float', [opts.default])
    if (opts.span !== undefined) this.span = opts.span
  }
}

/** Whole-number port (counts, blur radii, seeds, codes). */
export class IntPort extends NodePort {
  readonly type: PortType = portType('int')
  declare readonly default?: GraphValue
  declare readonly span?: PortSpan

  constructor(id: string, label: string, opts: NumberPortOptions = {}) {
    super(id, label, opts)
    if (opts.default !== undefined) this.default = numberValue('int', [opts.default])
    if (opts.span !== undefined) this.span = opts.span
  }
}

/** Boolean toggle / per-cell mask flag port. */
export class BoolPort extends NodePort {
  readonly type: PortType = portType('bool')
  declare readonly default?: GraphValue

  constructor(id: string, label: string, opts: BoolPortOptions = {}) {
    super(id, label, opts)
    if (opts.default !== undefined) this.default = numberValue('bool', [opts.default ? 1 : 0])
  }
}

/** 2-lane vector port (sizes, offsets, coordinates, warp vectors). */
export class Vec2Port extends NodePort {
  readonly type: PortType = portType('vec2')
  declare readonly default?: GraphValue
  declare readonly span?: PortSpan

  constructor(id: string, label: string, opts: Vec2PortOptions = {}) {
    super(id, label, opts)
    if (opts.default !== undefined) this.default = numberValue('vec2', [opts.default[0], opts.default[1]])
    if (opts.span !== undefined) this.span = opts.span
  }
}

/** Low–high pair picked by the node's seed (`pickIn` / `intPickIn`). */
export class RangePort extends Vec2Port {
  constructor(id: string, label: string, opts: Vec2PortOptions = {}) {
    super(id, label, { hint: RANGE_HINT, ...opts })
  }
}

/** 4-lane RGBA color port (single swatch or per-cell image). */
export class ColorPort extends NodePort {
  readonly type: PortType = portType('color')
  declare readonly default?: GraphValue

  constructor(id: string, label: string, opts: ColorPortOptions = {}) {
    super(id, label, opts)
    if (opts.default !== undefined) this.default = numberValue('color', [...opts.default])
  }
}

/** Picture port: a picture in the library (`imageIdOf`), not its pixels. */
export class ImagePort extends NodePort {
  readonly type: PortType = portType(IMAGE_TYPE)
}

/** Tile (material) port. */
export class TilePort extends NodePort {
  readonly type: PortType = portType('tile')
  declare readonly stored?: unknown
  declare readonly default?: GraphValue

  constructor(id: string, label: string, opts: IdentityPortOptions = {}) {
    super(id, label, opts)
    if (opts.stored !== undefined) this.stored = opts.stored
    if (opts.default !== undefined) this.default = opts.default
  }
}

/** Biome (or Tile promoted to constant Biome) port. */
export class BiomePort extends NodePort {
  readonly type: PortType = portType('biome')
  declare readonly stored?: unknown
  declare readonly default?: GraphValue

  constructor(id: string, label: string, opts: IdentityPortOptions = {}) {
    super(id, label, opts)
    if (opts.stored !== undefined) this.stored = opts.stored
    if (opts.default !== undefined) this.default = opts.default
  }
}

/** Whole Map port. */
export class MapPort extends NodePort {
  readonly type: PortType = portType('map')
}

/** Polymorphic port taking any number type or a Map. */
export class PolyPort extends NodePort {
  readonly type: PortType = portType('poly')
  declare readonly default?: GraphValue
  declare readonly span?: PortSpan

  constructor(id: string, label: string, opts: NumberPortOptions = {}) {
    super(id, label, opts)
    if (opts.default !== undefined) this.default = numberValue('float', [opts.default])
    if (opts.span !== undefined) this.span = opts.span
  }
}

/** Math operand port taking any number type, Tile, Biome, or Map. */
export class OperandPort extends NodePort {
  readonly type: PortType = portType('operand')
  declare readonly default?: GraphValue
  declare readonly span?: PortSpan

  constructor(id: string, label: string, opts: NumberPortOptions = {}) {
    super(id, label, opts)
    if (opts.default !== undefined) this.default = numberValue('float', [opts.default])
    if (opts.span !== undefined) this.span = opts.span
  }
}

/** Pass-through port accepting any graph value unchanged. */
export class AnyPort extends NodePort {
  readonly type: PortType = portType('any')
}

/** Generic registered-type port for data-driven base classes (`ValueNodeDef`). */
export class RegisteredPort extends NodePort {
  readonly type: PortType
  declare readonly default?: GraphValue
  declare readonly span?: PortSpan

  constructor(typeId: string, id: string, label: string, opts: PortOptions & { default?: GraphValue; span?: PortSpan } = {}) {
    super(id, label, opts)
    this.type = portType(typeId)
    if (opts.default !== undefined) this.default = opts.default
    if (opts.span !== undefined) this.span = opts.span
  }
}
