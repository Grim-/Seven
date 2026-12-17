import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STAGE_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class LocationBannerNode extends StoryNodeDef {
  readonly id = 'location_banner'
  readonly label = 'Location / Chapter Stamp'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Comic & Visuals'
  readonly stage = true
  readonly badge = 'LOC'
  readonly description = 'Cinematic Souls / Persona / Storybook establishing-shot location or chapter title stamp.'
  readonly tone = 'accent'
  readonly icon = 'MapPin'
  readonly order = 3006
  readonly defaultData = { bannerStyle: 'souls', subtitle: '', stampMeta: '', caption: '' }
  readonly exports: ExportFields = STAGE_EXPORTS
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'placeKey', label: 'World Place', kind: 'place' },
    { key: 'subtitle', label: 'Location Title', kind: 'text' },
    { key: 'stampMeta', label: 'Time / Region Stamp', kind: 'text' },
    { key: 'caption', label: 'Epigraph / Tagline', kind: 'text' },
    { key: 'image', label: 'Establishing Art', kind: 'art' }
  ]
}

registerBoardNode(new LocationBannerNode(), BUILTIN_BOARD_NODE_OWNER)
