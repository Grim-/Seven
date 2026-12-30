import { showName } from '@shared/ids'
import { Button } from '../../../ui'
import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import { registerCanvasTool, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { SheetPortrait } from '../../../data/SheetPortrait'
import { mapCenter } from '@shared/maps'
import { TokenFace, TOKEN_RING, tokenSizeOf } from '../../TokenLayer'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import { BrushPaletteBody } from '../brushes/BrushPaletteBody'
import { BrushStatus } from '../brushes/BrushStatus'
import { MapBrush, type BrushMixEntry } from '../brushes/MapBrush'
import { PointBrushLayer } from '../brushes/PointBrushLayer'
import { CAST_TOOLS } from '../toolFamilies'
import { CharacterPicture } from '../toolPictures'

export interface CharacterToolOptions {
  /** Character sheet ID held on the pointer to station on the map. */
  sheet: string | null
}

type Props = ToolProps<AtlasToolContext, CharacterToolOptions>

class CharacterBrush extends MapBrush<AtlasToolContext, CharacterToolOptions> {
  readonly id = 'character-sheet'

  choices(ctx: AtlasToolContext): LibraryChoice[] {
    return ctx.sheets.map((s) => {
      const stood = Boolean(ctx.use.stand[s.id])
      return {
        value: s.id,
        label: showName(s.title),
        group: stood ? 'On This Map' : 'Cast Sheets',
        hint: stood ? 'Stationed here (click moves)' : undefined,
        picture: <SheetPortrait image={s.image} className="h-10 w-10 object-cover" />
      }
    })
  }

  mix(opts: CharacterToolOptions): readonly BrushMixEntry[] {
    return opts.sheet ? [{ value: opts.sheet, share: 1 }] : []
  }

  withMix(_ctx: AtlasToolContext, _opts: CharacterToolOptions, mix: readonly BrushMixEntry[]): Partial<CharacterToolOptions> {
    return { sheet: mix[0]?.value ?? null }
  }

  has(ctx: AtlasToolContext, value: string): boolean {
    return ctx.sheets.some((s) => s.id === value)
  }

  override settings({ ctx }: Props) {
    return (
      <div className="col-span-2 flex items-center justify-between gap-2">
        <span className="font-ui text-[10.5px] text-dim">Pick a sheet to station on click</span>
        <Button size="sm" variant="ghost" onClick={() => ctx.stationCharacter(mapCenter(ctx.map))}>
          Full Picker…
        </Button>
      </div>
    )
  }
}

const CHARACTER_BRUSH = new CharacterBrush()

/** Stations a character sheet on the map with a live token ghost and persistent slate picker. */
export class CharacterTool extends AtlasTool<CharacterToolOptions> {
  readonly id = 'character'
  readonly label = 'Character'
  readonly icon = 'UserPlus'
  readonly group = 'cast'
  readonly family = CAST_TOOLS
  readonly picture = <CharacterPicture />
  readonly mode = 'armed' as const
  readonly holds: keyof CharacterToolOptions = 'sheet'
  readonly shortcut = 'C'
  readonly description = 'Pick a character sheet and click the map to station them there.'
  readonly order = 90
  readonly optionsSlate: ToolSlate | null = { tag: 'CHARACTER', storage: 'active-tool', width: 360, corner: 'top-right' }

  get brush() {
    return CHARACTER_BRUSH
  }
  readonly keepsHere: readonly (keyof CharacterToolOptions)[] = ['sheet']

  defaultOptions(): CharacterToolOptions {
    return { sheet: null }
  }

  override canvas(props: Props) {
    const { ctx, opts } = props
    const picked = opts.sheet ? ctx.sheets.find((s) => s.id === opts.sheet) : undefined
    const px = Math.max(40, tokenSizeOf(ctx.map))
    return (
      <PointBrushLayer
        brush={CHARACTER_BRUSH}
        {...props}
        place={(at) => opts.sheet && ctx.placeCharacterSheet(opts.sheet, at)}
        held={
          picked ? (
            <div className="flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1">
              <TokenFace image={picked.image} name={picked.title} px={px} ring={TOKEN_RING} />
            </div>
          ) : undefined
        }
      />
    )
  }

  override options(props: Props) {
    return <BrushPaletteBody brush={CHARACTER_BRUSH} props={props} pickedRow={this.optionsSlate !== null} />
  }

  override status({ ctx, opts }: Props) {
    return <BrushStatus holding={CHARACTER_BRUSH.holding(ctx, opts)} what="a character sheet" />
  }
}

registerCanvasTool(new CharacterTool())
