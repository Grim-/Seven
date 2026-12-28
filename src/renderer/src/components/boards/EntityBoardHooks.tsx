import type { EditableBoardKind } from '@shared/boards/boardIdentity'
import type { PropertyOverrides } from '@shared/graphTypes'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import { cn } from '../../lib/cn'
import { useStoryboardOptions } from '../game/StoryboardSelect'
import { BoardBadge, boardToneStyle } from './BoardBadge'
import { BoardBindingEditor, type BoardBindingValue } from './BoardBindingEditor'

export interface EntityHookSlot {
  id: string
  label: string
  hint?: string
}

export interface EntityHookBinding {
  boardId: string
  boardKind?: EditableBoardKind
  propertyOverrides?: PropertyOverrides
  inlineBoard?: Storyboard
}

/**
 * Reusable zero-cloning lifecycle hook binder for Props, NPCs, Places, Regions, Items & Abilities.
 * Lets creators attach a Logic Board (blue) or Storyboard (amber) with typed exposed-property overrides,
 * or author a private one-off board inline when `allowInline` is enabled.
 */
export function EntityBoardHooks({
  worldId,
  slots,
  value,
  allowInline = false,
  onChange
}: {
  worldId: string
  slots: readonly EntityHookSlot[]
  value: Record<string, EntityHookBinding>
  allowInline?: boolean
  onChange: (next: Record<string, EntityHookBinding>) => void
}) {
  const { boards } = useStoryboardOptions(worldId)
  const boardById = new Map(boards.map((b) => [b.id, b]))

  const setSlot = (slotId: string, binding: BoardBindingValue | null) => {
    const next = { ...value }
    if (!binding || (!binding.boardId && !binding.inlineBoard)) delete next[slotId]
    else next[slotId] = binding
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-2 font-ui">
      {slots.map((slot) => {
        const binding = value[slot.id] ?? null
        const board = binding?.inlineBoard ?? (binding?.boardId ? boardById.get(binding.boardId) ?? null : null)
        const kind: EditableBoardKind = board
          ? isLogicBoard(board)
            ? 'logic'
            : 'storyboard'
          : binding?.boardKind === 'logic'
            ? 'logic'
            : 'storyboard'
        const tone = binding ? boardToneStyle(kind) : null

        return (
          <div
            key={slot.id}
            className={cn(
              'flex flex-col gap-1.5 border p-2',
              tone ? cn('border-l-2 border-line/50 tone-panel-40', tone.rail) : 'border-line/40 tone-well-35'
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="font-label text-[10px] font-bold caps-8 text-ink">{slot.label}</span>
                {binding && !binding.inlineBoard && <BoardBadge kind={kind} short />}
              </div>
            </div>

            <BoardBindingEditor
              worldId={worldId}
              value={binding}
              placeholder={slot.hint ?? 'Attach a Logic Board or Storyboard…'}
              allowInline={allowInline}
              defaultInlineTitle={slot.label}
              onChange={(next) => setSlot(slot.id, next)}
              onClear={() => setSlot(slot.id, null)}
            />
          </div>
        )
      })}
    </div>
  )
}
