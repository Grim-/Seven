import { useMemo, useState } from 'react'
import { Check, Pencil, Plus } from 'lucide-react'
import { BOARD_KINDS } from '@shared/boards/boardIdentity'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import '@shared/game/logicBoards/recipes'
import { BoardIcon } from '../boards/BoardBadge'
import { toId } from '@shared/ids'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { Button } from '../ui'
import { BrowsePick, type BrowseOption } from '../ui/BrowsePick'
import { StoryboardFloatingWindow } from '../worlds/StoryboardFloatingWindow'
import { PRESENTATION_LABEL } from '../worlds/storyboardEditor/starterMeta'
import { useWorldScope } from './worldScope'

export interface StoryboardSelectProps {
  value?: string | null
  onChange: (storyboardId: string | null) => void
  /** Optional explicit world scope (defaults to nearest WorldScope context, or global ""). */
  worldId?: string | null
  placeholder?: string
  className?: string
  inlineButtonLabel?: string
  hideInlineButton?: boolean
}

export function useStoryboardOptions(explicitWorldId?: string | null): {
  boards: Storyboard[]
  options: BrowseOption[]
  worldId: string
} {
  const scopedWorld = useWorldScope()
  const worldId = (explicitWorldId !== undefined ? explicitWorldId : scopedWorld)?.trim() || ''

  const worldBoards =
    useLive<Storyboard[]>(
      () => (worldId ? engine('storyboards.list', { world: worldId }).catch(() => []) : Promise.resolve([])),
      'storyboards.changed',
      [worldId]
    ) ?? []

  const globalBoards =
    useLive<Storyboard[]>(
      () => engine('storyboards.list', { world: '' }).catch(() => []),
      'storyboards.changed',
      []
    ) ?? []

  return useMemo(() => {
    const seen = new Set<string>()
    const boards: Storyboard[] = []
    const options: BrowseOption[] = []

    for (const b of worldBoards) {
      if (seen.has(b.id)) continue
      seen.add(b.id)
      boards.push(b)
      const kind = isLogicBoard(b) ? 'logic' : 'storyboard'
      options.push({
        value: b.id,
        label: b.title || b.id,
        group: b.tags?.[0] ?? (kind === 'logic' ? 'World logic boards' : 'World storyboards'),
        note: `${BOARD_KINDS[kind].label} · ${b.nodes.length} nodes${kind === 'storyboard' ? ` · ${PRESENTATION_LABEL[b.presentation ?? 'stage']}` : ''}${b.description ? ` — ${b.description}` : ''}`,
        leading: <BoardIcon kind={kind} className="h-3.5 w-3.5" />
      })
    }

    for (const b of globalBoards) {
      if (seen.has(b.id)) continue
      seen.add(b.id)
      boards.push(b)
      const kind = isLogicBoard(b) ? 'logic' : 'storyboard'
      options.push({
        value: b.id,
        label: b.title || b.id,
        group: b.tags?.[0] ?? (kind === 'logic' ? 'Global logic boards' : 'Global storyboards'),
        note: `${BOARD_KINDS[kind].label} · ${b.nodes.length} nodes${kind === 'storyboard' ? ` · ${PRESENTATION_LABEL[b.presentation ?? 'stage']}` : ''}${b.description ? ` — ${b.description}` : ''}`,
        leading: <BoardIcon kind={kind} className="h-3.5 w-3.5" />
      })
    }

    return { boards, options, worldId }
  }, [worldBoards, globalBoards, worldId])
}

export function StoryboardSelect({
  value,
  onChange,
  worldId: explicitWorldId,
  placeholder = 'None (no storyboard)',
  className,
  inlineButtonLabel = '+ Storyboard',
  hideInlineButton = false
}: StoryboardSelectProps) {
  const { boards, options, worldId } = useStoryboardOptions(explicitWorldId)
  const [modalOpen, setModalOpen] = useState(false)
  const [editingBoard, setEditingBoard] = useState<Storyboard | null>(null)
  const [editingWorld, setEditingWorld] = useState<string>('')
  const [isNew, setIsNew] = useState(true)

  const handleOpenCreate = () => {
    const base = logicRecipeRegistry.get('blank_logic')!.build(worldId, '', 'New Logic Board')
    setEditingBoard(base)
    setEditingWorld(worldId)
    setIsNew(true)
    setModalOpen(true)
  }

  const handleOpenEdit = async () => {
    if (!value) return
    const existing = boards.find((b) => b.id === value)
    if (existing) {
      setEditingBoard({ ...existing })
      setEditingWorld(existing.worldId || '')
      setIsNew(false)
      setModalOpen(true)
      return
    }
    const fetched =
      (worldId ? await engine('storyboards.get', { world: worldId, id: value }).catch(() => null) : null) ??
      (await engine('storyboards.get', { world: '', id: value }).catch(failed('Could not open the storyboard')))
    if (fetched) {
      setEditingBoard({ ...fetched })
      setEditingWorld(fetched.worldId || '')
      setIsNew(false)
      setModalOpen(true)
    }
  }

  const handleSaveAndSelect = async () => {
    if (!editingBoard) return
    const title = editingBoard.title.trim() || 'New Storyboard'
    const id = isNew ? toId(title) || `storyboard_${Date.now().toString(36)}` : editingBoard.id
    const toSave: Storyboard = {
      ...editingBoard,
      id,
      worldId: editingWorld,
      title
    }
    const saved = await engine('storyboards.save', { world: editingWorld, storyboard: toSave }).catch(
      failed('Could not save storyboard')
    )
    if (!saved) return
    onChange(saved.id)
    setModalOpen(false)
  }

  return (
    <>
      <div className={cn('flex items-center gap-1.5 w-full', className)}>
        <div className="flex-1 min-w-0 h-full">
          <BrowsePick
            value={value ?? null}
            options={options}
            placeholder={placeholder}
            onChange={onChange}
            className="h-full w-full"
          />
        </div>

        {!hideInlineButton && (
          <div className="flex items-center gap-1 shrink-0 h-full">
            {value && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleOpenEdit}
                title="Edit this storyboard"
                className="h-full px-2 text-dim hover:text-tint-cyan border border-line/40 shrink-0"
                icon={<Pencil className="h-3 w-3" />}
              />
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={handleOpenCreate}
              title="Create a new storyboard"
              className="h-full px-2 text-[11px] font-bold text-tint-cyan border border-tint-cyan/40 hover:bg-tint-cyan/10 shrink-0"
              icon={<Plus className="h-3 w-3 text-tint-cyan" />}
            >
              {inlineButtonLabel}
            </Button>
          </div>
        )}
      </div>

      {editingBoard && (
        <StoryboardFloatingWindow
          open={modalOpen}
          title={isNew ? 'Create Storyboard' : `Edit Storyboard — ${editingBoard.title || editingBoard.id}`}
          tag={editingWorld ? 'WORLD STORYBOARD' : 'GLOBAL STORYBOARD'}
          worldId={editingWorld}
          board={editingBoard}
          onChangeBoard={setEditingBoard}
          onClose={() => setModalOpen(false)}
          editableTitle
          footer={
            <>
              <span className="font-ui text-[11px] text-dim">
                Saved to {editingWorld ? 'this world' : 'global'} Storyboards and selected immediately.
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleSaveAndSelect}
                  disabled={!editingBoard.title.trim()}
                  icon={<Check className="h-3.5 w-3.5" />}
                >
                  Save &amp; Select
                </Button>
              </div>
            </>
          }
        />
      )}
    </>
  )
}
