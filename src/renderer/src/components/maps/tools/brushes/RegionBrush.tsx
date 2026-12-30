import { Layers, Plus, Waves, X } from 'lucide-react'
import { MapCells } from '@shared/game/cells/MapCells'
import { placeName } from '@shared/world'
import type { LibraryChoice } from '../../../canvasEditor/PictureGrid'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { Button, ScrubNumber, Segmented } from '../../../ui'
import { regionTint } from '../../cells/cellPaths'
import type { AtlasToolContext, PendingRegion } from '../AtlasTool'
import { MapBrush, sizeAdjust, type BrushAdjust, type BrushMixEntry } from './MapBrush'

export type RegionPaintMode = 'claim' | 'transfer' | 'fill' | 'erase'

export interface RegionBrushOptions {
  /** Active region key being painted or erased (`null` when none picked yet). */
  region: string | null
  /** Newly named Region waiting for its first painted stroke to create its World record. */
  pending: PendingRegion | null
  /** Claim (unclaimed only), Paint (transfer from other regions), Fill (1-click same-domain flood), or Erase. */
  mode: RegionPaintMode
  /** Brush diameter in tiles (`1` = single-cell crossings; `2..16` = circle sweep). */
  size: number
}

const REGION_MODE_OPTIONS: { value: RegionPaintMode; label: string; title: string }[] = [
  { value: 'claim', label: 'Claim', title: 'Paint unclaimed cells only' },
  { value: 'transfer', label: 'Paint', title: 'Paint over any unlocked cell, taking territory from other regions' },
  { value: 'fill', label: 'Fill', title: 'Flood-fill contiguous Land or Sea cells sharing the clicked owner' },
  { value: 'erase', label: 'Erase', title: 'Unclaim cells (or hold Shift while dragging in any mode)' }
]

const MAX_REGION_BRUSH_SIZE = 16

function RegionSwatch({ regionKey, isSea }: { regionKey: string; isSea: boolean }) {
  const tone = regionTint(regionKey)
  return (
    <span className="relative flex h-10 w-14 items-center justify-center border border-line/50 tone-well-80">
      <span className="absolute inset-1 opacity-35" style={{ backgroundColor: tone }} />
      <span className="relative flex items-center justify-center" style={{ color: tone }}>
        {isSea ? <Waves className="h-4 w-4" /> : <Layers className="h-4 w-4" />}
      </span>
    </span>
  )
}

/**
 * Brush for painting Land and Sea Voronoi Regions directly on World Studio's live canvas.
 */
export class RegionBrush extends MapBrush<AtlasToolContext, RegionBrushOptions> {
  readonly id = 'region'

  choices(ctx: AtlasToolContext): LibraryChoice[] {
    const reader = MapCells.of(ctx.map)
    const owners = ctx.use.cellRegions ?? {}
    return Object.keys(ctx.regions).map((key) => {
      const cells = reader.withData(owners, key)
      const landCount = cells.filter((c) => c.domain === 'land').length
      const waterCount = cells.length - landCount
      const isSea = cells.length > 0 && landCount === 0
      const group = cells.length === 0 ? 'Unpainted' : landCount > 0 && waterCount > 0 ? 'Mixed' : isSea ? 'Sea & Water' : 'Land'
      const label = placeName(ctx.regions, key)
      return {
        value: key,
        label,
        group,
        hint: `${cells.length} cell${cells.length === 1 ? '' : 's'}`,
        tags: [key, isSea ? 'sea water ocean' : 'land territory'],
        picture: <RegionSwatch regionKey={key} isSea={isSea} />
      }
    })
  }

  mix(opts: RegionBrushOptions): readonly BrushMixEntry[] {
    return opts.region ? [{ value: opts.region, share: 1 }] : []
  }

  withMix(_ctx: AtlasToolContext, opts: RegionBrushOptions, mix: readonly BrushMixEntry[]): Partial<RegionBrushOptions> {
    const value = mix[0]?.value ?? null
    return {
      region: value,
      pending: opts.pending && opts.pending.key === value ? opts.pending : null
    }
  }

  has(ctx: AtlasToolContext, value: string): boolean {
    return Object.hasOwn(ctx.regions, value)
  }

  /** A region just named is there before its first stroke makes it. */
  override fitted(ctx: AtlasToolContext, opts: RegionBrushOptions): Partial<RegionBrushOptions> | null {
    return opts.pending && opts.pending.key === opts.region ? null : super.fitted(ctx, opts)
  }

  override holding(ctx: AtlasToolContext, opts: RegionBrushOptions): string {
    if (opts.pending && opts.pending.key === opts.region) return `${opts.pending.name} (new)`
    if (opts.region) return placeName(ctx.regions, opts.region)
    if (opts.mode === 'erase') return 'Erase any region'
    return ''
  }

  override adjusts(): readonly BrushAdjust<RegionBrushOptions>[] {
    return [sizeAdjust<RegionBrushOptions>(MAX_REGION_BRUSH_SIZE)]
  }

  override settings({ ctx, opts, setOpts }: ToolProps<AtlasToolContext, RegionBrushOptions>) {
    const reader = MapCells.of(ctx.map)
    const allCells = reader.all()
    const owners = ctx.use.cellRegions ?? {}
    let landTotal = 0
    let landClaimed = 0
    let waterTotal = 0
    let waterClaimed = 0
    let activeCount = 0
    for (const cell of allCells) {
      const owner = owners[cell.id]
      if (opts.region && owner === opts.region) activeCount++
      if (cell.domain === 'water') {
        waterTotal++
        if (owner) waterClaimed++
      } else {
        landTotal++
        if (owner) landClaimed++
      }
    }

    return (
      <>
        <div className="col-span-2 flex items-center gap-1">
          <div className="min-w-0 flex-1">
            <Segmented value={opts.mode} onChange={(mode) => setOpts({ mode })} options={REGION_MODE_OPTIONS} />
          </div>
          <Button
            size="sm"
            variant="secondary"
            icon={<Plus className="h-3.5 w-3.5" />}
            title="Name a new Region and paint its territory"
            onClick={() =>
              ctx.startCreateRegion('', (pending) =>
                setOpts({
                  region: pending.key,
                  pending,
                  mode: opts.mode === 'erase' ? 'claim' : opts.mode
                })
              )
            }
          >
            New
          </Button>
        </div>

        <div className="col-span-2 flex items-center justify-between gap-2">
          <div className="w-28 shrink-0">
            {opts.mode === 'fill' ? (
              <span className="font-label text-[10px] font-bold caps-8 text-dim">1-Click Fill</span>
            ) : (
              <ScrubNumber
                label="Size"
                value={opts.size}
                min={1}
                max={MAX_REGION_BRUSH_SIZE}
                step={1}
                unit="t"
                onChange={(size) => setOpts({ size: Math.max(1, Math.min(MAX_REGION_BRUSH_SIZE, Math.round(size))) })}
              />
            )}
          </div>
          <div className="flex min-w-0 flex-col items-end font-data text-[10px] leading-tight text-dim">
            <span>
              Land {landClaimed}/{landTotal} · Sea {waterClaimed}/{waterTotal}
            </span>
            {opts.region && (
              <span className="truncate text-accent">
                {opts.pending ? `New: ${opts.pending.name}` : `${activeCount} cell${activeCount === 1 ? '' : 's'} held`}
              </span>
            )}
          </div>
        </div>

        {opts.pending && (
          <div className="col-span-2 flex items-center justify-between gap-2 border border-accent/45 bg-accent/10 px-2 py-1 text-[11px]">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 border border-line/60" style={{ backgroundColor: regionTint(opts.pending.key) }} />
              <span className="truncate font-semibold text-ink">{opts.pending.name}</span>
              <span className="shrink-0 font-data text-[9.5px] text-accent">Paint to create</span>
            </div>
            <button
              type="button"
              title="Cancel new Region"
              onClick={() => setOpts({ pending: null, region: ctx.selectedRegion ?? Object.keys(ctx.regions)[0] ?? null })}
              className="flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center text-dim hover:text-ink"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}
      </>
    )
  }
}

export const REGION_BRUSH = new RegionBrush()
