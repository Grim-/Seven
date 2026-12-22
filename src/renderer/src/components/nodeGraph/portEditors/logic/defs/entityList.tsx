import { useMemo } from 'react'
import { X } from 'lucide-react'
import { registerPortEditor, type PortEditorProps } from '../../registry'
import { PortPick } from '../PortPick'
import { actorOptions, useWorldActors } from '../worldActors'

function EntityListPortEditor({ spec, value, onChange }: PortEditorProps) {
  const actors = useWorldActors()
  const picked = Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []
  const nameOf = (id: string) => actors.find((a) => a.id === id)?.name ?? id
  const options = useMemo(() => actorOptions(actors.filter((a) => !picked.includes(a.id))), [actors, picked])
  return (
    <div className="flex w-44 flex-wrap items-center gap-1">
      {picked.map((id) => (
        <span key={id} className="flex h-5 items-center gap-1 border border-line/60 tone-well-60 px-1 font-ui text-[10.5px] text-ink">
          {nameOf(id)}
          <button
            type="button"
            title="Remove"
            onClick={() => onChange(picked.filter((p) => p !== id))}
            className="text-faint hover:text-alert cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
      <PortPick spec={spec} value="" options={options} onChange={(next) => next && onChange([...picked, next])} />
    </div>
  )
}

registerPortEditor({ id: 'entityList', component: EntityListPortEditor })
