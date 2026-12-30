import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useViewPlace } from '../../../lib/viewPlace'
import { EmptyState, ExpandingTiles, SearchBar } from '../../ui'
import { FamilyFace } from './FamilyFace'
import { LaunchGrid } from './LaunchGrid'
import { LauncherSection } from './LauncherSection'
import { SlateManager } from './SlateManager'
import { launch, type LaunchFamily } from './launchItem'
import { useLaunchFamilies } from './useLaunchFamilies'

function matching(families: LaunchFamily[], q: string): LaunchFamily[] {
  const has = (text: string) => text.toLowerCase().includes(q)
  return families
    .map((f) => (has(f.title) ? f : { ...f, create: f.create && has(f.create.title) ? f.create : undefined, items: f.items.filter((i) => has(`${i.title} ${i.detail ?? ''}`)) }))
    .filter((f) => f.items.length || f.create)
}

/**
 * The slate launcher. On one side, the slates you have and their controls. On the other, a tile per type of thing you can open, each opening smoothly into its pictures.
 */
export function SlateLauncher({ onPickLibrary, onDone }: { onPickLibrary: () => void; onDone: () => void }) {
  const [query, setQuery] = useState('')
  const [openKey, setOpenKey] = useViewPlace<string | null>('slateLauncher.open', null)
  const search = useRef<HTMLInputElement>(null)
  const families = useLaunchFamilies(onPickLibrary)
  const q = query.trim().toLowerCase()
  const found = q ? matching(families, q) : []

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) search.current?.focus()
  }, [])

  const keys = (e: KeyboardEvent) => {
    if (e.key !== '/' || e.target === search.current) return
    e.preventDefault()
    search.current?.focus()
  }

  return (
    <div onKeyDown={keys} className="flex h-[min(42rem,80vh)] w-[min(64rem,94vw)] phone:flex-col phone:overflow-y-auto">
      <SlateManager />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col phone:flex-none">
        <div className="shrink-0 p-3 pb-2.5">
          <SearchBar inputRef={search} value={query} onChange={setQuery} onEscapeEmpty={onDone} placeholder="Find a chat, character, deck or widget" title="Search ( / )" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-1">
          {!q && (
            <ExpandingTiles
              openKey={openKey}
              onOpen={setOpenKey}
              tiles={families.map((family) => ({
                key: family.key,
                title: family.title,
                face: <FamilyFace family={family} />,
                drawer: family.items.length ? () => <LaunchGrid family={family} /> : undefined,
                onPress: () => (family.browse ? family.browse() : family.create && launch(family.create.open))
              }))}
            />
          )}
          {q && !found.length && <EmptyState title="Nothing matches">Try another word, or pick from the library.</EmptyState>}
          <div className="flex flex-col gap-4 pb-2">
            {found.map((family) => (
              <LauncherSection key={family.key} title={family.title}>
                <LaunchGrid family={family} />
              </LauncherSection>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
