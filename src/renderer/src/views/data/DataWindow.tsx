import { useEffect, useRef, useState } from 'react'
import { useTools } from '../../store/tools'
import { openDataStudio, useDataStudio, type DataStudioId } from '../../lib/openDataStudio'
import { DATA_STUDIOS } from './studios'
import { ArrowLeft } from 'lucide-react'
import { Button, ListPane, ListToggle, MainPane, ReadingPane, SearchBox, Split } from '../../components/ui'
import { useListPrefs } from '../../lib/listPrefs'
import { useCompactLayout } from '../../lib/form'
import { useLibrary } from '../../lib/library'
import { Everything } from './Everything'
import { KindHeader } from './KindHeader'
import { KindPane } from './KindPane'
import { kindUi, ownViewKinds } from '../../registries/kinds'
import { KindRail } from './KindRail'
import { rememberSections } from './entryMenu'
import { recordOpenedEntry, useRecentEntries } from '../../lib/recentData'
import { useRememberedLocation } from '../../lib/window'
import type { DataSelection } from '../../store/data'
import { useDataHistory } from '../../store/dataHistory'

function useQuery(): [string, string, (q: string) => void] {
  const [query, setQuery] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 250)
    return () => clearTimeout(timer)
  }, [query])
  return [query, q, setQuery]
}

export function DataWindow() {
  const skip = ownViewKinds()
  const { sections } = useLibrary('', 8, skip)
  const start = sections?.find((s) => kindUi(s.kind).start)
  const [selected, select] = useRememberedLocation<DataSelection | null>(start ? { kind: start.kind, id: 'all' } : null)
  const [prefs, save] = useListPrefs('dataList', { open: true, width: 248 })
  const compact = useCompactLayout()
  const closed = new Set(prefs.closed ?? [])
  const [query, q, setQuery] = useQuery()
  const overview = useDataHistory((s) => s.overview)
  const setOverview = useDataHistory((s) => s.setOverview)
  const canBack = useDataHistory((s) => s.past.length > 0 && !s.checking)
  const back = () => void useDataHistory.getState().goBack(sections)
  const recentEntries = useRecentEntries()
  const { sections: found } = useLibrary(q, 20, skip, null, Boolean(q))
  useEffect(() => {
    if (sections) rememberSections(sections)
  }, [sections])
  useEffect(() => {
    if (selected && selected.id && selected.id !== 'all') recordOpenedEntry(selected.kind, selected.id)
  }, [selected?.kind, selected?.id])

  const modules = useTools((s) => s.list)
  const studios = DATA_STUDIOS.filter((s) => !s.module || modules.some((m) => m.id === s.module && m.state === 'on'))
  const studioId = useDataStudio((s) => s.studio)
  const studio = studios.find((s) => s.id === studioId) ?? null
  const leaveStudio = () => useDataStudio.setState({ studio: null })
  // Opening an entry or a kind from anywhere else (a link, a favourite, Back) shows it in place of the studio.
  const selectedKey = selected ? `${selected.kind}/${selected.id}` : ''
  const lastKey = useRef(selectedKey)
  useEffect(() => {
    if (lastKey.current === selectedKey) return
    lastKey.current = selectedKey
    leaveStudio()
  }, [selectedKey])

  const kind = selected ? (kindUi(selected.kind).showsAs ?? selected.kind) : null
  const Browser = kind ? kindUi(kind).browser : undefined
  const section = sections?.find((s) => s.kind === kind) ?? null

  const search = (
    <SearchBox
      value={query}
      onChange={(v) => {
        setQuery(v)
        if (v.trim()) {
          leaveStudio()
          select(null)
        }
      }}
      placeholder="Search everything · #tag"
    />
  )
  const toggle = (
    <ListToggle
      open={prefs.open}
      onToggle={() => save({ open: !prefs.open })}
      what="the list of kinds"
    />
  )

  if (!studio && sections && selected && section && Browser)
    return (
      <div className="h-full min-h-0 p-3 tablet:p-0">
        <Browser section={section} select={select} onBack={() => select(null)} />
      </div>
    )

  return (
    <div
      className="h-full min-h-0 p-3 tablet:p-0"
    >
      <Split>
        <ListPane
          id="data"
          open={prefs.open}
          width={prefs.width}
          min={200}
          max={420}
          reset={248}
          onWidth={(width) => save({ width })}
          onClose={() => save({ open: false })}
        >
          <aside className="panel-box flex h-full w-full flex-col">
            <div className="border-b border-line/40 p-2">{search}</div>
            <KindRail
              sections={sections ?? []}
              current={studio ? null : kind}
              closed={closed}
              overview={overview}
              recentCount={recentEntries.length}
              studios={studios}
              studio={studio?.id ?? null}
              onPickStudio={(id) => {
                setQuery('')
                openDataStudio(id as DataStudioId)
                if (compact) save({ open: false })
              }}
              onPickOverview={(mode) => {
                setQuery('')
                leaveStudio()
                setOverview(mode)
                select(null)
                if (compact) save({ open: false })
              }}
              onPick={(k) => {
                setQuery('')
                leaveStudio()
                select(k ? { kind: k, id: 'all' } : null)
                if (compact) save({ open: false })
              }}
              onToggle={(group) =>
                save({
                  closed: closed.has(group)
                    ? [...closed].filter((g) => g !== group)
                    : [...closed, group]
                })
              }
            />
          </aside>
        </ListPane>
        <MainPane id="data-main">
          <section className="flex h-full min-w-0 flex-1 flex-col gap-3">
            {studio ? (
              <>
                {!prefs.open && <div className="flex shrink-0 items-center gap-3">{toggle}</div>}
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                  <studio.Component />
                </div>
              </>
            ) : sections === null ? (
              <div className="font-ui text-[11px] text-dim">Loading…</div>
            ) : selected && section ? (
              <>
                <KindHeader section={section} selected={selected} select={select} lead={toggle} canBack={canBack} onBack={back} />
                <ReadingPane on={selected.id !== 'all'}>
                  <KindPane section={section} selected={selected} select={select} />
                </ReadingPane>
              </>
            ) : (
              <>
                <div className="flex shrink-0 items-center gap-3">
                  {toggle}
                  <Button size="sm" variant="ghost" icon={<ArrowLeft />} title="Back" disabled={!canBack} onClick={back} />
                  {!prefs.open && <div className="min-w-0 max-w-md flex-1">{search}</div>}
                </div>
                <Everything
                  sections={q ? (found ?? []) : sections}
                  query={q}
                  selected={selected}
                  select={select}
                  mode={overview}
                  onModeChange={setOverview}
                />
              </>
            )}
          </section>
        </MainPane>
      </Split>
    </div>
  )
}
