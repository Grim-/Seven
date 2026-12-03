import type { MouseEvent } from 'react'
import { Grid2x2, History, PanelRightClose, Terminal, Trash2 } from 'lucide-react'
import type { AssetMeta, ImageHistoryEntry, ImageHostState } from '@shared/types'
import { Button, EmptyState, Fact, FactGrid, LogBox, StatusBadge } from '../ui'
import { PictureGrid } from './PictureGrid'
import { ImageHistoryList } from './ImageHistoryList'
import { cn } from '../../lib/cn'

export type ImageStageTab = 'prompts' | 'grid' | 'log'

interface ImageStageSidePanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  tab: ImageStageTab
  onTabChange: (tab: ImageStageTab) => void
  history: ImageHistoryEntry[]
  generatedHistory: AssetMeta[]
  selectedAssetId: string | null
  host: ImageHostState
  serverTone: 'ok' | 'busy' | 'error' | 'idle'
  onSelectAsset: (assetId: string) => void
  onLoadHistory: (entry: ImageHistoryEntry) => void
  onEditAsset: (assetId: string) => void
  onRemoveHistory: (id: string, deleteAsset?: boolean) => void
  onClearHistory: () => void
  onGridMenu: (e: MouseEvent, assetId: string) => void
}

export function ImageStageSidePanel({
  open,
  onOpenChange,
  tab,
  onTabChange,
  history,
  generatedHistory,
  selectedAssetId,
  host,
  serverTone,
  onSelectAsset,
  onLoadHistory,
  onEditAsset,
  onRemoveHistory,
  onClearHistory,
  onGridMenu
}: ImageStageSidePanelProps) {
  const tabs: { id: ImageStageTab; label: string; count: number; icon: typeof History; dot?: 'busy' | 'error' }[] = [
    { id: 'prompts', label: 'Prompts', count: history.length, icon: History },
    { id: 'grid', label: 'Grid', count: generatedHistory.length, icon: Grid2x2 },
    {
      id: 'log',
      label: 'Log',
      count: host.log.length,
      icon: Terminal,
      dot: serverTone === 'error' ? 'error' : serverTone === 'busy' ? 'busy' : undefined
    }
  ]

  if (!open) {
    return (
      <div className="flex w-10 shrink-0 flex-col items-center gap-1 border-l border-line/60 tone-sidebar-95 py-2">
        {tabs.map((item) => {
          const Icon = item.icon
          const active = tab === item.id
          return (
            <button
              key={item.id}
              type="button"
              title={`${item.label} (${item.count}) — click to open panel`}
              onClick={() => {
                onTabChange(item.id)
                onOpenChange(true)
              }}
              className={cn(
                'relative flex h-9 w-8 flex-col items-center justify-center gap-0.5 border transition-colors cursor-pointer',
                active
                  ? 'border-accent/55 bg-accent/10 text-accent'
                  : 'border-transparent text-dim hover:border-line/50 hover:text-ink'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.count > 0 && <span className="font-data text-[8.5px] leading-none">{item.count > 99 ? '99+' : item.count}</span>}
              {item.dot && (
                <span
                  className={cn(
                    'absolute right-1 top-1 h-1.5 w-1.5 rounded-full',
                    item.dot === 'error' ? 'bg-alert' : 'bg-accent animate-pulse'
                  )}
                />
              )}
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <aside className="flex w-[22rem] shrink-0 flex-col overflow-hidden border-l border-line/60 tone-sidebar-95 tablet:w-[19rem] phone:w-full">
      {/* Integrated panel tab bar */}
      <div className="flex shrink-0 items-center border-b border-line/55 tone-panel-70 px-1.5 pt-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-0.5">
          {tabs.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={cn(
                  'relative flex items-center gap-1 border-b-2 px-2 py-1.5 font-label text-[9.5px] font-bold caps-8 transition-colors cursor-pointer',
                  active
                    ? 'border-accent text-accent'
                    : 'border-transparent text-dim hover:text-ink'
                )}
              >
                <Icon className="h-3 w-3 shrink-0" />
                <span>{item.label}</span>
                {item.count > 0 && <span className="font-data text-[9px] text-faint">{item.count}</span>}
                {item.dot && (
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      item.dot === 'error' ? 'bg-alert' : 'bg-accent animate-pulse'
                    )}
                  />
                )}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          title="Collapse side panel"
          onClick={() => onOpenChange(false)}
          className="mb-1 flex h-6 w-6 shrink-0 items-center justify-center text-faint hover:text-ink cursor-pointer"
        >
          <PanelRightClose className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tab content */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-2.5">
        {tab === 'prompts' && (
          <ImageHistoryList
            entries={history}
            selectedAssetId={selectedAssetId}
            compact
            onSelectAsset={onSelectAsset}
            onLoad={onLoadHistory}
            onEditAsset={onEditAsset}
            onRemove={onRemoveHistory}
            onClear={history.length > 0 ? onClearHistory : undefined}
          />
        )}

        {tab === 'grid' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2">
            <div className="flex shrink-0 items-center justify-between gap-2">
              <span className="font-ui text-[10.5px] text-faint">Click to view · Right-click for actions</span>
              {history.length > 0 && (
                <Button size="sm" variant="ghost" icon={<Trash2 />} onClick={onClearHistory} title="Clear history">
                  Clear
                </Button>
              )}
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-0.5">
              {generatedHistory.length === 0 ? (
                <EmptyState title="No images yet">Generated and edited outputs appear here.</EmptyState>
              ) : (
                <PictureGrid
                  ids={generatedHistory.map((a) => a.id)}
                  min="5.75rem"
                  names
                  isOn={(id) => id === selectedAssetId}
                  onPick={(id) => onSelectAsset(id)}
                  onMenu={onGridMenu}
                />
              )}
            </div>
          </div>
        )}

        {tab === 'log' && (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
            {(host.modelName || host.pid || host.args.length > 0) && (
              <div className="shrink-0">
                <FactGrid>
                  <Fact label="State">
                    <StatusBadge tone={serverTone}>{host.status}</StatusBadge>
                  </Fact>
                  <Fact label="Model">{host.modelName ?? '—'}</Fact>
                  <Fact label="PID">{host.pid ?? '—'}</Fact>
                  <Fact label="Version">{host.version ?? '—'}</Fact>
                </FactGrid>
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto">
              <LogBox lines={host.log} empty="sd-server output appears here once a generation starts." />
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
