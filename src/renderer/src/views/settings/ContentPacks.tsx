import { useEffect, useState } from 'react'
import { Check, Download, ImageIcon, Package, RefreshCw } from 'lucide-react'
import type { ContentPackCatalog, ContentPackProgress } from '@shared/contentPacks'
import { engine, on } from '../../lib/ipc'
import { cn } from '../../lib/cn'
import { failed } from '../../lib/notify'
import { toast } from '../../store/toasts'
import { useData } from '../../store/data'
import { useApp } from '../../store/app'
import { setViewPlace } from '../../lib/viewPlace'
import { Button, SettingCard, SettingGrid } from '../../components/ui'

function formatSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes)) return ''
  const mb = bytes / (1024 * 1024)
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`
}

export function openContentPacksSettings(): void {
  setViewPlace('settings.section', 'content-packs')
  useApp.getState().setView('settings')
}

export function ContentPacks() {
  const [catalog, setCatalog] = useState<ContentPackCatalog | null>(null)
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<Record<string, boolean>>({})
  const [installing, setInstalling] = useState(false)
  const [progress, setProgress] = useState<Record<string, ContentPackProgress>>({})

  const loadCatalog = async () => {
    setLoading(true)
    try {
      const cat = await engine('contentPacks.catalog')
      setCatalog(cat)
      setSelected((prev) => {
        const next: Record<string, boolean> = {}
        for (const p of cat.packs) {
          next[p.id] = prev[p.id] !== undefined ? prev[p.id] : !p.installedAt
        }
        return next
      })
    } catch (err) {
      failed('Could not load content packs')(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadCatalog()
    return on('contentPacks.progress', (p) => {
      setProgress((prev) => ({ ...prev, [p.packId]: p }))
    })
  }, [])

  const packs = catalog?.packs ?? []
  const chosenIds = packs.filter((p) => selected[p.id]).map((p) => p.id)

  const runInstall = async (ids: string[]) => {
    if (!ids.length || installing) return
    setInstalling(true)
    try {
      const res = await engine('contentPacks.install', { packIds: ids })
      if (res.installed.length) {
        toast.success(
          'Content packs installed',
          `Imported ${res.importedFiles} file${res.importedFiles === 1 ? '' : 's'} into your library.`
        )
        void useData.getState().refresh()
      }
      if (res.failed.length) {
        toast.error('Some packs failed to download', res.failed.map((f) => `${f.id}: ${f.error}`).join(' · '))
      }
      await loadCatalog()
    } catch (err) {
      failed('Could not install content packs')(err)
    } finally {
      setInstalling(false)
    }
  }

  return (
    <SettingGrid>
      <SettingCard
        title="Optional starter art & content packs"
        intro="Do you want the character art, game art, backgrounds, and other starter content Seven uses? These are kept separate from the installer so Seven stays lightweight — pick only what you want."
        className="lg:col-span-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              icon={<Download className="h-3.5 w-3.5" />}
              disabled={!chosenIds.length || installing || loading}
              onClick={() => void runInstall(chosenIds)}
            >
              {installing ? 'Downloading…' : `Download selected (${chosenIds.length})`}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />}
              disabled={loading || installing}
              onClick={() => void loadCatalog()}
            >
              Refresh list
            </Button>
          </div>
          {catalog && (
            <span className="font-ui text-[11px] text-dim">
              Source: GitHub Release (<code className="font-mono text-ink">content-pack</code>)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {packs.map((pack) => {
            const checked = Boolean(selected[pack.id])
            const prog = progress[pack.id]
            const pct =
              prog?.phase === 'downloading' && prog.totalBytes
                ? Math.min(100, Math.round(((prog.receivedBytes ?? 0) / prog.totalBytes) * 100))
                : prog?.phase === 'importing' && prog.total
                  ? Math.min(100, Math.round(((prog.current ?? 0) / prog.total) * 100))
                  : null

            return (
              <div
                key={pack.id}
                onClick={() => !installing && setSelected((prev) => ({ ...prev, [pack.id]: !prev[pack.id] }))}
                className={cn(
                  'flex cursor-pointer flex-col gap-2 border p-3 transition-colors',
                  checked ? 'border-accent/70 bg-accent/[0.06]' : 'border-line/55 tone-well-50 hover:border-line'
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        'flex h-4 w-4 shrink-0 items-center justify-center border',
                        checked ? 'border-accent bg-accent text-on-accent' : 'border-line tone-well-70'
                      )}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    {pack.kind === 'sevenpack' ? (
                      <Package className="h-4 w-4 shrink-0 text-accent" />
                    ) : (
                      <ImageIcon className="h-4 w-4 shrink-0 text-accent" />
                    )}
                    <span className="font-display text-[13px] font-bold text-ink">{pack.name}</span>
                  </div>
                  {pack.installedAt ? (
                    <span className="shrink-0 border border-ok/50 bg-ok/10 px-1.5 py-0.5 font-label text-[9.5px] caps-10 text-ok">
                      Installed
                    </span>
                  ) : null}
                </div>

                {pack.description && <p className="text-[12px] leading-relaxed text-dim">{pack.description}</p>}

                <div className="flex flex-wrap items-center justify-between gap-2 font-ui text-[11px] text-faint">
                  <span>
                    {[
                      pack.fileCount ? `${pack.fileCount} files` : null,
                      formatSize(pack.bytes),
                      pack.folder ? `→ ${pack.folder}` : null
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {!installing && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation()
                        void runInstall([pack.id])
                      }}
                    >
                      {pack.installedAt ? 'Re-download' : 'Download'}
                    </Button>
                  )}
                </div>

                {prog && prog.phase !== 'done' && (
                  <div className="flex flex-col gap-1 border-t border-line/40 pt-1.5">
                    <div className="flex items-center justify-between font-ui text-[10.5px]">
                      <span className={prog.phase === 'error' ? 'text-alert' : 'text-accent'}>
                        {prog.phase === 'downloading'
                          ? `Downloading… ${formatSize(prog.receivedBytes)}${prog.totalBytes ? ` / ${formatSize(prog.totalBytes)}` : ''}`
                          : prog.phase === 'extracting'
                            ? 'Extracting archive…'
                            : prog.phase === 'importing'
                              ? `Importing ${prog.current ?? 0}${prog.total ? ` / ${prog.total}` : ''}…`
                              : prog.error || 'Download failed'}
                      </span>
                      {pct !== null && <span className="font-data text-ink">{pct}%</span>}
                    </div>
                    {pct !== null && (
                      <div className="h-1 w-full overflow-hidden bg-line/40">
                        <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </SettingCard>
    </SettingGrid>
  )
}
