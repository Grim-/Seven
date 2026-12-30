import { mapCenter } from '@shared/maps'
import { PLACE_TOOLS } from '../toolFamilies'
import { SpawnerPicture } from '../toolPictures'
import { Skull } from 'lucide-react'
import { Button } from '../../../ui'
import { registerCanvasTool, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { MapTool, type MapToolContext } from '../MapTool'
import type { ToolPaletteSection } from '../toolPalette'
import type { ScatterBrushOptions } from '../brushes/ScatterBrush'
import { ScatterBrushLayer } from '../brushes/ScatterBrushLayer'
import { SPAWNER_BRUSH } from '../brushes/SpawnerBrush'
import { BrushStatus } from '../brushes/BrushStatus'
import { BrushPaletteBody } from '../brushes/BrushPaletteBody'

type Props = ToolProps<MapToolContext, ScatterBrushOptions>

/** Paints creature spawners with the spawner brush: a click drops one, a drag fills the brush, Shift-drag erases. */
export class SpawnerTool extends MapTool<ScatterBrushOptions> {
  readonly id = 'spawner'
  readonly label = 'Spawner'
  readonly icon = 'Skull'
  readonly group = 'place'
  readonly family = PLACE_TOOLS
  readonly picture = <SpawnerPicture />
  readonly mode = 'stroke' as const
  readonly shortcut = 'M'
  readonly description = 'Paint creature spawners: click drops one, drag fills the brush, Shift-drag erases. Tab opens the palette.'
  readonly order = 50
  readonly optionsSlate: ToolSlate | null = { tag: 'SPAWNERS', storage: 'active-tool', width: 380, corner: 'top-right' }

  get brush() {
    return SPAWNER_BRUSH
  }
  readonly keeps: readonly (keyof ScatterBrushOptions)[] = ['placeMode', 'mix', 'size', 'spacing']

  defaultOptions(): ScatterBrushOptions {
    return { placeMode: 'scatter', mix: [], size: 4, spacing: 3 }
  }

  letGo({ opts }: Props): Partial<ScatterBrushOptions> | null {
    return opts.mix.length ? { mix: [] } : null
  }

  canvas(props: Props) {
    return <ScatterBrushLayer brush={SPAWNER_BRUSH} {...props} />
  }

  /** Its palette, in its own Slate the moment it is picked, so nothing opens where you paint. */
  options(props: Props) {
    return <BrushPaletteBody brush={SPAWNER_BRUSH} props={props} pickedRow={this.optionsSlate !== null} />
  }

  status({ ctx, opts }: Props) {
    return <BrushStatus holding={SPAWNER_BRUSH.holding(ctx, opts)} what="creatures" />
  }

  palette(props: Props): ToolPaletteSection {
    const { ctx, opts } = props
    return {
      category: { id: 'spawners', label: 'Spawners', icon: <Skull />, count: ctx.monsters.length },
      order: 30,
      controls: this.status(props),
      items: ctx.monsters.map((m) => ({
        id: `mon-${m.id}`,
        label: m.name,
        badge: m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : undefined,
        description: `${m.facts?.type ? String(m.facts.type) : 'Creature'} spawner. Pick it, then paint it on the map.`,
        active: ctx.isActive(this.id) && opts.mix.some((x) => x.value === m.id),
        art: (
          <div className="flex h-11 w-11 flex-col items-center justify-center border border-alert/35 bg-alert/10 text-alert">
            <Skull className="h-5 w-5" />
          </div>
        ),
        onPick: () => ctx.pickTool(this.id, { mix: [{ value: m.id, share: 1 }] })
      })),
      trailing: (
        <Button size="sm" variant="ghost" onClick={() => ctx.askSpawnerAt(mapCenter(ctx.map))}>
          Custom…
        </Button>
      )
    }
  }
}

registerCanvasTool(new SpawnerTool())
