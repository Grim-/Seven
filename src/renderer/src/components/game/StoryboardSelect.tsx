import { useMemo, useState } from 'react'
import { Check, Pencil, Plus } from 'lucide-react'
import { BOARD_KINDS } from '@shared/boards/boardIdentity'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import { isTypedLogicGraph } from '@shared/game/logicBoards/graphDoc'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import '@shared/game/logicBoards/recipes'
import { useExtensions } from '../../lib/useExtensions'
import { BoardIcon } from '../boards/BoardBadge'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { Button } from '../ui'
import { BrowsePick, type BrowseOption } from '../ui/BrowsePick'
import { useUnsaved } from '../../lib/useUnsaved'
import { newBoardId } from '../worlds/boardCopy'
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

const LOGIC_RECIPE_OPTION_PREFIX = '__logic_recipe__:'

/** Every Logic Board recipe as an option. Its value is not a board's id: picking one opens it unsaved. */
function useLogicRecipeOptions(): BrowseOption[] {
  const recipes = useExtensions(logicRecipeRegistry)
  return useMemo(
    () =>
      recipes
        .filter((r) => r.id !== 'blank_logic')
        .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
        .map((r) => ({
          value: `${LOGIC_RECIPE_OPTION_PREFIX}${r.id}`,
          label: r.name,
          group: 'Logic Board Recipes (open unsaved)',
          note: `Logic Board Recipe${r.description ? ` — ${r.description}` : ''}`,
          leading: <BoardIcon kind="logic" className="h-3.5 w-3.5" />
        })),
    [recipes]
  )
}

/** The saved boards of a world and the global ones, and an option for each. */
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

    const pushBoard = (b: Storyboard, scopeLabel: 'World' | 'Global') => {
      if (seen.has(b.id)) return
      seen.add(b.id)
      boards.push(b)
      const kind = isLogicBoard(b) || isTypedLogicGraph(b) ? 'logic' : 'storyboard'
      options.push({
        value: b.id,
        label: b.title || b.id,
        group: b.tags?.[0] ?? (kind === 'logic' ? `${scopeLabel} logic boards` : `${scopeLabel} storyboards`),
        note: `${BOARD_KINDS[kind].label} · ${b.nodes.length} nodes${kind === 'storyboard' ? ` · ${PRESENTATION_LABEL[b.presentation ?? 'stage']}` : ''}${b.description ? ` — ${b.description}` : ''}`,
        leading: <BoardIcon kind={kind} className="h-3.5 w-3.5" />
      })
    }

    for (const b of worldBoards) pushBoard(b, 'World')
    for (const b of globalBoards) pushBoard(b, 'Global')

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
  const [edited, setEdited] = useState(false)
  const recipeOptions = useLogicRecipeOptions()
  const pickable = useMemo(() => [...options, ...recipeOptions], [options, recipeOptions])

  /** Opens a recipe as a new board that is saved, and picked, only by Save & Select. */
  const openRecipe = (recipeId: string, title?: string) => {
    const recipe = logicRecipeRegistry.get(recipeId)
    if (!recipe) return failed('Could not open that recipe')(new Error(`No Logic Board recipe "${recipeId}".`))
    setEditingBoard({
      ...recipe.build(worldId, newBoardId(), title),
      boardKind: 'logic',
      presentation: 'inline',
      targetWorldMode: worldId ? 'specific' : 'running',
      ...(worldId ? { targetWorldId: worldId } : {})
    })
    setEditingWorld(worldId)
    setIsNew(true)
    setEdited(false)
    setModalOpen(true)
  }

  const handleOpenEdit = async () => {
    if (!value) return
    const existing =
      boards.find((b) => b.id === value) ??
      (worldId ? await engine('storyboards.get', { world: worldId, id: value }) : null) ??
      (await engine('storyboards.get', { world: '', id: value }))
    if (!existing) return
    setEditingBoard({ ...existing })
    setEditingWorld(existing.worldId || '')
    setIsNew(false)
    setEdited(false)
    setModalOpen(true)
  }

  /** Saves the board and picks it; false when it could not. */
  const handleSaveAndSelect = async (): Promise<boolean> => {
    if (!editingBoard) return false
    const title = editingBoard.title.trim() || 'New Storyboard'
    const toSave: Storyboard = {
      ...editingBoard,
      worldId: editingWorld,
      title
    }
    const saved = await engine('storyboards.save', { world: editingWorld, storyboard: toSave }).catch(
      failed('Could not save storyboard')
    )
    if (!saved) return false
    onChange(saved.id)
    setModalOpen(false)
    return true
  }

  const { leave } = useUnsaved({
    name: editingBoard?.title || 'New Storyboard',
    unsaved: modalOpen && edited,
    save: handleSaveAndSelect,
    discard: () => setModalOpen(false)
  })
  const close = () => leave(() => setModalOpen(false))

  const handlePick = (picked: string | null) => {
    if (picked?.startsWith(LOGIC_RECIPE_OPTION_PREFIX)) openRecipe(picked.slice(LOGIC_RECIPE_OPTION_PREFIX.length))
    else onChange(picked)
  }

  return (
    <>
      <div className={cn('flex items-center gap-1.5 w-full', className)}>
        <div
          className="flex-1 min-w-0 h-full"
          onClick={(e) => e.stopPropagation()}
        >
          <BrowsePick
            value={value ?? null}
            options={pickable}
            placeholder={placeholder}
            onChange={handlePick}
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
                onClick={() => void handleOpenEdit().catch(failed('Could not open the storyboard'))}
                title="Edit this storyboard"
                className="h-full px-2 text-dim hover:text-tint-cyan border border-line/40 shrink-0"
                icon={<Pencil className="h-3 w-3" />}
              />
            )}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => openRecipe('blank_logic', 'New Logic Board')}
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
          title={isNew ? `${editingBoard.title} — Not Saved` :`Edit Storyboard — ${editingBoard.title || editingBoard.id}`}
          tag={editingWorld ? 'WORLD STORYBOARD' : 'GLOBAL STORYBOARD'}
          worldId={editingWorld}
          board={editingBoard}
          onChangeBoard={(next) => {
            setEditingBoard(next)
            setEdited(true)
          }}
          onClose={close}
          editableTitle
          footer={
            <>
              <span className="font-ui text-[11px] text-dim">
                Save &amp; Select keeps it with {editingWorld ? "this world's" : 'the global'} boards and picks it here.
              </span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="ghost" onClick={close}>
                  Cancel
                </Button>
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => void handleSaveAndSelect()}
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
