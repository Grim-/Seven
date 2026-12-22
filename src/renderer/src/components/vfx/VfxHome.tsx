import { useEffect, useMemo } from 'react'
import { Copy, Download, FileUp, Repeat, Sparkles } from 'lucide-react'
import { isVfxPrefabLooping, type VfxPrefab } from '@shared/vfx'
import type { VfxGraph } from '@shared/vfxGraphs'
import { failed } from '../../lib/notify'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../store/vfxPrefabs'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { StudioHome } from '../studio/StudioHome'
import type { StudioItem } from '../studio/studioTypes'
import { Button } from '../ui'
import { VfxPreviewThumb } from './VfxPreviewThumb'
import { vfxNodeCountOf } from './VfxRecipeGallery'
import { copyVfxRecipe, newVfxId, vfxNewSource } from './vfxNewSource'

interface VfxItem extends StudioItem {
  graph: VfxGraph
}

function vfxFacts(graph: VfxGraph, prefab: VfxPrefab | null) {
  const nodes = vfxNodeCountOf(graph)
  return (
    <>
      <span>{graph.category || 'spell'} ·</span>
      <span>{graph.space || 'world'} ·</span>
      <span>
        {nodes} node{nodes === 1 ? '' : 's'}
      </span>
      {prefab && isVfxPrefabLooping(prefab) && (
        <span className="inline-flex items-center gap-0.5 text-tint-cyan">
          <Repeat className="h-2.5 w-2.5" />
          loop
        </span>
      )}
    </>
  )
}

/** Landing page for the VFX studio, on the shared `StudioHome`. */
export function VfxHome({ onOpenGraph, onOpenId }: { onOpenGraph: (graph: VfxGraph) => void; onOpenId: (id: string) => void }) {
  useEffect(ensureVfxPrefabStoreLoaded, [])
  const graphs = useVfxPrefabStore((s) => s.graphs)
  const prefabs = useVfxPrefabStore((s) => s.prefabs)
  const saveGraph = useVfxPrefabStore((s) => s.save)
  const removeGraph = useVfxPrefabStore((s) => s.remove)

  const sources = useMemo(() => [vfxNewSource(onOpenGraph)], [onOpenGraph])

  const items = useMemo<VfxItem[]>(
    () =>
      graphs
        .filter((g) => !g.builtin)
        .map((g) => {
          const prefab = prefabs.find((p) => p.id === g.id) ?? null
          return {
            id: g.id,
            name: g.name,
            description: g.description,
            tags: g.tags ?? [],
            graph: g,
            facts: vfxFacts(g, prefab),
            thumb: (live: boolean) => <VfxPreviewThumb prefab={prefab} cacheKey={`${g.id}:${g.updatedAt ?? 0}`} live={live} />
          }
        }),
    [graphs, prefabs]
  )

  const update = (g: VfxGraph, change: Partial<VfxGraph>, what: string) =>
    saveGraph({ ...g, ...change, updatedAt: Date.now() }).catch(failed(`Could not ${what}`))

  const duplicate = (g: VfxGraph) => onOpenGraph({ ...structuredClone(g), id: newVfxId(), name: `${g.name} Copy`, builtin: undefined, updatedAt: Date.now() })

  const handleImport = () =>
    openPortableImport({
      targetKind: 'vfx',
      onImported: (imported) => {
        const first = imported.find((i) => i.kind === 'vfx' && i.id)
        if (!first?.id) return
        ensureVfxPrefabStoreLoaded()
        onOpenId(first.id)
      }
    })

  return (
    <StudioHome
      title="VFX Studio"
      icon={<Sparkles className="h-4.5 w-4.5" />}
      sources={sources}
      source="vfx"
      items={items}
      itemLabel="Effects"
      emptyHint="Press New or pick a recipe above; save it in the editor to keep it here."
      headerActions={
        <Button size="sm" icon={<FileUp className="h-3.5 w-3.5" />} onClick={handleImport} title="Import a .vfxrecipe, sidecar sprites or .seven bundle">
          Import
        </Button>
      }
      onOpen={(i) => onOpenGraph(i.graph)}
      onRename={(i, name) => void update(i.graph, { name }, `rename "${i.name}"`)}
      onSetTags={(i, tags) => void update(i.graph, { tags }, `tag "${i.name}"`)}
      onDuplicate={(i) => duplicate(i.graph)}
      deleteItem={(i) => removeGraph(i.id)}
      actions={(i) => ({
        menu: [
          { label: 'Copy .vfxrecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyVfxRecipe(i.graph) },
          { label: 'Export…', icon: <Download className="h-3.5 w-3.5" />, onSelect: () => openPortableExport({ items: [{ kind: 'vfx', id: i.id, title: i.name }] }) }
        ]
      })}
    />
  )
}
