import { ClipboardCopy, ClipboardPaste, Download } from 'lucide-react'
import { skinSurfaceDef, type LookFrame, type SurfaceStyle } from '@shared/themeLook'
import { Button, Popover } from '../../ui'
import { toast } from '../../../store/toasts'
import {
  BUCKET_LABELS,
  effectiveSurfaceStyle,
  hasSurfaceBucket,
  mergeSurfaceBucket,
  useSurfaceClipboard,
  type SurfaceCopyBucket
} from './surfaceClipboard'

const BUCKETS: SurfaceCopyBucket[] = ['frameAndSpacing', 'frame', 'spacing', 'decors', 'all']
const EMPTY: SurfaceStyle = {}

export function SurfaceCopyMenu({
  surfaceId,
  surfaceLabel,
  style,
  globalFrame,
  allStyled,
  disabled = false,
  onApply
}: {
  surfaceId: string
  surfaceLabel: string
  style: SurfaceStyle
  globalFrame?: LookFrame
  allStyled: Record<string, SurfaceStyle>
  disabled?: boolean
  onApply: (next: SurfaceStyle) => void
}) {
  const clipLabel = useSurfaceClipboard((s) => s.sourceLabel)
  const clipStyle = useSurfaceClipboard((s) => s.style)
  const copy = useSurfaceClipboard((s) => s.copy)

  const effective = effectiveSurfaceStyle(surfaceId, style, globalFrame)
  const hasAny = Object.keys(effective).length > 0

  // Include both explicitly styled surfaces and `panel` if a global panel frame is configured
  const sourceIds = new Set(Object.keys(allStyled).filter((id) => id !== surfaceId && Object.keys(allStyled[id] ?? EMPTY).length > 0))
  if (globalFrame?.image && surfaceId !== 'panel') sourceIds.add('panel')
  const otherSources = [...sourceIds].map((id) => ({
    id,
    name: skinSurfaceDef(id)?.label ?? id,
    effective: effectiveSurfaceStyle(id, allStyled[id], globalFrame)
  }))

  return (
    <div className="flex items-center gap-1">
      <Popover
        title={`Copy from ${surfaceLabel}`}
        align="end"
        trigger={
          <Button size="sm" variant="ghost" icon={<ClipboardCopy />} disabled={!hasAny} title="Copy frame, spacing, decors, or all overrides (also available via right-click on any element)">
            Copy
          </Button>
        }
      >
        {(close) => (
          <div className="flex w-48 flex-col gap-0.5 p-1">
            {BUCKETS.map((b) => {
              const available = hasSurfaceBucket(effective, b)
              return (
                <button
                  key={b}
                  type="button"
                  disabled={!available}
                  onClick={() => {
                    copy(surfaceLabel, mergeSurfaceBucket(EMPTY, effective, b), b)
                    toast.info(`Copied ${BUCKET_LABELS[b]}`, `From ${surfaceLabel}`)
                    close()
                  }}
                  className="flex items-center justify-between px-2 py-1.5 text-left font-ui text-[11px] text-ink transition-colors hover:tone-well-60 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  <span>{BUCKET_LABELS[b]}</span>
                </button>
              )
            })}
          </div>
        )}
      </Popover>

      {clipStyle && !disabled && (
        <Popover
          title={`Paste from ${clipLabel ?? 'clipboard'}`}
          align="end"
          trigger={
            <Button size="sm" variant="secondary" icon={<ClipboardPaste />} title="Paste individual parts or all onto this surface (or right-click any panel)">
              Paste
            </Button>
          }
        >
          {(close) => (
            <div className="flex w-48 flex-col gap-0.5 p-1">
              {BUCKETS.filter((b) => hasSurfaceBucket(clipStyle, b)).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    onApply(mergeSurfaceBucket(style, clipStyle, b))
                    toast.info(`Pasted ${BUCKET_LABELS[b]}`, `${clipLabel ?? 'Clipboard'} → ${surfaceLabel}`)
                    close()
                  }}
                  className="flex items-center justify-between px-2 py-1.5 text-left font-ui text-[11px] text-ink transition-colors hover:tone-well-60 cursor-pointer"
                >
                  <span>{BUCKET_LABELS[b]}</span>
                </button>
              ))}
            </div>
          )}
        </Popover>
      )}

      {!disabled && otherSources.length > 0 && (
        <Popover
          title="Pull overrides from another surface"
          align="end"
          trigger={
            <Button size="sm" variant="ghost" icon={<Download />} title="Copy frame & spacing or all overrides directly from another styled surface">
              From…
            </Button>
          }
        >
          {(close) => (
            <div className="flex max-h-64 w-64 flex-col gap-1 overflow-y-auto p-1.5">
              {otherSources.map(({ id, name, effective: src }) => {
                const canFrame = hasSurfaceBucket(src, 'frame')
                const canFrameSpace = hasSurfaceBucket(src, 'frameAndSpacing')
                return (
                  <div key={id} className="flex items-center justify-between gap-1.5 border-b border-line/20 pb-1 last:border-b-0 last:pb-0">
                    <span className="min-w-0 flex-1 truncate font-ui text-[11px] text-ink">{name}</span>
                    {canFrame && (
                      <button
                        type="button"
                        title={`Copy Frame from ${name}`}
                        onClick={() => {
                          onApply(mergeSurfaceBucket(style, src, 'frame'))
                          toast.info('Applied Frame', `From ${name} → ${surfaceLabel}`)
                          close()
                        }}
                        className="shrink-0 border border-line/40 px-1.5 py-0.5 font-label text-[9.5px] caps text-dim hover:border-accent hover:text-accent cursor-pointer"
                      >
                        Frame
                      </button>
                    )}
                    {canFrameSpace && (
                      <button
                        type="button"
                        title={`Copy Frame & spacing from ${name}`}
                        onClick={() => {
                          onApply(mergeSurfaceBucket(style, src, 'frameAndSpacing'))
                          toast.info('Applied Frame & spacing', `From ${name} → ${surfaceLabel}`)
                          close()
                        }}
                        className="shrink-0 border border-line/40 px-1.5 py-0.5 font-label text-[9.5px] caps text-dim hover:border-accent hover:text-accent cursor-pointer"
                      >
                        +Space
                      </button>
                    )}
                    <button
                      type="button"
                      title={`Copy All overrides from ${name}`}
                      onClick={() => {
                        onApply(mergeSurfaceBucket(style, src, 'all'))
                        toast.info('Applied all overrides', `From ${name} → ${surfaceLabel}`)
                        close()
                      }}
                      className="shrink-0 border border-line/40 px-1.5 py-0.5 font-label text-[9.5px] caps text-dim hover:border-accent hover:text-accent cursor-pointer"
                    >
                      All
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </Popover>
      )}
    </div>
  )
}
