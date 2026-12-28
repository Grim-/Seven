import {
  numberValue,
  portType,
  type GraphValue,
  type MapInputSpec,
  type MapOutputSpec,
  type PortType
} from '../graphTypes'

export interface VfxInputOptions {
  optional?: boolean
  wireOnly?: boolean
  section?: string
  common?: boolean
  hint?: string
  span?: MapInputSpec['span']
  partLabels?: readonly string[]
  placeholder?: GraphValue
}

/**
 * Standardized VFX node port classes so no node inlines `{ type: portType(...) }` objects.
 * Every input/output port in the VFX graph is constructed from one of these classes.
 */
export class VfxInputPort implements MapInputSpec {
  readonly id: string
  readonly label: string
  readonly type: PortType
  readonly optional?: boolean
  readonly wireOnly?: boolean
  readonly section?: string
  readonly common?: boolean
  readonly hint?: string
  readonly span?: MapInputSpec['span']
  readonly partLabels?: readonly string[]
  readonly placeholder?: GraphValue

  constructor(id: string, label: string, typeId: string, opts: VfxInputOptions = {}) {
    this.id = id
    this.label = label
    this.type = portType(typeId)
    if (opts.optional !== undefined) this.optional = opts.optional
    if (opts.wireOnly !== undefined) this.wireOnly = opts.wireOnly
    if (opts.section !== undefined) this.section = opts.section
    if (opts.common !== undefined) this.common = opts.common
    if (opts.hint !== undefined) this.hint = opts.hint
    if (opts.span !== undefined) this.span = opts.span
    if (opts.partLabels !== undefined) this.partLabels = opts.partLabels
    if (opts.placeholder !== undefined) this.placeholder = opts.placeholder
  }
}

export interface VfxOutputOptions {
  ordered?: boolean
  addStepLabel?: string
}

export class VfxOutputPort implements MapOutputSpec {
  readonly id: string
  readonly label: string
  readonly type: PortType
  readonly hint?: string
  readonly ordered?: boolean
  readonly addStepLabel?: string

  constructor(id: string, label: string, typeId: string, hint?: string, opts?: VfxOutputOptions) {
    this.id = id
    this.label = label
    this.type = portType(typeId)
    if (hint !== undefined) this.hint = hint
    if (opts?.ordered) this.ordered = true
    if (opts?.addStepLabel) this.addStepLabel = opts.addStepLabel
  }
}

export class EventInPort extends VfxInputPort {
  constructor(id: string, label: string, opts: Omit<VfxInputOptions, 'wireOnly'> = {}) {
    super(id, label, 'trigger', { optional: true, wireOnly: true, ...opts })
  }
}

export class EventOutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string, opts?: VfxOutputOptions) {
    super(id, label, 'trigger', hint, opts)
  }
}

export class BehaviorInPort extends VfxInputPort {
  constructor(id: string, label: string, opts: Omit<VfxInputOptions, 'wireOnly'> = {}) {
    super(id, label, 'behavior', { optional: true, wireOnly: true, ...opts })
  }
}

export class BehaviorOutPort extends VfxOutputPort {
  constructor(id = 'behavior', label = 'Behaviour', hint?: string) {
    super(id, label, 'behavior', hint)
  }
}

export class ShapeInPort extends VfxInputPort {
  constructor(id = 'shape', label = 'Spawn Shape', opts: Omit<VfxInputOptions, 'wireOnly'> = {}) {
    super(id, label, 'vfxShape', { optional: true, wireOnly: true, ...opts })
  }
}

export class ShapeOutPort extends VfxOutputPort {
  constructor(id = 'shape', label = 'Shape', hint?: string) {
    super(id, label, 'vfxShape', hint)
  }
}

export class MotionInPort extends VfxInputPort {
  constructor(id = 'motion', label = 'Motion', opts: Omit<VfxInputOptions, 'wireOnly'> = {}) {
    super(id, label, 'vfxMotion', { optional: true, wireOnly: true, ...opts })
  }
}

export class MotionOutPort extends VfxOutputPort {
  constructor(id = 'motion', label = 'Motion', hint?: string) {
    super(id, label, 'vfxMotion', hint)
  }
}

export class FloatInPort extends VfxInputPort {
  constructor(id: string, label: string, shown?: number, opts: VfxInputOptions = {}) {
    super(id, label, 'float', {
      optional: true,
      ...(shown !== undefined ? { placeholder: numberValue('float', [shown]) } : {}),
      ...opts
    })
  }
}

export class FloatOutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string) {
    super(id, label, 'float', hint)
  }
}

export class IntInPort extends VfxInputPort {
  constructor(id: string, label: string, shown?: number, opts: VfxInputOptions = {}) {
    super(id, label, 'int', {
      optional: true,
      ...(shown !== undefined ? { placeholder: numberValue('int', [shown]) } : {}),
      ...opts
    })
  }
}

export class IntOutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string) {
    super(id, label, 'int', hint)
  }
}

export class BoolInPort extends VfxInputPort {
  constructor(id: string, label: string, shown?: boolean, opts: VfxInputOptions = {}) {
    super(id, label, 'bool', {
      optional: true,
      ...(shown !== undefined ? { placeholder: numberValue('bool', [shown ? 1 : 0]) } : {}),
      ...opts
    })
  }
}

export class BoolOutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string) {
    super(id, label, 'bool', hint)
  }
}

export class Vec2InPort extends VfxInputPort {
  constructor(id: string, label: string, shown?: readonly [number, number], opts: VfxInputOptions = {}) {
    super(id, label, 'vec2', {
      optional: true,
      partLabels: ['X', 'Y'],
      ...(shown !== undefined ? { placeholder: numberValue('vec2', [...shown]) } : {}),
      ...opts
    })
  }
}

export class Vec2OutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string) {
    super(id, label, 'vec2', hint)
  }
}

export class RangeInPort extends VfxInputPort {
  constructor(id: string, label: string, shown?: readonly [number, number], opts: VfxInputOptions = {}) {
    super(id, label, 'vec2', {
      optional: true,
      partLabels: ['Min', 'Max'],
      ...(shown !== undefined ? { placeholder: numberValue('vec2', [...shown]) } : {}),
      ...opts
    })
  }
}

export class ColorInPort extends VfxInputPort {
  constructor(id: string, label: string, shown?: string, opts: VfxInputOptions = {}) {
    super(id, label, 'vfxColor', {
      optional: true,
      ...(shown !== undefined ? { placeholder: { kind: 'vfxColor', color: shown } } : {}),
      ...opts
    })
  }
}

export class ColorOutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string) {
    super(id, label, 'vfxColor', hint)
  }
}

export class GradientInPort extends VfxInputPort {
  constructor(id: string, label: string, opts: VfxInputOptions = {}) {
    super(id, label, 'gradient', { optional: true, ...opts })
  }
}

export class GradientOutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string) {
    super(id, label, 'gradient', hint)
  }
}

export class CurveInPort extends VfxInputPort {
  constructor(id: string, label: string, opts: VfxInputOptions = {}) {
    super(id, label, 'curve', { optional: true, ...opts })
  }
}

export class CurveOutPort extends VfxOutputPort {
  constructor(id: string, label: string, hint?: string) {
    super(id, label, 'curve', hint)
  }
}

export class SpriteInPort extends VfxInputPort {
  constructor(id = 'sprite', label = 'Sprite', shown = 'soft_orb', opts: VfxInputOptions = {}) {
    super(id, label, 'sprite', {
      optional: true,
      placeholder: { kind: 'sprite', sprite: { sprite: shown } },
      ...opts
    })
  }
}

export class SpriteOutPort extends VfxOutputPort {
  constructor(id = 'sprite', label = 'Sprite', hint?: string) {
    super(id, label, 'sprite', hint)
  }
}

export class BurstsInPort extends VfxInputPort {
  constructor(id = 'bursts', label = 'Bursts', opts: VfxInputOptions = {}) {
    super(id, label, 'bursts', { optional: true, ...opts })
  }
}

export class BurstsOutPort extends VfxOutputPort {
  constructor(id = 'bursts', label = 'Bursts', hint?: string) {
    super(id, label, 'bursts', hint)
  }
}
