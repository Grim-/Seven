import { useMemo } from 'react'
import { Compass, Download, FileUp, Play, Sparkles } from 'lucide-react'
import type { WorldMeta } from '@shared/world'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useApp } from '../../store/app'
import { usePlayHandoff } from '../../store/playHandoff'
import { AssetMedia } from '../pictures/AssetMedia'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { StudioHome } from '../studio/StudioHome'
import type { StudioItem, StudioNewSource, StudioRecipe } from '../studio/studioTypes'
import { Button } from '../ui'

interface Props {
  worlds: readonly WorldMeta[]
  onOpenWorld: (worldId: string) => void
  onCreateWorld: () => void
}

interface WorldItem extends StudioItem {
  world: WorldMeta
}

const DELETE_WARNING =
  'Every record goes with it, and its saves: their characters leave first, taking their state onto their sheets. Any linked Almanac keeps its frozen Chronicle and Codex snapshot.'

const NO_RECIPES: StudioRecipe[] = []

function worldNewSource(onCreateWorld: () => void): StudioNewSource {
  return {
    id: 'world',
    label: 'World',
    icon: <Compass className="h-3.5 w-3.5" />,
    useEntries: () => ({
      starts: [
        {
          id: 'forge',
          name: 'Forge New World',
          description: 'Atmosphere, cover art, starting map and cast.',
          icon: <Sparkles className="h-5 w-5" />,
          create: onCreateWorld
        }
      ],
      recipes: NO_RECIPES,
      create: onCreateWorld
    })
  }
}

const playWorld = (w: WorldMeta) => {
  usePlayHandoff.getState().request({ worldId: w.id, mode: 'enter_save' })
  useApp.getState().setView('play')
}

/** World Studio's landing page, on the shared `StudioHome`. */
export function WorldHome({ worlds, onOpenWorld, onCreateWorld }: Props) {
  const sources = useMemo(() => [worldNewSource(onCreateWorld)], [onCreateWorld])

  const items = useMemo<WorldItem[]>(
    () =>
      [...worlds]
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .map((w) => {
          const records = w.types.reduce((sum, t) => sum + t.count, 0)
          const cover = w.launch?.coverImage
          return {
            id: w.id,
            name: w.name,
            description: w.launch?.premise,
            tags: w.tags ?? [],
            icon: <Compass />,
            thumb: cover ? () => <AssetMedia id={cover} className="h-full w-full object-cover" /> : undefined,
            facts: (
              <>
                <span>
                  {records} record{records === 1 ? '' : 's'}
                </span>
                {w.updatedAt ? <span>· {new Date(w.updatedAt).toLocaleDateString()}</span> : null}
              </>
            ),
            world: w
          }
        }),
    [worlds]
  )

  const importWorld = () =>
    openPortableImport({
      targetKind: 'world',
      onImported: (imported) => {
        const first = imported.find((i) => i.kind === 'world' && i.id)
        if (first?.id) onOpenWorld(first.id)
      }
    })

  return (
    <StudioHome
      title="World Studio"
      icon={<Compass className="h-4.5 w-4.5" />}
      sources={sources}
      source="world"
      items={items}
      itemLabel="Worlds"
      emptyHint="Forge your first world with its own atmosphere, cover art, starting map, and cast."
      headerActions={
        <Button size="sm" variant="secondary" icon={<FileUp className="h-3.5 w-3.5" />} onClick={importWorld}>
          Import
        </Button>
      }
      onOpen={(i) => onOpenWorld(i.id)}
      onRename={(i, name) => void engine('worlds.rename', { id: i.id, name }).catch(failed(`Could not rename "${i.name}"`))}
      onSetTags={(i, tags) => void engine('worlds.setTags', { id: i.id, tags }).catch(failed(`Could not tag "${i.name}"`))}
      deleteItem={(i) => engine('worlds.delete', { id: i.id })}
      deleteWarning={DELETE_WARNING}
      actions={(i) => ({
        quick: [{ label: 'Play', icon: <Play className="h-3 w-3" />, onSelect: () => playWorld(i.world) }],
        menu: [
          { label: 'Play This World', icon: <Play className="h-3.5 w-3.5" />, onSelect: () => playWorld(i.world) },
          { label: 'Export World…', icon: <Download className="h-3.5 w-3.5" />, onSelect: () => openPortableExport({ items: [{ kind: 'world', id: i.id, title: i.name }] }) }
        ]
      })}
    />
  )
}
