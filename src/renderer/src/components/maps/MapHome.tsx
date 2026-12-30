import { useMemo, useState } from 'react'
import { FileUp, Map as MapIcon, Sparkles, Upload } from 'lucide-react'
import type { MapData, MapMeta } from '@shared/maps'
import { outlineEdit, type MapOutline } from '@shared/mapLayers'
import { completeMapLayer } from '@shared/mapLayers/completeMap'
import type { LibrarySection } from '@shared/types'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import type { DataSelection } from '../../store/data'
import { graphTileset } from './generator/graphTileset'
import { toast } from '../../store/toasts'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { StudioHome } from '../studio/StudioHome'
import type { StudioItem } from '../studio/studioTypes'
import { Button } from '../ui'
import { MapImporter } from './MapImporter'
import { MapThumb } from './MapSurfaces'
import { MapGeneratorSlateBody, type GeneratedGraph } from './MapGeneratorSlateBody'
import { MAP_RECIPE_WORK, closeMapRecipeDraft, editMapRecipeDraft, useMapRecipeDraft } from './generator/mapRecipeDraft'
import { MAP_CELL, mapStudioSources } from './mapNewSource'

interface MapItem extends StudioItem {
  meta: MapMeta
}

const EMPTY_MAPS: MapMeta[] = []

/** A map without its chunks: what renaming or tagging it changes. */
async function getOutline(id: string): Promise<MapOutline> {
  const outline = await engine('maps.outline', { id })
  if (!outline) throw new Error('That map no longer exists')
  return outline
}

/** Landing page for Map Studio, on the shared `StudioHome`. */
export function MapHome({
  select
}: {
  section: LibrarySection
  selected: DataSelection
  select: (s: DataSelection | null) => void
}) {
  const maps = useLive<MapMeta[]>(() => engine('maps.list'), 'maps.changed', []) ?? EMPTY_MAPS
  const [creating, setCreating] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const recipe = useMapRecipeDraft((s) => s.draft)

  const [activeSource, setActiveSource] = useState<'map' | 'mutator'>('map')
  const sources = useMemo(() => mapStudioSources({ open: (m) => select({ kind: 'map', id: m.id }), show: () => select({ kind: 'map', id: 'all' }) }), [select])

  const items = useMemo<MapItem[]>(
    () =>
      [...maps]
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .map((m) => ({
          id: m.id,
          name: m.name,
          tags: m.tags ?? [],
          meta: m,
          facts: (
            <>
              {m.updatedAt && <span>· {new Date(m.updatedAt).toLocaleDateString()}</span>}
            </>
          ),
          thumb: () => <MapThumb id={m.id} />
        })),
    [maps]
  )

  const updateMap = async (id: string, change: Partial<MapData>, what: string) => {
    try {
      const outline = await getOutline(id)
      await engine('maps.saveParts', { edit: outlineEdit(outline, { ...outline.map, ...change }) })
    } catch (err) {
      failed(`Could not ${what}`)(err)
    }
  }

  const duplicate = async (m: MapMeta) => {
    try {
      const created = await engine('maps.duplicate', { id: m.id, name: `${m.name} Copy` })
      toast.success('Duplicated', `Created "${created.name}"`)
    } catch (err) {
      failed(`Could not duplicate "${m.name}"`)(err)
    }
  }

  const remove = (m: MapMeta) => engine('maps.remove', { id: m.id })

  const createFromGenerated = async ({ graph }: GeneratedGraph, fallbackName: string) => {
    if (creating) return
    setCreating(true)
    try {
      const w = graph.width
      const h = graph.height
      const created = await engine('maps.create', {
        name: graph.name || fallbackName,
        init: {
          tile: { w: MAP_CELL, h: MAP_CELL },
          layers: [completeMapLayer(graph.name || fallbackName, w, h)],
          ...(graph.tags?.length ? { tags: [...graph.tags] } : {}),
          generator: graph
        }
      })
      // A new map has nothing to take back: the change's record goes as soon as it is made.
      const tileset = await graphTileset(created, graph)
      const made = await engine('maps.applyGraph', { target: { kind: 'blueprint', map: created.id }, graph, label: graph.name || fallbackName, ...(tileset ? { tileset } : {}) })
      await engine('maps.dropChange', { id: made.undo })
      closeMapRecipeDraft()
      select({ kind: 'map', id: created.id })
      toast.success('Map Created', `Created "${created.name}"`)
    } catch (err) {
      failed('Could not create map from recipe')(err)
    } finally {
      setCreating(false)
    }
  }

  if (recipe) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
        <MapGeneratorSlateBody
          key={recipe.opened}
          initialGraph={recipe.graph}
          applyLabel="Create Map"
          backLabel="Map Studio"
          backTitle="Back to Map Studio, making no map"
          onGenerate={(cfg) => createFromGenerated(cfg, recipe.graph.name)}
          onGraph={editMapRecipeDraft}
          onArmStamp={() => toast.info('Open a Map to Stamp', 'Click Create Map to save this graph into a new map first.')}
          workKey={MAP_RECIPE_WORK}
          openedFrom={recipe.from}
          onDiscard={closeMapRecipeDraft}
          onClose={closeMapRecipeDraft}
        />
      </div>
    )
  }

  return (
    <>
      <StudioHome
        title="Map Studio"
        icon={<MapIcon className="h-4.5 w-4.5" />}
        sources={sources}
        source={activeSource}
        onSource={(id) => setActiveSource(id === 'mutator' ? 'mutator' : 'map')}
        items={items}
        itemLabel="Maps"
        emptyHint="Press New, or pick a Map Generator or Map Mutator above."
        headerActions={
          <>
            <Button size="sm" icon={<FileUp className="h-3.5 w-3.5" />} onClick={() => setImportOpen(true)} title="Import a Tiled map (.tmj) with layers, tilesets and collision">
              Import Tiled
            </Button>
            <Button size="sm" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => openPortableImport({ targetKind: 'mapgraph' })} title="Import a .maprecipe, JSON graph or .sevenpack">
              Import recipe
            </Button>
          </>
        }
        onOpen={(i) => select({ kind: 'map', id: i.id })}
        onRename={(i, name) => void updateMap(i.id, { name }, `rename "${i.name}"`)}
        onSetTags={(i, tags) => void updateMap(i.id, { tags }, `tag "${i.name}"`)}
        onDuplicate={(i) => void duplicate(i.meta)}
        deleteItem={(i) => remove(i.meta)}
        actions={(i) => ({
          menu: [{ label: 'Export…', icon: <Upload className="h-3.5 w-3.5" />, onSelect: () => openPortableExport({ kind: 'map', entries: [i.id] }) }]
        })}
      />
      {importOpen && <MapImporter onClose={() => setImportOpen(false)} />}
    </>
  )
}
