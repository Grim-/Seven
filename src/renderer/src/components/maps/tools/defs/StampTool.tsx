import { CAST_TOOLS } from '../toolFamilies'
import { StampPicture } from '../toolPictures'
import { Skull, Users } from 'lucide-react'
import { showName } from '@shared/ids'
import { registerCanvasTool, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { SheetPortrait } from '../../../data/SheetPortrait'
import { CountStepper, Segmented } from '../../../ui'
import { DISPOSITION_OPTS, type StampBrush } from '../../AtlasToolDock'
import { HeldCast } from '../HeldCast'
import { tokenSizeOf } from '../../TokenLayer'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import type { ToolPaletteSection } from '../toolPalette'
import { CAST_BRUSH, type CastBrushOptions } from '../brushes/CastBrush'
import { PointBrushLayer } from '../brushes/PointBrushLayer'
import { BrushStatus } from '../brushes/BrushStatus'
import { BrushPaletteBody } from '../brushes/BrushPaletteBody'

type StampOptions = CastBrushOptions
type Props = ToolProps<AtlasToolContext, StampOptions>

/** Stamps World NPCs or bestiary creatures with the cast brush at every click; its palette opens in its Slate. */
export class StampTool extends AtlasTool<StampOptions> {
  readonly id = 'stamp'
  readonly label = 'Stamp'
  readonly icon = 'Stamp'
  readonly group = 'cast'
  readonly family = CAST_TOOLS
  readonly picture = <StampPicture />
  readonly mode = 'armed' as const
  readonly holds: keyof StampOptions = 'brush'
  readonly shortcut = 'S'
  readonly description = 'Stamp NPCs or Bestiary tokens onto the map.'
  readonly order = 80
  readonly optionsSlate: ToolSlate | null = { tag: 'STAMP', storage: 'active-tool', width: 380, corner: 'top-right' }

  get brush() {
    return CAST_BRUSH
  }
  readonly keeps: readonly (keyof StampOptions)[] = ['count', 'disposition']
  readonly keepsHere: readonly (keyof StampOptions)[] = ['brush']

  defaultOptions(): StampOptions {
    return { brush: null, count: 1, disposition: 'neutral' }
  }

  canvas(props: Props) {
    const { ctx, opts } = props
    const brush = opts.brush
    return (
      <PointBrushLayer
        brush={CAST_BRUSH}
        {...props}
        place={(at) => brush && ctx.stamp(brush, at)}
        held={brush ? <HeldCast brush={brush} mapSize={tokenSizeOf(ctx.map)} /> : undefined}
      />
    )
  }

  /** Its palette, in its own Slate the moment it is picked, so nothing opens where you stamp. */
  options(props: Props) {
    return <BrushPaletteBody brush={CAST_BRUSH} props={props} pickedRow={this.optionsSlate !== null} />
  }

  status({ ctx, opts }: Props) {
    return <BrushStatus holding={CAST_BRUSH.holding(ctx, opts)} what="who to stamp" />
  }

  takeBrush(brush: StampBrush): Partial<StampOptions> {
    return { brush }
  }

  brushOf(opts: StampOptions): StampBrush | null {
    return opts.brush
  }

  palette({ ctx, opts, setOpts }: Props): ToolPaletteSection {
    const picked = (source: StampBrush['source'], id: string) => ctx.isActive(this.id) && opts.brush?.source === source && opts.brush.id === id
    return {
      category: { id: 'npcs', label: 'Cast & NPCs', icon: <Users />, count: ctx.templateNpcs.length + ctx.monsters.length, subFilters: ['World NPCs', 'Archetypes', 'Bestiary'] },
      order: 10,
      controls: (
        <div className="flex items-center gap-2">
          <CountStepper
            value={opts.count}
            min={1}
            max={12}
            small
            onChange={(count) => setOpts({ count, ...(opts.brush ? { brush: { ...opts.brush, count } } : {}) })}
          />
          <Segmented
            value={opts.disposition}
            onChange={(disposition) => setOpts({ disposition, ...(opts.brush ? { brush: { ...opts.brush, disposition } } : {}) })}
            options={DISPOSITION_OPTS}
          />
        </div>
      ),
      items: [
        ...ctx.templateNpcs.map((npc) => ({
          id: `npc-${npc.id}`,
          label: showName(npc.title),
          subFilter: npc.archetype ? 'Archetypes' : 'World NPCs',
          badge: npc.archetype ? 'ARCH' : 'NPC',
          description: `Stamp ${showName(npc.title)} (×${opts.count}) directly onto this World Atlas.`,
          active: picked('world-npc', npc.id),
          art: <SheetPortrait image={npc.image} className="h-12 w-12 border border-line/40 object-cover" />,
          previewArt: <SheetPortrait image={npc.image} className="h-14 w-14 object-cover" />,
          onPick: () =>
            ctx.pickTool(this.id, {
              brush: {
                source: 'world-npc',
                id: npc.id,
                name: showName(npc.title),
                image: npc.image,
                count: opts.count,
                faction: npc.faction ?? null,
                disposition: npc.disposition ?? opts.disposition
              }
            })
        })),
        ...ctx.monsters.slice(0, 60).map((m) => ({
          id: `beast-${m.id}`,
          label: m.name,
          subFilter: 'Bestiary',
          badge: m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : 'FOE',
          description: `Stamp ${m.name} (×${opts.count}) as a live encounter token on this World Atlas.`,
          active: picked('bestiary', m.id),
          art: (
            <div className="flex h-11 w-11 items-center justify-center border border-alert/35 bg-alert/10 text-alert">
              <Skull className="h-5 w-5" />
            </div>
          ),
          onPick: () =>
            ctx.pickTool(this.id, {
              brush: { source: 'bestiary', id: m.id, name: m.name, count: opts.count, faction: null, disposition: opts.disposition }
            })
        }))
      ]
    }
  }
}

registerCanvasTool(new StampTool())
