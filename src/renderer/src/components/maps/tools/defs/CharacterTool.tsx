import { CAST_TOOLS } from '../toolFamilies'
import { CharacterPicture } from '../toolPictures'
import { registerCanvasTool, type ToolProps } from '../../../canvasEditor/toolRegistry'
import { PointPlaceLayer } from '../layers/PointPlaceLayer'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'

type Props = ToolProps<AtlasToolContext, Record<string, never>>

/** Stations a character sheet at the clicked spot. */
export class CharacterTool extends AtlasTool {
  readonly id = 'character'
  readonly label = 'Character'
  readonly icon = 'UserPlus'
  readonly group = 'cast'
  readonly family = CAST_TOOLS
  readonly picture = <CharacterPicture />
  readonly mode = 'armed' as const
  readonly shortcut = 'C'
  readonly description = 'Station a character sheet on the map.'
  readonly order = 90

  defaultOptions(): Record<string, never> {
    return {}
  }

  canvas({ ctx }: Props) {
    return (
      <PointPlaceLayer
        host={ctx}
        place={(at) => {
          ctx.stationCharacter(at)
          ctx.done()
        }}
      />
    )
  }

  status(): string {
    return 'Click map to station a character'
  }
}

registerCanvasTool(new CharacterTool())
