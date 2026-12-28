import { componentClass, resolveParams, type ComponentDef } from '@shared/game/core'
import { PartCard } from './PartCard'
import { PartPicker } from './PartPicker'

export function PartsEditor({ host, value, onChange, focus = null }: { host: string; value: ComponentDef[]; onChange: (next: ComponentDef[]) => void; focus?: number | null }) {
  const shown = value.map((def, rawIndex) => ({ def, rawIndex })).filter(({ def }) => !componentClass(def.type)?.AUTHORING)
  const at = (i: number, def: ComponentDef) => onChange(value.map((d, j) => (j === i ? def : d)))
  const move = (shownIndex: number, by: number) => {
    const from = shown[shownIndex]
    const target = shown[shownIndex + by]
    if (!from || !target) return
    const next = [...value]
    ;[next[from.rawIndex], next[target.rawIndex]] = [next[target.rawIndex], next[from.rawIndex]]
    onChange(next)
  }
  const add = (type: string) => {
    const Class = componentClass(type)
    if (Class) onChange([...value, { type, ...resolveParams(Class.PARAMS, {}), comps: [] }])
  }
  return (
    <div className="flex flex-col gap-2">
      {shown.map(({ def, rawIndex }, shownIndex) => (
        <PartCard
          key={rawIndex}
          def={def}
          index={shownIndex}
          size={shown.length}
          focused={focus === rawIndex}
          onChange={(next) => at(rawIndex, next)}
          handlers={{
            duplicate: () => onChange([...value.slice(0, rawIndex + 1), structuredClone(def), ...value.slice(rawIndex + 1)]),
            move: (by) => move(shownIndex, by),
            remove: () => onChange(value.filter((_, j) => j !== rawIndex))
          }}
        />
      ))}
      <PartPicker host={host} onPick={add} />
    </div>
  )
}
