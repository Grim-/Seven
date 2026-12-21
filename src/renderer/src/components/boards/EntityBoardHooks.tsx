import { Trash2 } from 'lucide-react'
import type { EditableBoardKind } from '@shared/boards/boardIdentity'
import { isLogicBoard } from '@shared/game/storyboards'
import { cn } from '../../lib/cn'
import { StoryboardSelect, useStoryboardOptions } from '../game/StoryboardSelect'
import { Button, Field, Input } from '../ui'
import { BoardBadge, boardToneStyle } from './BoardBadge'

export interface EntityHookSlot {
  id: string
  label: string
  hint?: string
}

export interface EntityHookBinding {
  boardId: string
  boardKind?: EditableBoardKind
  subInputs?: Record<string, string>
}

/**
 * Reusable zero-cloning lifecycle hook binder for Props, NPCs, Places, Regions, Items & Abilities.
 * Lets creators attach a Logic Board (blue) or Storyboard (amber) with per-instance `subInputs`.
 */
export function EntityBoardHooks({
  worldId,
  slots,
  value,
  onChange
}: {
  worldId: string
  slots: readonly EntityHookSlot[]
  value: Record<string, EntityHookBinding>
  onChange: (next: Record<string, EntityHookBinding>) => void
}) {
  const { boards } = useStoryboardOptions(worldId)
  const boardById = new Map(boards.map((b) => [b.id, b]))

  const setSlot = (slotId: string, binding: EntityHookBinding | null) => {
    const next = { ...value }
    if (!binding || !binding.boardId) delete next[slotId]
    else next[slotId] = binding
    onChange(next)
  }

  return (
    <div className="flex flex-col gap-2 font-ui">
      {slots.map((slot) => {
        const binding = value[slot.id]
        const board = binding?.boardId ? boardById.get(binding.boardId) ?? null : null
        const kind: EditableBoardKind = board
          ? isLogicBoard(board)
            ? 'logic'
            : 'storyboard'
          : binding?.boardKind === 'logic'
            ? 'logic'
            : 'storyboard'
        const tone = binding?.boardId ? boardToneStyle(kind) : null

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
                {binding?.boardId && <BoardBadge kind={kind} short />}
              </div>
              {binding?.boardId && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSlot(slot.id, null)}
                  title={`Clear ${slot.label} hook`}
                >
                  <Trash2 className="h-3 w-3 text-alert" />
                </Button>
              )}
            </div>

            <StoryboardSelect
              worldId={worldId}
              value={binding?.boardId ?? null}
              placeholder={slot.hint ?? `Attach a Logic Board or Storyboard…`}
              onChange={(boardId) => {
                if (!boardId) return setSlot(slot.id, null)
                const picked = boardById.get(boardId)
                setSlot(slot.id, {
                  boardId,
                  boardKind: picked && isLogicBoard(picked) ? 'logic' : 'storyboard',
                  ...(binding?.subInputs ? { subInputs: binding.subInputs } : {})
                })
              }}
            />

            {board?.inputs && board.inputs.length > 0 && binding && (
              <div className="grid grid-cols-1 gap-1.5 border-t border-line/35 pt-1.5 sm:grid-cols-2">
                {board.inputs.map((inp) => (
                  <Field key={inp.key} label={inp.label || inp.key}>
                    <Input
                      value={binding.subInputs?.[inp.key] ?? ''}
                      onChange={(e) =>
                        setSlot(slot.id, {
                          ...binding,
                          subInputs: { ...(binding.subInputs ?? {}), [inp.key]: e.target.value }
                        })
                      }
                      placeholder={inp.defaultValue || `Override ${inp.key}…`}
                      className="h-7 text-[11px]"
                    />
                  </Field>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
