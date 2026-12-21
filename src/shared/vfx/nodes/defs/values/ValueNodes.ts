import { registerVfxNode, VfxNodeDef, type VfxNodeIO } from '../../../../extensions/vfx/nodes'
import { numberValue, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '../../../../graphTypes'
import {
  BoolInPort,
  BoolOutPort,
  BurstsInPort,
  BurstsOutPort,
  ColorInPort,
  ColorOutPort,
  CurveInPort,
  CurveOutPort,
  FloatInPort,
  FloatOutPort,
  GradientInPort,
  GradientOutPort,
  RangeInPort,
  SpriteInPort,
  SpriteOutPort,
  Vec2InPort,
  Vec2OutPort
} from '../../../ports'

const numAt = (io: VfxNodeIO, portId: string, idx: number, fb: number): number => {
  const v = io.input(portId)
  return v?.kind === 'number' && typeof v.lanes[idx] === 'number' && Number.isFinite(v.lanes[idx]) ? (v.lanes[idx] as number) : fb
}

export class VfxFloatNode extends VfxNodeDef {
  readonly id = 'vfx_float'
  readonly label = 'Float'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'Hash'
  readonly tone = 'default' as const
  readonly order = 10
  readonly description = 'Reusable constant float value'
  readonly inputs: readonly MapInputSpec[] = [new FloatInPort('value', 'Value', 1)]
  readonly outputs: readonly MapOutputSpec[] = [new FloatOutPort('value', 'Value')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { value: numberValue('float', [numAt(io, 'value', 0, 1)]) }
  }
}

export class VfxVec2Node extends VfxNodeDef {
  readonly id = 'vfx_vec2'
  readonly label = 'Vector2'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'Move'
  readonly tone = 'cyan' as const
  readonly order = 12
  readonly description = 'Reusable 2D vector (velocity, gravity, direction, offset)'
  readonly inputs: readonly MapInputSpec[] = [new Vec2InPort('value', 'Vector2', [0, 0])]
  readonly outputs: readonly MapOutputSpec[] = [new Vec2OutPort('value', 'Vector2')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { value: numberValue('vec2', [numAt(io, 'value', 0, 0), numAt(io, 'value', 1, 0)]) }
  }
}

export class VfxRangeNode extends VfxNodeDef {
  readonly id = 'vfx_range'
  readonly label = 'Range (Min / Max)'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'SlidersHorizontal'
  readonly tone = 'cyan' as const
  readonly order = 14
  readonly description = 'Reusable Min / Max pair for life, size, speed, or angle'
  readonly inputs: readonly MapInputSpec[] = [new RangeInPort('value', 'Range', [0, 100])]
  readonly outputs: readonly MapOutputSpec[] = [new Vec2OutPort('value', 'Range')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { value: numberValue('vec2', [numAt(io, 'value', 0, 0), numAt(io, 'value', 1, 100)]) }
  }
}

export class VfxBoolNode extends VfxNodeDef {
  readonly id = 'vfx_bool'
  readonly label = 'Bool'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'ToggleRight'
  readonly tone = 'default' as const
  readonly order = 16
  readonly description = 'Reusable true/false toggle'
  readonly inputs: readonly MapInputSpec[] = [new BoolInPort('value', 'Value', true)]
  readonly outputs: readonly MapOutputSpec[] = [new BoolOutPort('value', 'Value')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { value: numberValue('bool', [numAt(io, 'value', 0, 1) !== 0 ? 1 : 0]) }
  }
}

export class VfxColorNode extends VfxNodeDef {
  readonly id = 'vfx_color'
  readonly label = 'Color'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'Palette'
  readonly tone = 'purple' as const
  readonly order = 18
  readonly description = 'Reusable VFX color token or hex color'
  readonly inputs: readonly MapInputSpec[] = [new ColorInPort('value', 'Color', 'accent')]
  readonly outputs: readonly MapOutputSpec[] = [new ColorOutPort('value', 'Color')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const v = io.input('value')
    const color = v?.kind === 'vfxColor' ? v.color : 'accent'
    return { value: { kind: 'vfxColor', color } }
  }
}

export class VfxGradientNode extends VfxNodeDef {
  readonly id = 'vfx_gradient'
  readonly label = 'Gradient'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'Blend'
  readonly tone = 'purple' as const
  readonly order = 20
  readonly description = 'Reusable Color-over-Life gradient'
  readonly inputs: readonly MapInputSpec[] = [new GradientInPort('value', 'Gradient')]
  readonly outputs: readonly MapOutputSpec[] = [new GradientOutPort('value', 'Gradient')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const v = io.input('value')
    return {
      value:
        v?.kind === 'gradient'
          ? v
          : {
              kind: 'gradient',
              stops: [
                { t: 0, color: 'ink', alpha: 1 },
                { t: 0.5, color: 'accent', alpha: 0.9 },
                { t: 1, color: 'alert', alpha: 0 }
              ]
            }
    }
  }
}

export class VfxCurveNode extends VfxNodeDef {
  readonly id = 'vfx_curve'
  readonly label = 'Curve'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'Activity'
  readonly tone = 'ok' as const
  readonly order = 22
  readonly description = 'Reusable lifetime curve for size or alpha'
  readonly inputs: readonly MapInputSpec[] = [new CurveInPort('value', 'Curve')]
  readonly outputs: readonly MapOutputSpec[] = [new CurveOutPort('value', 'Curve')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const v = io.input('value')
    return {
      value:
        v?.kind === 'curve'
          ? v
          : {
              kind: 'curve',
              stops: [
                { t: 0, value: 0 },
                { t: 0.2, value: 1 },
                { t: 1, value: 0 }
              ]
            }
    }
  }
}

export class VfxSpriteNode extends VfxNodeDef {
  readonly id = 'vfx_sprite'
  readonly label = 'Sprite'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'Image'
  readonly tone = 'accent' as const
  readonly order = 24
  readonly description = 'Reusable sprite (built-in, vault image, or Sprite Studio atlas slice)'
  readonly inputs: readonly MapInputSpec[] = [new SpriteInPort('value', 'Sprite', 'soft_orb')]
  readonly outputs: readonly MapOutputSpec[] = [new SpriteOutPort('value', 'Sprite')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const v = io.input('value')
    return { value: v?.kind === 'sprite' ? v : { kind: 'sprite', sprite: { sprite: 'soft_orb' } } }
  }
}

export class VfxBurstsNode extends VfxNodeDef {
  readonly id = 'vfx_bursts'
  readonly label = 'Bursts'
  readonly group = 'Values & Math'
  readonly subgroup = 'Values'
  readonly icon = 'Sparkles'
  readonly tone = 'cyan' as const
  readonly order = 26
  readonly description = 'Reusable timed burst schedule'
  readonly inputs: readonly MapInputSpec[] = [new BurstsInPort('value', 'Bursts')]
  readonly outputs: readonly MapOutputSpec[] = [new BurstsOutPort('value', 'Bursts')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const v = io.input('value')
    return { value: v?.kind === 'bursts' ? v : { kind: 'bursts', bursts: [{ timeMs: 0, count: 16 }] } }
  }
}

for (const node of [
  new VfxFloatNode(),
  new VfxVec2Node(),
  new VfxRangeNode(),
  new VfxBoolNode(),
  new VfxColorNode(),
  new VfxGradientNode(),
  new VfxCurveNode(),
  new VfxSpriteNode(),
  new VfxBurstsNode()
]) {
  registerVfxNode(node, 'builtin')
}
