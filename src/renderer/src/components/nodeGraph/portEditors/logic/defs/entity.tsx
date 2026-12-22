import { useMemo } from 'react'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick, strOf } from '../PortPick'
import { actorOptions, useWorldActors } from '../worldActors'

function EntityPortEditor({ spec, value, onChange }: PortEditorProps) {
  const actors = useWorldActors()
  const options = useMemo(() => actorOptions(actors), [actors])
  return <PortPick spec={spec} value={strOf(value)} options={options} onChange={onChange} />
}

registerPortEditor({ id: 'entity', component: EntityPortEditor })
