import { useMemo, useState } from 'react'
import { Check, ChevronDown, Search, Sparkles, UserRound, Users, X } from 'lucide-react'
import { showName } from '@shared/ids'
import { actorLink } from '@shared/worldNpcs'
import { cn } from '../../../../lib/cn'
import { useData } from '../../../../store/data'
import { useKindEntries } from '../../../../views/data/useKindEntries'
import { CharacterAvatar } from '../../../chat/CharacterAvatar'
import { useEntryPreview } from '../../../entries/entryPreview'
import { AssetMedia } from '../../../pictures/AssetMedia'
import type { BrowseOption } from '../../../ui'
import { useStoryVarEntries } from '../../storyboardEditor/storyVarContext'

const QUICK_DYNAMIC_TARGETS: readonly { value: string; label: string; tip: string; multiOnly?: boolean }[] = [
  { value: '@player', label: 'Player', tip: 'Active player hero' },
  { value: '@party:leader', label: 'Party Leader', tip: 'Current party leader' },
  { value: '@party:all', label: 'All Party', tip: 'Every party member', multiOnly: true },
  { value: '@party:random', label: 'Random Party', tip: 'Random party member' }
]

function ActorPortraitThumb({ id, fallbackImage, size = 'md' }: { id: string; fallbackImage?: string | null; size?: 'sm' | 'md' }) {
  const cleanId = id.replace(/^@sheet:/, '').trim()
  const isDynamic = !cleanId || cleanId.startsWith('@') || cleanId.startsWith('{{')
  const preview = useEntryPreview(isDynamic ? '' : actorLink(cleanId))
  const img = (preview && !('missing' in preview) ? preview.image : null) ?? fallbackImage ?? null
  const dim = size === 'sm' ? 'h-8 w-8' : 'h-12 w-10'
  if (isDynamic) {
    return (
      <div className={cn(dim, 'flex shrink-0 items-center justify-center border border-accent/40 bg-accent/12 text-accent')}>
        {cleanId.includes('party') ? <Users className="h-3.5 w-3.5" /> : cleanId.startsWith('{{') ? <Sparkles className="h-3.5 w-3.5" /> : <UserRound className="h-3.5 w-3.5" />}
      </div>
    )
  }
  return (
    <div className={cn(dim, 'shrink-0 overflow-hidden border border-line/45 bg-bg')}>
      {img ? (
        <AssetMedia id={img} className="h-full w-full object-cover object-top" />
      ) : (
        <CharacterAvatar sheetId={cleanId} size={size === 'sm' ? 32 : 44} />
      )}
    </div>
  )
}

/**
 * First-class visual Character Sheet / NPC / Dynamic Actor picker using illustrated
 * portrait tiles and quick-target pills (replaces plain dropdowns everywhere in Storyboards).
 */
export function VisualActorPicker({
  value,
  onChange,
  options = [],
  allowDynamic = true,
  allowMultiParty = false,
  clearable = true,
  placeholder = 'Pick a Character…',
  defaultOpen = false
}: {
  value: string | null | undefined
  onChange: (next: string) => void
  options?: readonly BrowseOption[]
  allowDynamic?: boolean
  allowMultiParty?: boolean
  clearable?: boolean
  placeholder?: string
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const [query, setQuery] = useState('')
  const kindSheets = useKindEntries('sheet') ?? []
  const pages = useData((s) => s.pages)
  const varEntries = useStoryVarEntries()

  const catalogActors = useMemo(() => {
    const byId = new Map<string, { id: string; title: string; subtitle?: string; image?: string | null }>()
    for (const h of kindSheets) {
      byId.set(h.id, { id: h.id, title: showName(h.title), subtitle: 'Character' })
    }
    for (const p of pages) {
      if (p.type !== 'sheet') continue
      const prev = byId.get(p.id)
      if (prev) {
        if (!prev.image && p.image) prev.image = p.image
      } else {
        byId.set(p.id, { id: p.id, title: showName(p.title), subtitle: 'Character', image: p.image })
      }
    }
    for (const opt of options) {
      if (!opt.value || opt.value.startsWith('@') || opt.value.startsWith('{{')) continue
      if (!byId.has(opt.value)) {
        byId.set(opt.value, { id: opt.value, title: showName(opt.label), subtitle: opt.group || 'NPC' })
      }
    }
    return [...byId.values()]
  }, [kindSheets, pages, options])

  const varTargets = useMemo(() => {
    if (!allowDynamic) return []
    return varEntries
      .filter((v) => v.source === 'Input' || v.source === 'Graph')
      .filter((v) => !v.key.includes('.'))
      .slice(0, 8)
  }, [allowDynamic, varEntries])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return catalogActors
    return catalogActors.filter(
      (a) => a.title.toLowerCase().includes(q) || a.id.toLowerCase().includes(q) || (a.subtitle ?? '').toLowerCase().includes(q)
    )
  }, [catalogActors, query])

  const cur = (value ?? '').trim()
  const activeActor = catalogActors.find((a) => a.id === cur)
  const activeQuick = QUICK_DYNAMIC_TARGETS.find((q) => q.value === cur)
  const activeLabel = activeActor?.title ?? activeQuick?.label ?? (cur || placeholder)
  const activeSubtitle = activeActor?.subtitle ?? (activeQuick ? activeQuick.tip : cur.startsWith('{{') ? 'Dynamic variable' : '')

  const quickButtons = QUICK_DYNAMIC_TARGETS.filter((q) => allowMultiParty || !q.multiOnly)

  return (
    <div className="flex flex-col gap-1.5">
      {/* Compact Selected Actor Card */}
      <div className="flex items-center gap-2 border border-line/55 tone-panel-75 p-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
        >
          <ActorPortraitThumb id={cur} fallbackImage={activeActor?.image} size="sm" />
          <div className="flex min-w-0 flex-1 flex-col">
            <span className={cn('truncate font-display text-[11.5px] font-bold', cur ? 'text-ink' : 'text-faint')}>
              {activeLabel}
            </span>
            {activeSubtitle && <span className="truncate font-ui text-[9.5px] text-dim">{activeSubtitle}</span>}
          </div>
          <ChevronDown className={cn('h-3.5 w-3.5 shrink-0 text-dim transition-transform', open && 'rotate-180 text-accent')} />
        </button>
        {clearable && cur && (
          <button
            type="button"
            title="Clear character"
            onClick={() => onChange('')}
            className="flex h-6 w-6 shrink-0 items-center justify-center text-dim hover:text-alert cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Expanded Visual Portrait Card Grid */}
      {open && (
        <div className="flex flex-col gap-2 border border-accent/40 tone-well-70 p-2">
          {allowDynamic && (
            <div className="flex flex-wrap gap-1">
              {quickButtons.map((q) => (
                <button
                  key={q.value}
                  type="button"
                  title={q.tip}
                  onClick={() => {
                    onChange(q.value)
                    setOpen(false)
                  }}
                  className={cn(
                    'border px-2 py-0.5 font-ui text-[10px] font-semibold cursor-pointer',
                    cur === q.value
                      ? 'border-accent bg-accent/18 text-accent'
                      : 'border-line/45 tone-panel-80 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  {q.label}
                </button>
              ))}
              {varTargets.map((v) => {
                const tok = `{{${v.key}}}`
                return (
                  <button
                    key={tok}
                    type="button"
                    title={v.detail || v.label}
                    onClick={() => {
                      onChange(tok)
                      setOpen(false)
                    }}
                    className={cn(
                      'border px-2 py-0.5 font-data text-[10px] font-semibold cursor-pointer',
                      cur === tok
                        ? 'border-tint-cyan bg-tint-cyan/18 text-tint-cyan'
                        : 'border-tint-cyan/35 tone-panel-80 text-tint-cyan/80 hover:border-tint-cyan hover:text-ink'
                    )}
                  >
                    {tok}
                  </button>
                )
              })}
            </div>
          )}

          {catalogActors.length > 6 && (
            <div className="flex items-center gap-1.5 border border-line/50 tone-panel-80 px-2 py-1">
              <Search className="h-3 w-3 shrink-0 text-dim" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search characters & NPCs…"
                className="w-full bg-transparent font-ui text-[11px] text-ink placeholder:text-faint focus:outline-none"
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} className="text-dim hover:text-ink cursor-pointer">
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}

          {filtered.length === 0 ? (
            <p className="py-2 text-center font-ui text-[10.5px] text-faint">No matching characters found.</p>
          ) : (
            <div className="grid max-h-52 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-4">
              {filtered.map((a) => {
                const active = cur === a.id
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      onChange(a.id)
                      setOpen(false)
                    }}
                    className={cn(
                      'relative flex flex-col items-center gap-1 border p-1.5 text-center transition-colors cursor-pointer',
                      active
                        ? 'border-accent bg-accent/15'
                        : 'border-line/45 tone-panel-80 hover:border-accent'
                    )}
                  >
                    {active && (
                      <span className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center bg-accent text-on-accent">
                        <Check className="h-2.5 w-2.5" />
                      </span>
                    )}
                    <ActorPortraitThumb id={a.id} fallbackImage={a.image} size="md" />
                    <span className="line-clamp-1 w-full font-display text-[10px] font-bold text-ink">{a.title}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
