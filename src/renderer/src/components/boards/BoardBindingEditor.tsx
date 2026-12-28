import { lazy, Suspense, useState } from 'react'
import { ArrowUpRight, Cpu, ExternalLink, Film, Pencil, Plus, Trash2 } from 'lucide-react'
import type { EditableBoardKind } from '@shared/boards/boardIdentity'
import type { PropertyOverrides } from '@shared/graphTypes'
import { storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import '@shared/game/storyboards/recipes'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { openLogicBoardEditor, openStoryboardEditor } from '../../lib/openStoryboard'
import { toast } from '../../store/toasts'
import { StoryboardSelect, useStoryboardOptions } from '../game/StoryboardSelect'
import { Button, Modal } from '../ui'
import { newBoardId } from '../worlds/boardCopy'
import { BoardBadge, boardToneStyle } from './BoardBadge'
import { BoardPropertyOverrides } from './BoardPropertyOverrides'

const LazyStoryboardGraphEditor = lazy(() =>
  import('../worlds/StoryboardGraphEditor').then((m) => ({ default: m.StoryboardGraphEditor }))
)
const LazyLogicBoardEditor = lazy(() =>
  import('./LogicBoardEditor').then((m) => ({ default: m.LogicBoardEditor }))
)

export interface BoardBindingValue {
  boardId: string
  boardKind?: EditableBoardKind
  propertyOverrides?: PropertyOverrides
  inlineBoard?: Storyboard
}

function makeBlankInlineBoard(kind: EditableBoardKind, title: string, worldId: string): Storyboard {
  const id = `inline_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`
  if (kind === 'logic') {
    return {
      id,
      worldId,
      title,
      description: '',
      boardKind: 'logic',
      presentation: 'inline',
      trigger: { on: 'manual' },
      entryNodeId: 'n_root',
      nodes: [{ id: 'n_root', kind: 'logic_root' as never, title: 'When Triggered', x: 80, y: 140, data: {} }],
      edges: [],
      updatedAt: Date.now()
    }
  }
  const blank = storyRecipeRegistry.get('blank')
  if (blank) return blank.build(worldId, id, title)
  return {
    id,
    worldId,
    title,
    description: '',
    boardKind: 'storyboard',
    presentation: 'stage',
    trigger: { on: 'manual' },
    entryNodeId: 'n_entry',
    nodes: [{ id: 'n_entry', kind: 'scene_line', title: 'Start', x: 80, y: 140, data: {} }],
    edges: [],
    updatedAt: Date.now()
  }
}

/**
 * Shared board-attachment editor used by Trigger Zones, Map Objects, and Entity hooks.
 * Supports:
 * - Referencing a reusable Logic Board or Storyboard (zero cloning) with typed `BoardPropertyOverrides`
 * - Creating/editing a private one-off (inline) board with 1-click "Promote to Library"
 */
export function BoardBindingEditor({
  worldId,
  value,
  inheritedOverrides,
  inheritedLabel,
  placeholder,
  allowInline = false,
  defaultInlineTitle = 'One-Off Board',
  onChange,
  onClear
}: {
  worldId: string
  value: BoardBindingValue | null
  inheritedOverrides?: PropertyOverrides
  inheritedLabel?: string
  placeholder?: string
  allowInline?: boolean
  defaultInlineTitle?: string
  onChange: (next: BoardBindingValue | null) => void
  onClear?: () => void
}) {
  const { boards } = useStoryboardOptions(worldId)
  const boardById = new Map(boards.map((b) => [b.id, b]))
  const [editingInline, setEditingInline] = useState(false)
  const [promoting, setPromoting] = useState(false)

  const inlineBoard = value?.inlineBoard ?? null
  const refBoard = !inlineBoard && value?.boardId ? boardById.get(value.boardId) ?? null : null
  const activeBoard = inlineBoard ?? refBoard
  const kind: EditableBoardKind = activeBoard
    ? isLogicBoard(activeBoard)
      ? 'logic'
      : 'storyboard'
    : value?.boardKind === 'logic'
      ? 'logic'
      : 'storyboard'
  const tone = value ? boardToneStyle(kind) : null

  const openSource = () => {
    if (!refBoard) return
    if (isLogicBoard(refBoard)) openLogicBoardEditor(refBoard.id)
    else openStoryboardEditor(refBoard.id)
  }

  const createInline = (boardKind: EditableBoardKind) => {
    const fresh = makeBlankInlineBoard(boardKind, defaultInlineTitle, worldId)
    onChange({
      boardId: fresh.id,
      boardKind,
      inlineBoard: fresh
    })
    setEditingInline(true)
  }

  const promoteInline = async () => {
    if (!inlineBoard || promoting) return
    setPromoting(true)
    try {
      const saved = await engine('storyboards.save', {
        world: worldId || '',
        storyboard: {
          ...structuredClone(inlineBoard),
          id: newBoardId(),
          worldId: worldId || '',
          updatedAt: Date.now()
        }
      })
      onChange({
        boardId: saved.id,
        boardKind: isLogicBoard(saved) ? 'logic' : 'storyboard',
        ...(value?.propertyOverrides ? { propertyOverrides: value.propertyOverrides } : {})
      })
      toast.success(
        'Promoted to Studio',
        `"${saved.title}" is now a reusable ${isLogicBoard(saved) ? 'Logic Board' : 'Storyboard'}`
      )
    } catch (err) {
      failed('Could not promote one-off board to library')(err)
    } finally {
      setPromoting(false)
    }
  }

  return (
    <div className="flex flex-col gap-1.5 font-ui">
      {inlineBoard ? (
        <div className={cn('flex flex-col gap-1.5 border border-l-2 border-line/50 tone-panel-45 p-2', tone?.rail)}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <BoardBadge kind={kind} short />
              <span className="truncate text-[11.5px] font-semibold text-ink">{inlineBoard.title}</span>
              <span className="shrink-0 border border-line/45 tone-well-60 px-1 py-0.5 font-label text-[8.5px] caps-8 text-dim">
                One-Off
              </span>
            </div>
            {onClear && (
              <Button size="sm" variant="ghost" onClick={onClear} title="Remove board">
                <Trash2 className="h-3 w-3 text-alert" />
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              icon={<Pencil className="h-3 w-3" />}
              onClick={() => setEditingInline(true)}
            >
              Edit One-Off
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={promoting}
              icon={<ArrowUpRight className="h-3 w-3" />}
              onClick={() => void promoteInline()}
              title="Move this one-off board into Studio so other objects and triggers can reuse it"
            >
              {promoting ? 'Promoting…' : 'Promote to Library'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <StoryboardSelect
                worldId={worldId}
                value={value?.boardId ?? null}
                placeholder={placeholder ?? 'Pick a reusable Logic Board or Storyboard…'}
                onChange={(boardId) => {
                  if (!boardId) return onChange(null)
                  const picked = boardById.get(boardId)
                  const sameBoard = value?.boardId === boardId
                  onChange({
                    boardId,
                    boardKind: picked && isLogicBoard(picked) ? 'logic' : 'storyboard',
                    ...(sameBoard && value?.propertyOverrides ? { propertyOverrides: value.propertyOverrides } : {})
                  })
                }}
              />
            </div>
            {refBoard && (
              <Button
                size="sm"
                variant="ghost"
                icon={<ExternalLink className="h-3 w-3" />}
                onClick={openSource}
                title={`Edit "${refBoard.title}" in Studio`}
              />
            )}
            {value && onClear && (
              <Button size="sm" variant="ghost" onClick={onClear} title="Clear board">
                <Trash2 className="h-3 w-3 text-alert" />
              </Button>
            )}
          </div>

          {allowInline && !value?.boardId && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                icon={<Cpu className="h-3 w-3 text-tint-blue" />}
                onClick={() => createInline('logic')}
                title="Create a private one-off Logic Board owned only by this item"
              >
                <Plus className="h-2.5 w-2.5" />
                One-Off Logic
              </Button>
              <Button
                size="sm"
                variant="ghost"
                icon={<Film className="h-3 w-3 text-accent" />}
                onClick={() => createInline('storyboard')}
                title="Create a private one-off Storyboard owned only by this item"
              >
                <Plus className="h-2.5 w-2.5" />
                One-Off Story
              </Button>
            </div>
          )}
        </div>
      )}

      {refBoard && value && (
        <BoardPropertyOverrides
          properties={refBoard.properties}
          overrides={value.propertyOverrides}
          inheritedOverrides={inheritedOverrides}
          inheritedLabel={inheritedLabel}
          onChange={(propertyOverrides) =>
            onChange({
              ...value,
              ...(propertyOverrides ? { propertyOverrides } : { propertyOverrides: undefined })
            })
          }
        />
      )}

      {editingInline && inlineBoard && (
        <Modal
          open
          onClose={() => setEditingInline(false)}
          title={`One-Off ${kind === 'logic' ? 'Logic Board' : 'Storyboard'} — ${inlineBoard.title}`}
          wide
        >
          <div className="flex h-[78vh] min-h-0 w-full flex-1 overflow-hidden">
            <Suspense fallback={<div className="flex flex-1 items-center justify-center text-xs text-dim">Loading editor…</div>}>
              {kind === 'logic' ? (
                <LazyLogicBoardEditor
                  board={inlineBoard}
                  worldId={worldId}
                  allBoards={[inlineBoard, ...boards]}
                  hideBoardBar
                  onSave={(next) =>
                    onChange({
                      boardId: next.id,
                      boardKind: 'logic',
                      inlineBoard: next
                    })
                  }
                  onSelectBoard={() => undefined}
                  onCreateNew={() => undefined}
                />
              ) : (
                <LazyStoryboardGraphEditor
                  worldId={worldId}
                  embeddedBoard={inlineBoard}
                  onChangeEmbeddedBoard={(next) =>
                    onChange({
                      boardId: next.id,
                      boardKind: 'storyboard',
                      inlineBoard: next
                    })
                  }
                  hideBoardBar
                />
              )}
            </Suspense>
          </div>
        </Modal>
      )}
    </div>
  )
}
