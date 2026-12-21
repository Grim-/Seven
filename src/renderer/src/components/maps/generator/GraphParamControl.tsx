import { useEffect, useSyncExternalStore } from 'react'
import { GRAPH_CONTROL } from '@shared/mapGen/controls'
import { mapGraphLibrary } from '@shared/mapGen/nodes/library'
import { ensureMapGraphStoreLoaded } from '../../../store/mapGraphs'
import { BrowsePick } from '../../ui/BrowsePick'
import { registerParamControl, type ParamControlProps } from '../../canvasEditor/paramControls'

const listAll = () => mapGraphLibrary.list()
const subscribe = (fn: () => void) => mapGraphLibrary.subscribe(fn)

/** A text setting holding the id of a map graph from the graph library (built-in recipes, saved graphs, Module graphs). */
export function GraphParamControl({ value, label, onChange }: ParamControlProps) {
  useEffect(ensureMapGraphStoreLoaded, [])
  const entries = useSyncExternalStore(subscribe, listAll)
  const options = entries.map((e) => ({ value: e.id, label: e.label, group: e.group ?? 'Graphs', note: e.description }))
  return <BrowsePick value={value || null} options={options} placeholder={`Pick a ${label.toLowerCase()}`} searchable onChange={(v) => onChange(v ?? '')} />
}

registerParamControl({ id: GRAPH_CONTROL, component: GraphParamControl })
