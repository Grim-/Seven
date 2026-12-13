import { useState } from 'react'
import { acceptsOf, affordancesOf, createComponents, emitsOf, verbLabel, type ComponentDef } from '@shared/game/core'
import { hasStoryboardBinding } from '@shared/game/storyboards'
import { ALL_SIGNALS, actText, wireActKind, wireChoices, wireChoiceKey, type WireAct } from '@shared/game/wireActs'
import type { Wire } from '@shared/maps'
import { ConditionsListEditor } from '../../game/params/ConditionsParam'
import { FlagSelect } from '../../game/FlagSelect'
import { Button, Input, Modal } from '../../ui'
import { BrowsePick } from '../../ui/BrowsePick'
import { StoryboardBindingEditor } from '../StoryboardBindingEditor'

interface Props {
  world: string
  initial: Wire
  name: (key: string) => string
  piecesOf: (key: string) => ComponentDef[]
  save: (wire: Wire) => void
  close: () => void
}

export const outputs = (defs: ComponentDef[]) => emitsOf(createComponents(defs))

function choices(defs: ComponentDef[], name: string) {
  const target = createComponents(defs)
  return wireChoices({
    signals: acceptsOf(target),
    verbs: affordancesOf(target).map(({ verb }) => ({ id: verb.key ?? verb.id, label: verbLabel(verb, name) }))
  })
}

export function wireLabel(wire: Wire, name: Props['name'], piecesOf: Props['piecesOf']) {
  const signal = wire.signal === ALL_SIGNALS ? 'Any signal' : wire.signal
  const target = name(wire.to)
  const choice = choices(piecesOf(wire.to), target).find(o => o.value === wireChoiceKey(wire.act))
  const action = choice?.label ?? wireActKind(wire.act.type)?.describe(wire.act, signal) ?? wire.act.type
  return name(wire.from) + ' · ' + signal + ' → ' + target + ' · ' + action
}

export function WireCard({ world, initial, name, piecesOf, save, close }: Props) {
  const [wire, set] = useState(initial)
  const { from, to, signal, act } = wire
  const options = choices(piecesOf(to), name(to))
  const signals = outputs(piecesOf(from)).map(s => ({ value: s.signal, label: s.label, group: 'Signals' }))
  signals.push({ value: ALL_SIGNALS, label: 'Any signal', group: 'Signals' })
  const selected = wireChoiceKey(act)
  const patch = (next: Partial<WireAct>) => set({ ...wire, act: { ...act, ...next } })
  const valid = signals.some(s => s.value === signal) && options.some(o => o.value === selected)
    && (!act.body || hasStoryboardBinding(act.body)) && (act.flag === undefined || !!actText(act.flag))
  return (
    <Modal open title="Wire" onClose={close} wide>
      <div className="flex flex-col gap-3 p-3">
        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0 text-ink">{name(from)}
            <BrowsePick value={signal} options={signals} placeholder="Choose signal" clearable={false} onChange={value => value && set({ ...wire, signal: value })} />
          </div>
          <div className="min-w-0 text-ink">{name(to)}
            <BrowsePick value={selected} options={options} placeholder="Choose action" clearable={false} onChange={value => {
              const choice = options.find(o => o.value === value)
              if (choice) set({ ...wire, act: choice.act })
            }} />
          </div>
        </div>
        {!!act.body && <StoryboardBindingEditor worldId={world} title={name(from) + ' → ' + name(to)} value={act.body} onChange={body => patch({ body })} />}
        {act.flag !== undefined && <div className="flex gap-2">
          <FlagSelect world={world} value={actText(act.flag)} onChange={flag => patch({ flag: flag ?? '' })} />
          <Input value={actText(act.value)} placeholder="Clear" onChange={e => patch({ value: e.target.value })} />
        </div>}
        <ConditionsListEditor value={wire.when ?? []} onChange={when => set({ ...wire, when })} />
        <div className="flex justify-end gap-2"><Button variant="secondary" onClick={close}>Cancel</Button>
          <Button disabled={!valid} onClick={() => save(wire)}>Save wire</Button>
        </div>
      </div>
    </Modal>
  )
}
