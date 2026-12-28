import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { graphTakes } from '@shared/graphTypes'
import { mapGraphLibrary } from '@shared/mapGen/nodes/library'
import { ensureMapGraphStoreLoaded } from '../../../../../store/mapGraphs'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, refShown } from '../PortPick'

const listGraphs = () => mapGraphLibrary.list()
const subscribeGraphs = (fn: () => void) => mapGraphLibrary.subscribe(fn)

function MapGraphPortEditor({ spec, value, onChange }: PortEditorProps) {
  useEffect(ensureMapGraphStoreLoaded, [])
  const entries = useSyncExternalStore(subscribeGraphs, listGraphs)
  const options = useMemo(() => {
    const isMutation = (e: (typeof entries)[number]) => Boolean(graphTakes(e.graph, mapNodeRegistry))
    return [...entries]
      .sort((a, b) => Number(isMutation(b)) - Number(isMutation(a)) || a.label.localeCompare(b.label))
      .map((e) => ({
        value: e.id,
        label: isMutation(e) ? e.label : `${e.label} (Replaces Terrain)`,
        group: isMutation(e) ? 'In-Place Mutations' : e.group ?? 'Generators (Replaces Terrain)',
        note: e.description
      }))
  }, [entries])
  return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'mapGraph', component: MapGraphPortEditor })
