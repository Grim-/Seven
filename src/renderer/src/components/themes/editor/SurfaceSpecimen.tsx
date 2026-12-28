import { useState, type MouseEvent } from 'react'
import { Eye, Layers } from 'lucide-react'
import { skinSurfaceDef } from '@shared/themeLook'
import { cn } from '../../../lib/cn'

/**
 * Live interactive specimen of whichever `data-skin-surface` is currently being edited in Theme Studio.
 * Sits inside a padded stage well so 9-slice frames, outset, margin, padding, blur, colours,
 * and `::before` / `::after` decorations render identically to the real app in real time.
 */
export function SurfaceSpecimen({
  surfaceId,
  onContextMenu
}: {
  surfaceId: string
  onContextMenu?: (e: MouseEvent) => void
}) {
  const def = skinSurfaceDef(surfaceId)
  const label = def?.label ?? surfaceId
  const [showGuides, setShowGuides] = useState(true)

  return (
    <div
      onContextMenu={onContextMenu}
      title={onContextMenu ? 'Right-click to copy or paste frame, spacing, decors, or all overrides' : undefined}
      className="flex flex-col gap-2 border border-line/40 tone-panel-40 p-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <Layers className="h-3.5 w-3.5 shrink-0 text-accent" />
          <span className="truncate font-label text-[10px] caps-12 text-ink">Live preview · {label}</span>
        </div>
        <button
          type="button"
          onClick={() => setShowGuides((v) => !v)}
          title="Toggle dashed content-box guide to check padding vs frame fit"
          className={cn(
            'inline-flex h-5 items-center gap-1 border px-1.5 font-label text-[9px] caps transition-colors cursor-pointer',
            showGuides
              ? 'border-accent/60 bg-accent/12 text-accent'
              : 'border-line/40 tone-panel-40 text-faint hover:border-line hover:text-dim'
          )}
        >
          <Eye className="h-2.5 w-2.5" />
          Guides
        </button>
      </div>

      {/* Padded stage well so outset & margin are clearly visible */}
      <div className="relative flex min-h-[210px] items-center justify-center overflow-hidden border border-line/35 tone-ground p-7">
        {/* Subtle outer boundary marker so margin / outset shifts are obvious */}
        <div className={cn('w-full', showGuides && 'border border-dashed border-line/30')}>
          <div
            data-skin-surface={surfaceId}
            className={cn(
              'relative flex w-full flex-col gap-2 border border-line/60 tone-panel-85 p-3 shadow-panel',
              def?.usesFrame && 'panel-box notch',
              def?.usesBlur && 'backdrop-blur-[var(--panel-blur)]'
            )}
          >
            <div className={cn('flex flex-col gap-2', showGuides && 'outline outline-1 outline-dashed outline-accent/35')}>
              <div className="flex items-center justify-between gap-2 border-b border-line/30 pb-1.5">
                <span className="type-title truncate text-ink">{label}</span>
                <span className="notch-sm shrink-0 border border-accent/60 bg-accent/15 px-1.5 py-0.5 font-label text-[9.5px] caps text-accent">
                  {def?.group ?? 'Surface'}
                </span>
              </div>
              <p className="font-ui text-[11.5px] leading-snug text-dim">
                Live element preview — frame slicing, border width, outset, padding, margin, colours, and decors update here immediately.
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <span className="font-label text-[10px] caps-12 text-faint">{surfaceId}</span>
                <div className="flex items-center gap-1.5">
                  <span className="notch-sm border border-line/50 tone-well-60 px-2 py-0.5 font-label text-[10px] caps text-dim">
                    Secondary
                  </span>
                  <span className="notch-sm border border-accent bg-accent px-2 py-0.5 font-label text-[10px] caps text-on-accent">
                    Action
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
