import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Crosshair, Frame, Image, ListChecks, Palette, Type } from 'lucide-react'
import { SEVEN_THEME, type ThemeDraft } from '@shared/theme'
import { Button, SearchBar, ShellTabs } from '../../ui'
import { useViewPlace } from '../../../lib/viewPlace'
import { useResolvedLook } from '../../../lib/skins/useResolvedLook'
import { useSlashFocus } from '../../../lib/useSlashFocus'
import { cn } from '../../../lib/cn'
import { ElementInspector } from './ElementInspector'
import { LookPage } from './LookPage'
import { ChromePage } from './ChromePage'
import { SceneryPage } from './SceneryPage'
import { SoundPage } from './SoundPage'
import { buildThemeSearchIndex, filterThemeSearch } from './searchIndex'
import type { SectionProps, StudioTab } from './edit'

const STUDIO_TABS: { value: StudioTab; label: string; icon: ReactNode }[] = [
  { value: 'inspect', label: 'Element', icon: <Crosshair className="h-3.5 w-3.5" /> },
  { value: 'palette', label: 'Palette', icon: <Palette className="h-3.5 w-3.5" /> },
  { value: 'type', label: 'Type', icon: <Type className="h-3.5 w-3.5" /> },
  { value: 'chrome', label: 'Chrome', icon: <Frame className="h-3.5 w-3.5" /> },
  { value: 'scene', label: 'Scene & Audio', icon: <Image className="h-3.5 w-3.5" /> }
]

const LEGACY_TAB_MAP: Record<string, StudioTab> = {
  inspect: 'inspect',
  look: 'palette',
  palette: 'palette',
  type: 'type',
  chrome: 'chrome',
  scene: 'scene',
  audio: 'scene'
}

const TAB_LABEL = new Map(STUDIO_TABS.map((t) => [t.value, t.label]))

const TAB_RENDERERS: Record<Exclude<StudioTab, 'inspect'>, (props: SectionProps) => ReactNode> = {
  palette: (props) => <LookPage {...props} fixedTab="colours" />,
  type: (props) => <LookPage {...props} fixedTab="typography" />,
  chrome: (props) => <ChromePage {...props} />,
  scene: (props) => (
    <div className="grid grid-cols-1 items-start gap-x-5 gap-y-3 @2xl:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <SceneryPage {...props} />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <SoundPage {...props} />
      </div>
    </div>
  )
}

export function ThemeEditor({
  draft,
  set,
  readOnly
}: {
  draft: ThemeDraft
  set: (patch: Partial<ThemeDraft>) => void
  readOnly: boolean
}) {
  const defaults = useResolvedLook(SEVEN_THEME)
  const [rawTab, setTab] = useViewPlace('themes.studioTab', 'inspect')
  const tab: StudioTab = LEGACY_TAB_MAP[rawTab] ?? 'inspect'
  const [changedOnly, setChangedOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [inspectTarget, setInspectTarget] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  useSlashFocus(searchRef, true)

  const searchIndex = useMemo(() => buildThemeSearchIndex(), [])
  const matches = useMemo(() => filterThemeSearch(searchIndex, query), [searchIndex, query])
  const tabMatchCounts = useMemo(() => {
    const counts = new Map<StudioTab, number>()
    for (const m of matches) counts.set(m.tab, (counts.get(m.tab) ?? 0) + 1)
    return counts
  }, [matches])

  const tabOptions = useMemo(
    () =>
      STUDIO_TABS.map((t) => {
        const count = query.trim() ? (tabMatchCounts.get(t.value) ?? 0) : 0
        return {
          ...t,
          label: count > 0 ? `${t.label} (${count})` : t.label
        }
      }),
    [query, tabMatchCounts]
  )

  const props: SectionProps = { draft, set, defaults, readOnly, query: query.trim() || undefined }
  const hasQuery = query.trim().length > 0

  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {/* Toolbar: Search + Changed only */}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <div className="min-w-36 flex-1">
          <SearchBar
            inputRef={searchRef}
            value={query}
            onChange={setQuery}
            onClear={() => setQuery('')}
            placeholder="Filter colours, fonts, blur, surfaces… (/)"
            count={hasQuery ? matches.length : undefined}
          />
        </div>
        <Button
          size="sm"
          variant={changedOnly ? 'secondary' : 'ghost'}
          icon={<ListChecks />}
          onClick={() => setChangedOnly((v) => !v)}
          title="Show only values that differ from Seven"
        >
          Changed
        </Button>
      </div>

      {/* Quick cross-tab jump chips when searching */}
      {hasQuery && (
        <div className="flex shrink-0 flex-wrap items-center gap-1 border-b border-line/25 pb-1.5">
          {matches.length === 0 ? (
            <span className="font-ui text-[11px] text-faint">No theme controls match “{query.trim()}”.</span>
          ) : (
            matches.slice(0, 8).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setTab(m.tab)
                  if (m.surfaceId) setInspectTarget(m.surfaceId)
                }}
                className={cn(
                  'inline-flex items-center gap-1 border px-1.5 py-0.5 font-ui text-[10.5px] transition-colors cursor-pointer',
                  tab === m.tab
                    ? 'border-accent/70 tone-well-60 text-ink'
                    : 'border-line/40 tone-panel-40 text-dim hover:border-line hover:text-ink'
                )}
              >
                <span>{m.label}</span>
                <span className="font-label text-[9px] caps text-faint">{TAB_LABEL.get(m.tab)}</span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Focused 4-tab bar */}
      <ShellTabs value={tab} options={tabOptions} onChange={(next) => setTab(next)} />

      {/* Active tab body */}
      {tab === 'inspect' ? (
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col',
            changedOnly && '[&_[data-inspector-section]:not(:has([data-changed=true]))]:hidden [&_[data-changed=false]]:hidden'
          )}
        >
          <ElementInspector {...props} requestedSurface={inspectTarget} onRequestedSurfaceHandled={() => setInspectTarget(null)} />
        </div>
      ) : (
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col overflow-y-auto pr-1 [&>*]:shrink-0',
            changedOnly &&
              '[&_[data-inspector-section]:not(:has([data-changed=true]))]:hidden [&_[data-changed=false]]:hidden'
          )}
        >
          <div className="w-full max-w-5xl">{TAB_RENDERERS[tab](props)}</div>
        </div>
      )}
    </div>
  )
}
