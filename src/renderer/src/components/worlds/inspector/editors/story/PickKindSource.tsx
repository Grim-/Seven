import { useMemo, useState } from 'react'
import { Database, EyeOff, Plus, Tag, X } from 'lucide-react'
import type { StoryNodeData } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { useKindList } from '../../../../../lib/kinds'
import { useKindEntries } from '../../../../../views/data/useKindEntries'

/**
 * A Pick Gallery's generated list, like Hero Select's: every entry of one Kind, narrowed by tags,
 * with single entries left out by clicking them.
 */
export function PickKindSource({ d, onPatchData }: { d: StoryNodeData; onPatchData: (patch: Partial<StoryNodeData>) => void }) {
  const kinds = useKindList()
  const kind = d.pickKind ?? ''
  return (
    <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
      <span className="inline-flex items-center gap-1 font-label text-[9.5px] font-bold caps-8 text-accent-soft">
        <Database className="h-3 w-3" /> List from a Kind
      </span>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          onClick={() => onPatchData({ pickKind: undefined, pickTags: undefined, pickExclude: undefined, pickLimit: undefined })}
          className={cn(
            'h-6 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
            !kind ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          None
        </button>
        {kinds
          .filter((k) => k.count > 0)
          .map((k) => (
            <button
              key={k.kind}
              type="button"
              title={k.description}
              onClick={() => onPatchData({ pickKind: k.kind, pickExclude: undefined })}
              className={cn(
                'h-6 border px-2 font-ui text-[10px] font-semibold cursor-pointer',
                kind === k.kind ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {k.plural || k.label} <span className="font-data text-faint">{k.count}</span>
            </button>
          ))}
      </div>
      {kind && <PickKindFilters kind={kind} d={d} onPatchData={onPatchData} />}
    </div>
  )
}

/** Tags, limit and left-out entries for the chosen Kind. */
function PickKindFilters({
  kind,
  d,
  onPatchData
}: {
  kind: string
  d: StoryNodeData
  onPatchData: (patch: Partial<StoryNodeData>) => void
}) {
  const entries = useKindEntries(kind)
  const [tagDraft, setTagDraft] = useState('')
  const tags = d.pickTags ?? []
  const tagSet = useMemo(() => new Set(tags), [tags])
  const exclude = useMemo(() => new Set(d.pickExclude ?? []), [d.pickExclude])

  const allTags = useMemo(() => {
    const set = new Set<string>(tags)
    for (const e of entries ?? []) for (const t of e.tags ?? []) if (t.trim()) set.add(t.trim().toLowerCase())
    return [...set].sort()
  }, [entries, tags])

  const matching = useMemo(
    () => (entries ?? []).filter((e) => !tagSet.size || (e.tags ?? []).some((t) => tagSet.has(t.trim().toLowerCase()))),
    [entries, tagSet]
  )
  const shown = matching.filter((e) => !exclude.has(e.id))

  const toggleTag = (raw: string) => {
    const t = raw.trim().toLowerCase()
    if (!t) return
    const next = tagSet.has(t) ? tags.filter((x) => x !== t) : [...tags, t]
    onPatchData({ pickTags: next.length ? next : undefined })
  }
  const toggleExclude = (id: string) => {
    const cur = d.pickExclude ?? []
    const next = exclude.has(id) ? cur.filter((x) => x !== id) : [...cur, id]
    onPatchData({ pickExclude: next.length ? next : undefined })
  }

  return (
        <>
          <div className="flex flex-wrap items-center gap-1">
            <span className="inline-flex items-center gap-1 font-label text-[9px] caps-8 text-dim">
              <Tag className="h-2.5 w-2.5" /> Tags
            </span>
            {allTags.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => toggleTag(t)}
                className={cn(
                  'inline-flex h-5 items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                  tagSet.has(t) ? 'border-accent bg-accent/18 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                #{t}
                {tagSet.has(t) && <X className="h-2.5 w-2.5" />}
              </button>
            ))}
            <form
              className="inline-flex items-center"
              onSubmit={(e) => {
                e.preventDefault()
                toggleTag(tagDraft)
                setTagDraft('')
              }}
            >
              <input
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                placeholder="tag…"
                className="h-5 w-20 border border-line/45 tone-well-70 px-1.5 font-ui text-[10px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
              />
              <button type="submit" title="Add tag" className="px-1 text-dim hover:text-accent cursor-pointer">
                <Plus className="h-3 w-3" />
              </button>
            </form>
            <label className="ml-auto inline-flex items-center gap-1 font-label text-[9px] caps-8 text-dim">
              Max
              <input
                type="number"
                min={0}
                value={d.pickLimit ?? 0}
                onChange={(e) => {
                  const n = Math.max(0, Math.floor(Number(e.target.value) || 0))
                  onPatchData({ pickLimit: n || undefined })
                }}
                className="h-5 w-12 border border-line/45 tone-well-70 px-1 font-data text-[10px] text-ink focus:border-accent focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-col gap-0.5">
            <span className="font-label text-[9px] caps-8 text-faint">
              {entries === null
                ? 'Loading…'
                : `${shown.length} listed${d.pickLimit && shown.length > d.pickLimit ? ` (first ${d.pickLimit} shown)` : ''} · click one to leave it out`}
            </span>
            <div className="flex max-h-32 flex-wrap gap-1 overflow-y-auto">
              {matching.map((e) => {
                const out = exclude.has(e.id)
                return (
                  <button
                    key={e.id}
                    type="button"
                    title={out ? 'Left out — click to list it again' : 'Click to leave it out'}
                    onClick={() => toggleExclude(e.id)}
                    className={cn(
                      'inline-flex h-5 max-w-[160px] items-center gap-1 border px-1.5 font-ui text-[9.5px] font-semibold cursor-pointer',
                      out ? 'border-alert/40 text-faint line-through' : 'border-line/45 tone-well-60 text-ink hover:border-alert'
                    )}
                  >
                    {out && <EyeOff className="h-2.5 w-2.5 shrink-0" />}
                    <span className="truncate">{e.title || e.id}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </>
  )
}
