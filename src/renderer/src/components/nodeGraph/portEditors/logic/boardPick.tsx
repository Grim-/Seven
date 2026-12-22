import { useMemo } from 'react'
import { engine } from '../../../../lib/ipc'
import { useLive } from '../../../../lib/useLive'
import type { PortEditorProps } from '../registry'
import { PortPick, refShown } from './PortPick'

/** Picks a board of one kind: Logic Boards when `logic`, else Storyboards. */
export function makeBoardPortEditor(logic: boolean) {
  return function BoardPortEditor({ spec, value, onChange }: PortEditorProps) {
    const boards = useLive(() => engine('storyboards.list', { world: '' }), 'storyboards.changed') ?? []
    const options = useMemo(
      () =>
        boards
          .filter((b) => (b.boardKind === 'logic') === logic)
          .map((b) => ({ value: b.id, label: b.title || b.id, group: logic ? 'Logic Boards' : 'Storyboards' })),
      [boards]
    )
    return <PortPick spec={spec} value={refShown(spec, value)} options={options} onChange={onChange} />
  }
}
