import { useId, useMemo } from 'react'
import { affordancesOf, createComponents, type ComponentDef } from '@shared/game/core'
import { InteractionPoint, interactionDefs } from '@shared/game/components/InteractionPoint'
import { Button, Input, NumberField } from '../ui'
import { registerParamEditor } from './params/registry'

const tokenActions = ['approach', 'talk', 'trade', 'room', 'loot', 'seal']

export function InteractionPoints({ value, onChange, sources, actions = tokenActions }: {
  value?: ComponentDef[]
  onChange: (next: ComponentDef[]) => void
  sources?: ComponentDef[]
  actions?: string[]
}) {
  const list = useId()
  const points = interactionDefs(value)
  const verbs = useMemo(() => affordancesOf(createComponents(sources)).flatMap(({ verb }) =>
    verb.key ? [verb.id, verb.key] : [verb.id]), [sources])
  const choices = [...new Set([...verbs, ...actions])]
  const patch = (index: number, change: Record<string, unknown>) =>
    onChange(points.map((point, i) => i === index ? { ...point, ...change } : point))
  const add = () => {
    const used = new Set(points.map(p => String(p.action ?? '')))
    const action = ['', ...choices].find(key => !used.has(key)) ?? ''
    onChange([...points, { type: InteractionPoint.type, action, x: 0, y: 0 }])
  }
  return (
    <div className="flex flex-col gap-1.5 text-[12px] text-ink">
      <Button size="sm" className="self-start" onClick={add}>Add interaction point</Button>
      <span className="text-dim">Offsets from centre in map pixels. +X right, +Y down. Leave the action blank for the default.</span>
      <datalist id={list}>{choices.map(id => <option key={id} value={id} />)}</datalist>
      {points.map((point, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1">
          <Input list={list} className="w-36" aria-label="Interaction" placeholder="Default"
            value={String(point.action ?? '')} onChange={e => patch(i, { action: e.target.value.trim() })} />
          {(['x', 'y'] as const).map(axis => (
            <label className="flex items-center gap-1" key={axis}>{axis.toUpperCase()}
              <NumberField className="w-16" value={Number(point[axis] ?? 0)}
                onChange={n => patch(i, { [axis]: n ?? 0 })} />
            </label>
          ))}
          <Button size="sm" variant="ghost" onClick={() => onChange(points.filter((_, j) => i !== j))}>Remove</Button>
        </div>
      ))}
      {new Set(points.map(p => p.action)).size < points.length &&
        <span className="text-warn">Duplicate interaction. The last matching point takes precedence.</span>}
    </div>
  )
}

registerParamEditor('interactionPoints', {
  wide: true,
  Editor: ({ value, values, onChange }) => <InteractionPoints
    value={Array.isArray(value) ? value : []}
    sources={Array.isArray(values?.components) ? values.components : []}
    onChange={onChange} />
})
