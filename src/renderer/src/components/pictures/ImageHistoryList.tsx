import { useMemo, useState, type MouseEvent } from 'react'
import { Copy, Dices, FolderOpen, Image as ImageIcon, Pencil, RotateCcw, Search, Trash2, X } from 'lucide-react'
import type { ImageHistoryEntry } from '@shared/types'
import { useData } from '../../store/data'
import { formatRelative } from '../../lib/format'
import { showInData } from '../../lib/library'
import { cn } from '../../lib/cn'
import { copyText } from '../../lib/notify'
import { Button, Input, StatusBadge, openMenu } from '../ui'
import { AssetMedia } from './AssetMedia'

export function ImageHistoryList({
  entries,
  selectedAssetId,
  compact = false,
  onSelectAsset,
  onLoad,
  onEditAsset,
  onUseAsset,
  onRemove,
  onClear
}: {
  entries: ImageHistoryEntry[]
  selectedAssetId?: string | null
  compact?: boolean
  onSelectAsset?: (assetId: string) => void
  onLoad: (entry: ImageHistoryEntry) => void
  onEditAsset?: (assetId: string) => void
  onUseAsset?: (assetId: string) => void
  onRemove: (id: string, deleteAsset?: boolean) => void
  onClear?: () => void
}) {
  const assets = useData((s) => s.assets)
  const assetSet = useMemo(() => new Set(assets.map((a) => a.id)), [assets])
  const [query, setQuery] = useState('')

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return entries
    return entries.filter((e) =>
      `${e.prompt} ${e.negativePrompt ?? ''} ${e.modelName} ${e.contextTitle ?? ''} ${e.seed ?? ''}`.toLowerCase().includes(q)
    )
  }, [entries, query])

  const openEntryMenu = (e: MouseEvent, entry: ImageHistoryEntry, exists: boolean) => {
    openMenu(e, entry.modelName || 'Saved prompt', [
      {
        label: 'Load prompt & settings',
        icon: <RotateCcw className="h-3.5 w-3.5 text-accent" />,
        onSelect: () => onLoad(entry)
      },
      ...(exists && onSelectAsset
        ? [
            {
              label: 'View image on canvas',
              icon: <ImageIcon className="h-3.5 w-3.5" />,
              onSelect: () => onSelectAsset(entry.assetId)
            }
          ]
        : []),
      ...(exists && onEditAsset
        ? [
            {
              label: 'Use as reference (Edit / img2img)',
              icon: <Pencil className="h-3.5 w-3.5 text-secondary-ink" />,
              onSelect: () => onEditAsset(entry.assetId)
            }
          ]
        : []),
      ...(exists && onUseAsset
        ? [
            {
              label: 'Use image',
              icon: <ImageIcon className="h-3.5 w-3.5 text-accent" />,
              onSelect: () => onUseAsset(entry.assetId)
            }
          ]
        : []),
      { label: '', separator: true },
      {
        label: 'Copy prompt',
        icon: <Copy className="h-3.5 w-3.5" />,
        onSelect: () => void copyText(entry.prompt, 'Prompt copied')
      },
      ...(entry.negativePrompt
        ? [
            {
              label: 'Copy negative prompt',
              icon: <Copy className="h-3.5 w-3.5" />,
              onSelect: () => void copyText(entry.negativePrompt!, 'Negative prompt copied')
            }
          ]
        : []),
      ...(entry.seed !== null
        ? [
            {
              label: `Copy seed (${entry.seed})`,
              icon: <Dices className="h-3.5 w-3.5" />,
              onSelect: () => void copyText(String(entry.seed), 'Seed copied')
            }
          ]
        : []),
      ...(exists && !onUseAsset
        ? [
            {
              label: 'Open in Files',
              icon: <FolderOpen className="h-3.5 w-3.5" />,
              onSelect: () => showInData({ kind: 'asset', id: entry.assetId })
            }
          ]
        : []),
      { label: '', separator: true },
      {
        label: 'Remove from history',
        icon: <X className="h-3.5 w-3.5" />,
        onSelect: () => onRemove(entry.id, false)
      },
      ...(exists
        ? [
            {
              label: 'Delete prompt & image file',
              icon: <Trash2 className="h-3.5 w-3.5 text-alert" />,
              danger: true,
              onSelect: () => onRemove(entry.id, true)
            }
          ]
        : [])
    ])
  }

  if (entries.length === 0) {
    return (
      <div className="p-4 text-center text-[12px] text-faint">
        No saved prompts yet. Generations and edits save their prompt, settings, and output here.
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 items-center gap-1.5">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter prompts, models, seeds…"
            className="h-7 pl-7 text-[11.5px]"
          />
        </div>
        {onClear && (
          <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={onClear} title="Clear prompt history">
            {compact ? '' : 'Clear'}
          </Button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-0.5">
        {shown.length === 0 ? (
          <div className="py-4 text-center text-[12px] text-faint">No prompts match &ldquo;{query.trim()}&rdquo;.</div>
        ) : (
          shown.map((entry) => {
            const exists = assetSet.has(entry.assetId)
            const active = selectedAssetId === entry.assetId
            return (
              <div
                key={entry.id}
                onContextMenu={(e) => openEntryMenu(e, entry, exists)}
                className={cn(
                  'group flex border transition-colors',
                  compact ? 'gap-2 p-2' : 'gap-3 p-2.5',
                  active ? 'border-accent/65 bg-accent/8' : 'border-line/55 tone-well-35 hover:border-line-hover'
                )}
              >
                <button
                  type="button"
                  disabled={!exists}
                  onClick={() => {
                    if (!exists) return
                    if (onSelectAsset) onSelectAsset(entry.assetId)
                    else onLoad(entry)
                  }}
                  className={cn(
                    'shrink-0 overflow-hidden border border-line/60 tone-panel-60 cursor-pointer disabled:cursor-default',
                    compact ? 'h-14 w-14' : 'h-20 w-20'
                  )}
                  title={exists ? 'Click to view image on canvas' : 'Image file removed from Files'}
                >
                  {exists ? (
                    <AssetMedia id={entry.assetId} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center px-1 text-center font-ui text-[9.5px] text-faint">
                      Missing
                    </span>
                  )}
                </button>

                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-1 font-ui text-[10px] text-dim">
                    <StatusBadge tone={entry.kind === 'edit' ? 'busy' : 'idle'}>
                      {entry.kind === 'edit' ? 'Edit' : 'Gen'}
                    </StatusBadge>
                    <span className="truncate font-medium text-ink">{entry.modelName}</span>
                    <span>· {`${entry.width}×${entry.height}`}</span>
                    {!compact && <span>· {entry.steps}st · CFG {entry.cfgScale}</span>}
                    {entry.seed !== null && !compact && <span>· {entry.seed}</span>}
                    <span className="ml-auto text-faint">{formatRelative(entry.createdAt)}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onLoad(entry)}
                    title="Click to load prompt & settings"
                    className="text-left cursor-pointer"
                  >
                    <p className={cn('whitespace-pre-wrap leading-snug text-ink hover:text-accent', compact ? 'line-clamp-2 text-[11.5px]' : 'line-clamp-3 text-[12.5px]')}>
                      {entry.prompt}
                    </p>
                  </button>

                  {entry.negativePrompt && (
                    <p className="line-clamp-1 font-ui text-[10px] text-faint">Neg: {entry.negativePrompt}</p>
                  )}

                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onLoad(entry)}
                      title="Load prompt & settings"
                      className="inline-flex items-center gap-1 border border-line/50 tone-panel-50 px-1.5 py-0.5 font-label text-[9.5px] caps-5 text-dim hover:border-accent/60 hover:text-accent cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" />
                      <span>Load</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyText(entry.prompt, 'Prompt copied')}
                      title="Copy prompt"
                      className="inline-flex items-center gap-1 border border-line/40 px-1.5 py-0.5 font-label text-[9.5px] caps-5 text-dim hover:border-line hover:text-ink cursor-pointer"
                    >
                      <Copy className="h-2.5 w-2.5" />
                      {!compact && <span>Copy</span>}
                    </button>
                    {exists && onEditAsset && (
                      <button
                        type="button"
                        onClick={() => onEditAsset(entry.assetId)}
                        title="Use as reference image (Edit / img2img)"
                        className="inline-flex items-center gap-1 border border-line/40 px-1.5 py-0.5 font-label text-[9.5px] caps-5 text-dim hover:border-line hover:text-ink cursor-pointer"
                      >
                        <Pencil className="h-2.5 w-2.5" />
                        <span>Ref</span>
                      </button>
                    )}
                    {exists && onUseAsset && (
                      <button
                        type="button"
                        onClick={() => onUseAsset(entry.assetId)}
                        className="inline-flex items-center gap-1 border border-accent/60 bg-accent/15 px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-5 text-accent hover:bg-accent/25 cursor-pointer"
                      >
                        Use
                      </button>
                    )}
                    <button
                      type="button"
                      title={exists ? 'Delete prompt or image' : 'Remove from history'}
                      onClick={(e) => {
                        e.stopPropagation()
                        if (!exists) {
                          onRemove(entry.id, false)
                          return
                        }
                        openMenu(e, 'Delete entry', [
                          { label: 'Remove from history only', icon: <X className="h-3.5 w-3.5" />, onSelect: () => onRemove(entry.id, false) },
                          { label: 'Delete prompt & image file', icon: <Trash2 className="h-3.5 w-3.5 text-alert" />, danger: true, onSelect: () => onRemove(entry.id, true) }
                        ])
                      }}
                      className="ml-auto inline-flex h-5 w-5 items-center justify-center text-faint hover:text-alert cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
