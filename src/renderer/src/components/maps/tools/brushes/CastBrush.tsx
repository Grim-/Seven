import { showName } from '@shared/ids'
import type { CreatureDisposition } from '@shared/maps'
import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { SheetPortrait } from '../../../data/SheetPortrait'
import { CountStepper, Segmented } from '../../../ui'
import { DISPOSITION_OPTS, type StampBrush } from '../../AtlasToolDock'
import { TokenFace } from '../../TokenLayer'
import type { AtlasToolContext } from '../AtlasTool'
import { MapBrush, type BrushMixEntry } from './MapBrush'

export interface CastBrushOptions {
  brush: StampBrush | null
  /** How many each click stamps. */
  count: number
  /** The posture stamped NPCs take when the NPC has none. */
  disposition: CreatureDisposition
}

const valueOf = (source: StampBrush['source'], id: string) => `${source}:${id}`

/** Stamps the world's NPCs or bestiary creatures, as many as its count at each click. */
export class CastBrush extends MapBrush<AtlasToolContext, CastBrushOptions> {
  readonly id = 'cast'

  choices(ctx: AtlasToolContext): LibraryChoice[] {
    return [
      ...ctx.templateNpcs.map((npc) => ({
        value: valueOf('world-npc', npc.id),
        label: showName(npc.title),
        group: npc.archetype ? 'Archetypes' : 'World NPCs',
        picture: <SheetPortrait image={npc.image} className="h-10 w-10 object-cover" />
      })),
      ...ctx.monsters.map((m) => ({
        value: valueOf('bestiary', m.id),
        label: m.name,
        group: 'Bestiary',
        hint: m.facts?.cr !== undefined ? `CR ${String(m.facts.cr)}` : undefined,
        picture: <TokenFace name={m.name} px={40} ring="border-alert" />
      }))
    ]
  }

  mix(opts: CastBrushOptions): readonly BrushMixEntry[] {
    return opts.brush ? [{ value: valueOf(opts.brush.source, opts.brush.id), share: 1 }] : []
  }

  withMix(ctx: AtlasToolContext, opts: CastBrushOptions, mix: readonly BrushMixEntry[]): Partial<CastBrushOptions> {
    const value = mix[0]?.value
    const npc = ctx.templateNpcs.find((n) => valueOf('world-npc', n.id) === value)
    if (npc) {
      return { brush: { source: 'world-npc', id: npc.id, name: showName(npc.title), image: npc.image, count: opts.count, faction: npc.faction ?? null, disposition: npc.disposition ?? opts.disposition } }
    }
    const m = ctx.monsters.find((x) => valueOf('bestiary', x.id) === value)
    return { brush: m ? { source: 'bestiary', id: m.id, name: m.name, count: opts.count, faction: null, disposition: 'hostile' } : null }
  }

  has(ctx: AtlasToolContext, value: string): boolean {
    return ctx.templateNpcs.some((n) => valueOf('world-npc', n.id) === value) || ctx.monsters.some((m) => valueOf('bestiary', m.id) === value)
  }

  /** Whoever it holds goes by the name and portrait they have now, also when remembered from before they changed. */
  override fitted(ctx: AtlasToolContext, opts: CastBrushOptions): Partial<CastBrushOptions> | null {
    const gone = super.fitted(ctx, opts)
    const brush = opts.brush
    if (gone || !brush) return gone
    const npc = ctx.templateNpcs.find((n) => valueOf('world-npc', n.id) === valueOf(brush.source, brush.id))
    if (!npc || (brush.name === showName(npc.title) && (brush.image ?? null) === (npc.image ?? null))) return null
    return { brush: { ...brush, name: showName(npc.title), image: npc.image } }
  }

  settings({ opts, setOpts }: ToolProps<AtlasToolContext, CastBrushOptions>) {
    return (
      <>
        <CountStepper value={opts.count} min={1} max={12} small onChange={(count) => setOpts({ count, ...(opts.brush ? { brush: { ...opts.brush, count } } : {}) })} />
        <Segmented value={opts.disposition} onChange={(disposition) => setOpts({ disposition, ...(opts.brush ? { brush: { ...opts.brush, disposition } } : {}) })} options={DISPOSITION_OPTS} />
      </>
    )
  }
}

export const CAST_BRUSH = new CastBrush()
