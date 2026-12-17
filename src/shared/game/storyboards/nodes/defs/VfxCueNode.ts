import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardNodeSpec } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class VfxCueNode extends StoryNodeDef {
  readonly id = 'vfx_cue'
  readonly label = 'Play VFX Cue'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Stage & Audio'
  readonly badge = 'VFX CUE'
  readonly description = 'Triggers a VFX Studio particle/impact prefab live on the Stage, Play View, or Chat canvas.'
  readonly tone = 'accent'
  readonly order = 6003
  readonly defaultData = { prefabId: '', intensity: 1, target: 'center', durationMs: 0 }
  readonly params: BoardNodeSpec['params'] = [
    { kind: 'entity', id: 'prefabId', label: 'VFX Prefab', entityKind: 'vfx', default: '', group: 'VFX' },
    { kind: 'number', id: 'intensity', label: 'Intensity', min: 0.2, max: 2.5, step: 0.1, default: 1, group: 'VFX' },
    {
      kind: 'choice',
      id: 'target',
      label: 'Stage Anchor',
      options: [
        { value: 'center', label: 'Stage Center' },
        { value: 'fullscreen', label: 'Fullscreen' },
        { value: 'speaker', label: 'Active Speaker' }
      ],
      default: 'center',
      group: 'VFX'
    },
    {
      kind: 'number',
      id: 'durationMs',
      label: 'Override Duration',
      min: 0,
      max: 8000,
      step: 100,
      unit: 'ms',
      default: 0,
      group: 'VFX',
      hint: '0 uses the VFX prefab default duration.'
    }
  ]

  getSubtitle(data: Record<string, unknown>): string | undefined {
    return data.prefabId ? `VFX · ${String(data.prefabId)}` : 'Pick VFX prefab'
  }
}

registerBoardNode(new VfxCueNode(), BUILTIN_BOARD_NODE_OWNER)
