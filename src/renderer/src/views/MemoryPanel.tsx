import { useCallback, useEffect, useState } from 'react'
import { FolderOpen, FolderSearch, Lock, LockOpen, RotateCcw, Trash2 } from 'lucide-react'
import type { CacheOverview, ContextPrefs } from '@shared/types'
import { Button, NumberField, PathRow, Segmented, SettingCard, SettingRow, StatusBadge } from '../components/ui'
import { EmbeddingSetting } from '../components/mind/EmbeddingSetting'
import { engine, main, on } from '../lib/ipc'
import { formatBytes, formatRelative } from '../lib/format'
import { failed } from '../lib/notify'
import { toast } from '../store/toasts'
import { noteFailure } from '../store/problems'

export function useContextPrefs(): [ContextPrefs | null, (patch: Partial<ContextPrefs>) => void] {
  const [prefs, setPrefs] = useState<ContextPrefs | null>(null)
  useEffect(() => {
    engine('contextPrefs.get')
      .then(setPrefs)
      .catch(noteFailure('chat', 'Could not read the context settings', () => setPrefs(null)))
  }, [])
  const update = (patch: Partial<ContextPrefs>) => {
    engine('contextPrefs.set', patch)
      .then(setPrefs)
      .catch(failed('Could not save'))
  }
  return [prefs, update]
}

export function MemoryPanel({ className }: { className?: string }) {
  const [prefs, update] = useContextPrefs()
  const [overview, setOverview] = useState<CacheOverview | null>(null)
  const [busy, setBusy] = useState(false)

  const refreshOverview = useCallback(() => {
    void engine('cache.overview')
      .then(setOverview)
      .catch(noteFailure('cache', 'Could not read saved context caches'))
  }, [])

  useEffect(() => {
    refreshOverview()
    return on('cache.state', refreshOverview)
  }, [refreshOverview])

  const pickCacheFolder = async () => {
    const folder = await main('dialog.openFolder')
    if (!folder) return
    update({ cacheDir: folder })
    setTimeout(refreshOverview, 80)
  }

  const resetCacheFolder = () => {
    update({ cacheDir: '' })
    setTimeout(refreshOverview, 80)
  }

  const removeEntry = (sessionId: string, title: string) => {
    setBusy(true)
    void engine('cache.delete', { sessionId })
      .then((ok) => {
        if (ok) toast.success('Saved cache deleted', title)
        refreshOverview()
      })
      .catch(failed('Could not delete saved cache'))
      .finally(() => setBusy(false))
  }

  const clearAll = () => {
    setBusy(true)
    void engine('cache.clear')
      .then((res) => {
        toast.success('Disk caches cleared', `Removed ${res.removed} saved cache${res.removed === 1 ? '' : 's'}.`)
        refreshOverview()
      })
      .catch(failed('Could not clear disk caches'))
      .finally(() => setBusy(false))
  }

  const clearLive = () => {
    setBusy(true)
    void engine('cache.clearLive')
      .then((ok) => {
        if (ok) toast.success('Live VRAM slot cleared', 'The next reply will rebuild the prompt cache.')
        else toast.info('No local model loaded', 'Nothing to clear in VRAM.')
      })
      .catch(failed('Could not clear live VRAM cache'))
      .finally(() => setBusy(false))
  }

  const storageDir = overview?.storageDir ?? ''
  const customDir = Boolean(prefs?.cacheDir?.trim())

  return (
    <div className="flex flex-col gap-4">
      <SettingCard
        title="Context cache"
        className={className}
        intro="Controls how local llama-server KV caches are stored on disk, kept across chats, and reused instead of re-reading prompts."
        actions={
          overview ? (
            <span className="inline-flex items-center gap-2 font-ui text-[11px] text-dim">
              {overview.encrypted ? <Lock className="h-3 w-3 text-ok" /> : <LockOpen className="h-3 w-3 text-faint" />}
              <span>
                {overview.count} saved · {formatBytes(overview.totalSizeBytes)}
              </span>
            </span>
          ) : null
        }
      >
        <SettingRow
          label="When to save a chat's cache to disk"
          hint="Manual: only when you ask. Leaving the chat: before switching chat or unloading the model. After each reply: a fresh copy every reply, more disk writes. A saved cache that still matches is restored when you come back. A chat that isn't saved is read again when you start typing in it."
        >
          <Segmented
            value={prefs?.saveMode ?? 'leave'}
            options={[
              { value: 'manual', label: 'Manual' },
              { value: 'leave', label: 'Leaving the chat' },
              { value: 'reply', label: 'After each reply' }
            ]}
            onChange={(v) => update({ saveMode: v })}
          />
        </SettingRow>
        <SettingRow
          label="Least worth restoring (tokens)"
          hint="Coming back to a chat only reads its saved cache back when at least this many tokens of it still match. Restoring a large file the model then discards is slower than reading the prompt again. 0 restores whenever anything matches."
        >
          <NumberField
            value={prefs?.restoreMinTokens}
            min={0}
            step={128}
            onChange={(v) => v !== undefined && update({ restoreMinTokens: v })}
            className="w-28"
          />
        </SettingRow>
        <SettingRow
          label="Maximum saved chat caches"
          hint="Oldest disk caches beyond this count are pruned automatically."
        >
          <NumberField
            value={prefs?.maxSavedCaches}
            min={1}
            max={100}
            step={1}
            onChange={(v) => v !== undefined && update({ maxSavedCaches: v })}
            className="w-28"
          />
        </SettingRow>
        <SettingRow
          label="Disk budget (MB, 0 = unlimited)"
          hint="Prunes oldest caches when total disk usage exceeds this limit (at least the newest cache is always kept)."
        >
          <NumberField
            value={prefs?.maxCacheSizeMb}
            min={0}
            max={1048576}
            step={256}
            onChange={(v) => v !== undefined && update({ maxCacheSizeMb: v })}
            className="w-32"
          />
        </SettingRow>
        <PathRow
          label="Cache folder"
          path={storageDir || '…'}
          tags={customDir ? ['Custom'] : ['Default']}
        >
          <Button size="sm" variant="ghost" icon={<FolderSearch />} onClick={() => void pickCacheFolder()}>
            Choose
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<FolderOpen />}
            disabled={!storageDir}
            onClick={() => storageDir && void main('folder.open', { path: storageDir }).catch(failed('Could not open folder'))}
          >
            Open
          </Button>
          {customDir && (
            <Button size="sm" variant="ghost" icon={<RotateCcw />} onClick={resetCacheFolder}>
              Reset
            </Button>
          )}
        </PathRow>

        <div className="flex flex-col gap-2 border-t border-line/40 px-3.5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-[10.5px] caps-10 text-accent-soft">
              Saved caches on disk ({overview?.count ?? 0})
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" disabled={busy} onClick={clearLive}>
                Clear live VRAM
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<Trash2 />}
                disabled={busy || !overview?.count}
                onClick={clearAll}
              >
                Clear all disk caches
              </Button>
            </div>
          </div>

          {!overview || overview.entries.length === 0 ? (
            <div className="font-ui text-[11.5px] text-faint">
              No chat KV caches saved on disk yet. Open any chat and click the Context meter to warm or save a cache manually.
            </div>
          ) : (
            <div className="flex flex-col divide-y divide-line/25 border border-line/40 tone-well-30">
              {overview.entries.map((entry) => (
                <div key={entry.sessionId} className="flex items-center gap-2.5 px-2.5 py-1.5 font-ui text-[11.5px]">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-ink">{entry.sessionTitle}</div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[10.5px] text-dim">
                      <span className="truncate">{entry.modelName}</span>
                      {entry.tokens !== null && <span>· {entry.tokens.toLocaleString()} tok</span>}
                      <span>· {formatBytes(entry.sizeBytes)}</span>
                      {entry.savedAt > 0 && <span>· {formatRelative(entry.savedAt)}</span>}
                    </div>
                  </div>
                  {entry.encrypted && <StatusBadge tone="ok">Vault</StatusBadge>}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 />}
                    disabled={busy}
                    title="Delete saved cache"
                    onClick={() => removeEntry(entry.sessionId, entry.sessionTitle)}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </SettingCard>

      <SettingCard
        title="Memory"
        intro="Each agent has its own private, encrypted mind, in Data under Minds. Things every agent should know go on a page in Data."
      >
        <SettingRow label="Pinned memories limit (tokens)" hint="Above this, the oldest pinned memories are left out of the prompt.">
          <NumberField value={prefs?.memoryCap} min={200} max={16000} step={100} onChange={(v) => v !== undefined && update({ memoryCap: v })} className="w-32" />
        </SettingRow>
        <SettingRow label="Linked entries per message" hint="Links in a message past this many are left as links.">
          <NumberField value={prefs?.linksPerMessage} min={0} step={1} onChange={(v) => v !== undefined && update({ linksPerMessage: v })} className="w-32" />
        </SettingRow>
        <SettingRow label="Linked page levels" hint="How many levels of pages that are only links are followed.">
          <NumberField value={prefs?.hydrateDepth} min={0} step={1} onChange={(v) => v !== undefined && update({ hydrateDepth: v })} className="w-32" />
        </SettingRow>
        <EmbeddingSetting />
      </SettingCard>
    </div>
  )
}
