import { useMemo, useState } from 'react'
import { ArrowLeft, Bot, Copy, Cpu, Download, FileUp, Film, Play, Radio, Save } from 'lucide-react'
import { BOARD_KINDS, type EditableBoardKind } from '@shared/boards/boardIdentity'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import { storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import '@shared/game/logicBoards/recipes'
import '@shared/game/storyboards/recipes'
import { formatLogicRecipe } from '@shared/graphTypes/logicRecipeDsl'
import { formatStoryRecipe } from '@shared/graphTypes/storyRecipeDsl'
import { isLogicBoard, type Storyboard } from '@shared/game/storyboards'
import type { LibrarySection } from '@shared/types'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { newBoardId, saveBoardCopy } from './boardCopy'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useChatStoryboards } from '../../store/chatStoryboards'
import type { DataSelection } from '../../store/data'
import { toast } from '../../store/toasts'
import { BoardPreview } from '../boards/BoardPreview'
import { LogicBoardEditor } from '../boards/LogicBoardEditor'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { StudioHome } from '../studio/StudioHome'
import type { StudioItem } from '../studio/studioTypes'
import { Button, type MenuItem } from '../ui'
import { StoryboardGraphEditor } from './StoryboardGraphEditor'
import { logicNewSource, storyNewSource } from './boardNewSources'
import { PRESENTATION_LABEL } from './storyboardEditor/starterMeta'

const EMPTY_BOARDS: Storyboard[] = []

interface BoardItem extends StudioItem {
  board: Storyboard
}

function boardFacts(b: Storyboard) {
  const logic = isLogicBoard(b)
  const signals = b.trigger?.signals?.length ?? 0
  return (
    <>
      {!logic && <span>{PRESENTATION_LABEL[b.presentation ?? 'stage']} ·</span>}
      <span>
        {b.nodes.length} node{b.nodes.length === 1 ? '' : 's'}
      </span>
      {logic && b.dmCallable && (
        <span className="inline-flex items-center gap-0.5 text-tint-blue">
          <Bot className="h-2.5 w-2.5" />
          DM
        </span>
      )}
      {logic && signals > 0 && (
        <span className="inline-flex items-center gap-0.5 text-tint-cyan">
          <Radio className="h-2.5 w-2.5" />
          {signals}
        </span>
      )}
    </>
  )
}

/** Landing page for a single board kind (Storyboards OR Logic Boards), on the shared `StudioHome`. */
function BoardKindHome({
  kind,
  select
}: {
  kind: EditableBoardKind
  section: LibrarySection
  selected: DataSelection
  select: (s: DataSelection | null) => void
}) {
  const isLogic = kind === 'logic'
  const dataKind = isLogic ? 'logic_board' : 'storyboard'
  const boards = useLive<Storyboard[]>(() => engine('storyboards.list', { world: '' }), 'storyboards.changed', []) ?? EMPTY_BOARDS
  const [creating, setCreating] = useState(false)
  const [preview, setPreview] = useState<{ board: Storyboard; kind: EditableBoardKind } | null>(null)

  const openRecipePreview = (recipeKind: EditableBoardKind, starter: string) => {
    const rec = recipeKind === 'logic' ? logicRecipeRegistry.get(starter) : storyRecipeRegistry.get(starter)
    if (!rec) return
    setPreview({ board: rec.build('', `preview_${starter}`), kind: recipeKind })
  }

  const sources = useMemo(() => {
    const opts = { open: (b: Storyboard) => select({ kind: dataKind, id: b.id }), onInspect: openRecipePreview }
    return [isLogic ? logicNewSource(opts) : storyNewSource(opts)]
  }, [select, dataKind, isLogic])

  const items = useMemo<BoardItem[]>(
    () =>
      boards
        .filter((b) => isLogic === isLogicBoard(b))
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .map((b) => ({ id: b.id, name: b.title || b.id, description: b.description, tags: b.tags ?? [], facts: boardFacts(b), thumb: () => <BoardPreview board={b} />, board: b })),
    [boards, isLogic]
  )

  const saveBoard = (b: Storyboard, what: string) =>
    engine('storyboards.save', { world: b.worldId || '', storyboard: { ...b, updatedAt: Date.now() } }).catch(failed(`Could not ${what}`))

  const savePreviewCopy = async () => {
    if (!preview || creating) return
    setCreating(true)
    try {
      const saved = await engine('storyboards.save', { world: '', storyboard: { ...preview.board, id: newBoardId(), worldId: '', updatedAt: Date.now() } })
      setPreview(null)
      select({ kind: preview.kind === 'logic' ? 'logic_board' : 'storyboard', id: saved.id })
      toast.success(`${BOARD_KINDS[preview.kind].label} Saved`, `Saved "${saved.title}"`)
    } catch (err) {
      failed(`Could not save ${BOARD_KINDS[preview.kind].label.toLowerCase()}`)(err)
    } finally {
      setCreating(false)
    }
  }

  const remove = (b: Storyboard) => engine('storyboards.delete', { world: b.worldId || '', id: b.id })

  const copyRecipe = (b: Storyboard) => {
    const logic = isLogicBoard(b)
    const ext = logic ? '.logicrecipe' : '.storyrecipe'
    void navigator.clipboard
      .writeText(logic ? formatLogicRecipe(b) : formatStoryRecipe(b))
      .then(() => toast.success(`Copied ${ext}`, `"${b.title}" copied to clipboard`))
      .catch(failed(`Could not copy ${ext}`))
  }

  const runLogicLive = (b: Storyboard) =>
    engine('logicBoards.runLive', { worldId: b.worldId || '', boardId: b.id, board: b, signal: b.trigger?.signals?.[0] })
      .then((res) => toast.success(`Ran "${b.title}"`, res.appliedLog.length ? res.appliedLog.slice(0, 3).join(' · ') : `Executed ${res.steps.length} step(s)`))
      .catch(failed(`Could not run "${b.title}"`))

  const actionsFor = (b: Storyboard) => {
    const run: MenuItem = isLogicBoard(b)
      ? { label: 'Run Live', icon: <Play className="h-3 w-3" />, onSelect: () => void runLogicLive(b) }
      : { label: 'Run in Chat', icon: <Play className="h-3 w-3" />, onSelect: () => useChatStoryboards.getState().launchTest(b.id) }
    return {
      quick: [run],
      menu: [
        run,
        { label: isLogicBoard(b) ? 'Copy .logicrecipe' : 'Copy .storyrecipe', icon: <Copy className="h-3.5 w-3.5" />, onSelect: () => copyRecipe(b) },
        { label: 'Export…', icon: <Download className="h-3.5 w-3.5" />, onSelect: () => openPortableExport({ items: [{ kind: 'storyboard', id: b.id, title: b.title }] }) }
      ]
    }
  }

  const handleImport = () =>
    openPortableImport({
      targetKind: dataKind,
      onImported: (imported) => {
        const first = imported.find((i) => (i.kind === 'storyboard' || i.kind === 'logic_board') && i.id)
        if (first?.id) select({ kind: first.kind, id: first.id })
      }
    })

  if (preview) {
    const isLogicPreview = preview.kind === 'logic'
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line/60 tone-sidebar-90 px-4 py-2 font-ui">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button size="sm" variant="ghost" icon={<ArrowLeft className="h-3.5 w-3.5" />} onClick={() => setPreview(null)}>
              Back to Studio
            </Button>
            <span className="h-4 w-px bg-line/60" aria-hidden />
            <span
              className={cn(
                'border px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-10',
                isLogicPreview ? 'border-tint-blue/50 bg-tint-blue/12 text-tint-blue' : 'border-accent/50 bg-accent/12 text-accent'
              )}
            >
              RECIPE PREVIEW · NOT SAVED
            </span>
            <span className="truncate font-display text-[13px] font-bold text-ink">{preview.board.title}</span>
          </div>
          <Button size="sm" variant="primary" disabled={creating} icon={<Save className="h-3.5 w-3.5" />} onClick={() => void savePreviewCopy()}>
            {creating ? 'Saving…' : 'Save Copy to Studio'}
          </Button>
        </div>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {isLogicPreview ? (
            <LogicBoardEditor
              board={preview.board}
              worldId=""
              allBoards={[preview.board]}
              hideBoardBar
              onBack={() => setPreview(null)}
              onSave={(next) => setPreview({ board: next, kind: 'logic' })}
              onSelectBoard={() => undefined}
              onCreateNew={() => void savePreviewCopy()}
            />
          ) : (
            <StoryboardGraphEditor
              worldId=""
              embeddedBoard={preview.board}
              onChangeEmbeddedBoard={(next) => setPreview({ board: next, kind: 'storyboard' })}
              hideBoardBar
              onBack={() => setPreview(null)}
            />
          )}
        </div>
      </div>
    )
  }

  const meta = BOARD_KINDS[kind]
  const studioTitle = isLogic ? 'Logic Board Studio' : 'Storyboard Studio'
  return (
    <StudioHome
      title={studioTitle}
      icon={isLogic ? <Cpu className="h-4.5 w-4.5 text-tint-blue" /> : <Film className="h-4.5 w-4.5 text-accent" />}
      sources={sources}
      source={kind}
      items={items}
      itemLabel={meta.plural}
      emptyHint={`${meta.purpose}. Press New or pick a starter above to make your first ${meta.label.toLowerCase()}.`}
      headerActions={
        <Button size="sm" icon={<FileUp className="h-3.5 w-3.5" />} onClick={handleImport} title={`Import a ${isLogic ? '.logicrecipe' : '.storyrecipe'}, JSON, PNG card or .sevenpack`}>
          Import
        </Button>
      }
      onOpen={(i) => select({ kind: dataKind, id: i.id })}
      onRename={(i, title) => void saveBoard({ ...i.board, title }, `rename "${i.board.title}"`)}
      onSetTags={(i, tags) => void saveBoard({ ...i.board, tags }, `tag "${i.board.title}"`)}
      onDuplicate={(i) => void saveBoardCopy(i.board)}
      deleteItem={(i) => remove(i.board)}
      actions={(i) => actionsFor(i.board)}
    />
  )
}

/** Data Rail home for narrative Storyboards. */
export function StoryboardHome(props: { section: LibrarySection; selected: DataSelection; select: (s: DataSelection | null) => void }) {
  return <BoardKindHome {...props} kind="storyboard" />
}

/** Data Rail home for mechanical Logic Boards. */
export function LogicBoardHome(props: { section: LibrarySection; selected: DataSelection; select: (s: DataSelection | null) => void }) {
  return <BoardKindHome {...props} kind="logic" />
}
