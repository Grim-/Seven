import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  Bot,
  Clapperboard,
  Copy,
  Cpu,
  Download,
  FileUp,
  Film,
  Play,
  Radio,
  Save,
  Search,
  Sparkles,
  Trash2
} from 'lucide-react'
import { BOARD_KINDS, type EditableBoardKind } from '@shared/boards/boardIdentity'
import { logicRecipeRegistry } from '@shared/extensions/logicBoards/recipes'
import { storyRecipeRegistry } from '@shared/extensions/storyboards/recipes'
import '@shared/game/logicBoards/recipes'
import '@shared/game/storyboards/recipes'
import { formatLogicRecipe } from '@shared/graphTypes/logicRecipeDsl'
import { formatStoryRecipe } from '@shared/graphTypes/storyRecipeDsl'
import {
  isLogicBoard,
  type Storyboard,
  type StoryboardPresentation
} from '@shared/game/storyboards'
import type { LibrarySection } from '@shared/types'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLive } from '../../lib/useLive'
import { useChatStoryboards } from '../../store/chatStoryboards'
import type { DataSelection } from '../../store/data'
import { toast } from '../../store/toasts'
import { BoardIcon, boardToneStyle } from '../boards/BoardBadge'
import { LogicBoardEditor } from '../boards/LogicBoardEditor'
import { openPortableExport, openPortableImport } from '../portability/portabilityStore'
import { Button, Input, SearchBar, Segmented, confirmDelete, openMenu, type MenuItem } from '../ui'
import { StoryboardGraphEditor } from './StoryboardGraphEditor'
import { PRESENTATION_LABEL, useLogicRecipes, useStoryRecipes } from './storyboardEditor/starterMeta'

const EMPTY_BOARDS: Storyboard[] = []

/**
 * Visual Studio Landing & Creation Flow (`home` screen for Storyboards & Logic Boards).
 * Strictly separated into two top-level tabs:
 * - **Storyboards** (Amber) — `.storyrecipe` presets & narrative Storyboards only.
 * - **Logic Boards** (Blue) — `.logicrecipe` presets & mechanics/events Logic Boards only.
 */
export function StoryboardHome({
  select
}: {
  section: LibrarySection
  selected: DataSelection
  select: (s: DataSelection | null) => void
}) {
  const boards =
    useLive<Storyboard[]>(() => engine('storyboards.list', { world: '' }).catch(() => EMPTY_BOARDS), 'storyboards.changed', []) ?? EMPTY_BOARDS

  const storyRecipes = useStoryRecipes()
  const logicRecipes = useLogicRecipes()

  const [activeTab, setActiveTab] = useState<EditableBoardKind>('storyboard')
  const [newName, setNewName] = useState('')
  const [presentation, setPresentation] = useState<StoryboardPresentation>('stage')
  const [creating, setCreating] = useState(false)
  const [search, setSearch] = useState('')
  const [preview, setPreview] = useState<{ board: Storyboard; kind: EditableBoardKind } | null>(null)

  const storyBoards = useMemo(() => boards.filter((b) => !isLogicBoard(b)), [boards])
  const logicBoards = useMemo(() => boards.filter((b) => isLogicBoard(b)), [boards])

  const tabBoards = activeTab === 'logic' ? logicBoards : storyBoards

  const filteredBoards = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...tabBoards]
      .filter((b) => {
        if (!q) return true
        return (
          b.title.toLowerCase().includes(q) ||
          b.id.toLowerCase().includes(q) ||
          (b.description ?? '').toLowerCase().includes(q) ||
          (b.tags ?? []).some((tg) => tg.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  }, [tabBoards, search])

  const openRecipePreview = (
    starter: string,
    defaultPres?: StoryboardPresentation,
    boardKind: EditableBoardKind = activeTab
  ) => {
    const title = newName.trim() || undefined
    if (boardKind === 'logic') {
      const rec = logicRecipeRegistry.get(starter)
      if (!rec) {
        void createFromRecipe(starter, defaultPres, boardKind)
        return
      }
      const draft = rec.build('', `preview_${starter}`, title)
      setPreview({ board: draft, kind: 'logic' })
      return
    }
    const rec = storyRecipeRegistry.get(starter)
    if (!rec) {
      void createFromRecipe(starter, defaultPres, boardKind)
      return
    }
    const draft = rec.build('', `preview_${starter}`, title)
    if (defaultPres) draft.presentation = defaultPres
    setPreview({ board: draft, kind: 'storyboard' })
  }

  const savePreviewCopy = async () => {
    if (!preview || creating) return
    setCreating(true)
    try {
      const id = `sb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
      const toSave: Storyboard = {
        ...preview.board,
        id,
        worldId: '',
        updatedAt: Date.now()
      }
      const saved = await engine('storyboards.save', { world: '', storyboard: toSave })
      setPreview(null)
      setNewName('')
      select({ kind: 'storyboard', id: saved.id })
      toast.success(`${BOARD_KINDS[preview.kind].label} Saved`, `Saved "${saved.title}" to Studio`)
    } catch (err) {
      failed(`Could not save ${BOARD_KINDS[preview.kind].label.toLowerCase()}`)(err)
    } finally {
      setCreating(false)
    }
  }

  const createFromRecipe = async (
    starter: string,
    defaultPres?: StoryboardPresentation,
    boardKind: EditableBoardKind = activeTab
  ) => {
    if (creating) return
    setCreating(true)
    try {
      const created = await engine('storyboards.createStarter', {
        world: '',
        boardKind,
        title: newName.trim() || undefined,
        starter,
        presentation: boardKind === 'logic' ? 'inline' : (defaultPres ?? presentation),
        targetWorldMode: 'running'
      })
      setNewName('')
      select({ kind: 'storyboard', id: created.id })
      toast.success(`${BOARD_KINDS[boardKind].label} Created`, `Opened "${created.title}"`)
    } catch (err) {
      failed(`Could not create ${BOARD_KINDS[boardKind].label.toLowerCase()}`)(err)
    } finally {
      setCreating(false)
    }
  }

  const handleImport = () => {
    openPortableImport({
      targetKind: 'storyboard',
      onImported: (imported) => {
        const first = imported.find((i) => i.kind === 'storyboard' && i.id)
        if (first?.id) select({ kind: 'storyboard', id: first.id })
      }
    })
  }

  const handleDelete = (b: Storyboard) => {
    const label = isLogicBoard(b) ? 'logic board' : 'storyboard'
    confirmDelete(`Delete "${b.title}"?`, `This ${label} will be permanently removed.`, async () => {
      await engine('storyboards.delete', { world: b.worldId || '', id: b.id }).catch(failed(`Could not delete "${b.title}"`))
    })
  }

  const copyRecipe = (b: Storyboard) => {
    const logic = isLogicBoard(b)
    const ext = logic ? '.logicrecipe' : '.storyrecipe'
    const text = logic ? formatLogicRecipe(b) : formatStoryRecipe(b)
    void navigator.clipboard
      .writeText(text)
      .then(() => toast.success(`Copied ${ext}`, `"${b.title}" copied to clipboard`))
      .catch(failed(`Could not copy ${ext}`))
  }

  const runLogicLive = (b: Storyboard) => {
    void engine('logicBoards.runLive', {
      worldId: b.worldId || '',
      boardId: b.id,
      board: b,
      signal: b.trigger?.signals?.[0]
    })
      .then((res) => {
        const detail = res.appliedLog.length
          ? res.appliedLog.slice(0, 3).join(' · ')
          : `Executed ${res.steps.length} step(s)`
        toast.success(`Ran "${b.title}"`, detail)
      })
      .catch(failed(`Could not run "${b.title}"`))
  }

  const menuFor = (b: Storyboard): MenuItem[] => [
    { label: 'Open in Studio', icon: <Clapperboard className="h-3.5 w-3.5" />, onSelect: () => select({ kind: 'storyboard', id: b.id }) },
    isLogicBoard(b)
      ? { label: 'Run Live', icon: <Play className="h-3.5 w-3.5" />, onSelect: () => runLogicLive(b) }
      : { label: 'Run in Chat', icon: <Play className="h-3.5 w-3.5" />, onSelect: () => useChatStoryboards.getState().launchTest(b.id) },
    {
      label: isLogicBoard(b) ? 'Copy .logicrecipe' : 'Copy .storyrecipe',
      icon: <Copy className="h-3.5 w-3.5" />,
      onSelect: () => copyRecipe(b)
    },
    {
      label: 'Export…',
      icon: <Download className="h-3.5 w-3.5" />,
      onSelect: () => openPortableExport({ items: [{ kind: 'storyboard', id: b.id, title: b.title }] })
    },
    { label: 'Delete', icon: <Trash2 className="h-3.5 w-3.5" />, danger: true, onSelect: () => handleDelete(b) }
  ]

  const isLogic = activeTab === 'logic'
  const activeTone = boardToneStyle(activeTab)
  const activeMeta = BOARD_KINDS[activeTab]

  if (preview) {
    const isLogicPreview = preview.kind === 'logic'
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line/60 tone-sidebar-90 px-4 py-2 font-ui">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button
              size="sm"
              variant="ghost"
              icon={<ArrowLeft className="h-3.5 w-3.5" />}
              onClick={() => setPreview(null)}
            >
              Back to Studio
            </Button>
            <span className="h-4 w-px bg-line/60" aria-hidden />
            <span
              className={cn(
                'border px-1.5 py-0.5 font-label text-[9.5px] font-bold caps-10',
                isLogicPreview
                  ? 'border-tint-blue/50 bg-tint-blue/12 text-tint-blue'
                  : 'border-accent/50 bg-accent/12 text-accent'
              )}
            >
              RECIPE PREVIEW · NOT SAVED
            </span>
            <span className="truncate font-display text-[13px] font-bold text-ink">{preview.board.title}</span>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={creating}
            icon={<Save className="h-3.5 w-3.5" />}
            onClick={() => void savePreviewCopy()}
          >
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

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-5 font-ui text-ink">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* Top-Level Tab Switcher — Storyboards (Amber) vs Logic Boards (Blue) */}
        <div role="tablist" aria-label="Board studio sections" className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            role="tab"
            aria-selected={!isLogic}
            onClick={() => {
              setActiveTab('storyboard')
              setSearch('')
            }}
            className={cn(
              'flex items-center justify-between gap-3 border border-t-2 px-4 py-3 text-left transition-colors cursor-pointer',
              !isLogic
                ? 'border-accent border-t-accent bg-accent/12 text-ink'
                : 'border-line/50 border-t-accent/40 tone-panel-70 text-dim hover:border-accent/60 hover:text-ink'
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center border',
                  !isLogic ? 'border-accent bg-accent/18 text-accent' : 'border-line/50 tone-well-60 text-accent/80'
                )}
              >
                <Film className="h-4.5 w-4.5" />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="font-display text-[15px] font-bold tracking-wide text-ink">Storyboards</span>
                <span className="truncate text-[11px] text-dim">{BOARD_KINDS.storyboard.purpose}</span>
              </div>
            </div>
            <span
              className={cn(
                'shrink-0 border px-2 py-0.5 font-data text-[11px] font-bold',
                !isLogic ? 'border-accent/60 bg-accent/15 text-accent' : 'border-line/50 tone-well-60 text-dim'
              )}
            >
              {storyBoards.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isLogic}
            onClick={() => {
              setActiveTab('logic')
              setSearch('')
            }}
            className={cn(
              'flex items-center justify-between gap-3 border border-t-2 px-4 py-3 text-left transition-colors cursor-pointer',
              isLogic
                ? 'border-tint-blue border-t-tint-blue bg-tint-blue/12 text-ink'
                : 'border-line/50 border-t-tint-blue/40 tone-panel-70 text-dim hover:border-tint-blue/60 hover:text-ink'
            )}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center border',
                  isLogic ? 'border-tint-blue bg-tint-blue/18 text-tint-blue' : 'border-line/50 tone-well-60 text-tint-blue/80'
                )}
              >
                <Cpu className="h-4.5 w-4.5" />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="font-display text-[15px] font-bold tracking-wide text-ink">Logic Boards</span>
                <span className="truncate text-[11px] text-dim">{BOARD_KINDS.logic.purpose}</span>
              </div>
            </div>
            <span
              className={cn(
                'shrink-0 border px-2 py-0.5 font-data text-[11px] font-bold',
                isLogic ? 'border-tint-blue/60 bg-tint-blue/15 text-tint-blue' : 'border-line/50 tone-well-60 text-dim'
              )}
            >
              {logicBoards.length}
            </span>
          </button>
        </div>

        {/* Dedicated Creation Panel for Active Tab ONLY */}
        <section
          className={cn(
            'flex flex-col gap-3 border border-l-2 tone-panel-85 p-4',
            isLogic ? 'border-tint-blue/40 border-l-tint-blue' : 'border-accent/40 border-l-accent'
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BoardIcon kind={activeTab} className="h-4 w-4" />
              <h2 className="font-display text-[13.5px] font-bold text-ink">
                New {activeMeta.label}
              </h2>
              <span className="font-data text-[10px] text-faint">
                {isLogic ? '.logicrecipe' : '.storyrecipe'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={`${activeMeta.label} name (optional)…`}
                className="h-7 w-52 text-[11.5px]"
              />
              {!isLogic && (
                <Segmented
                  value={presentation}
                  onChange={(v) => setPresentation(v as StoryboardPresentation)}
                  options={[
                    { value: 'stage', label: 'Full Stage' },
                    { value: 'inline', label: 'Inline Card' }
                  ]}
                />
              )}
            </div>
          </div>

          {!isLogic ? (
            /* Storyboard Recipes ONLY (Amber) */
            <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2 lg:grid-cols-4">
              {storyRecipes.map((rec, idx) => (
                <button
                  key={rec.id}
                  type="button"
                  disabled={creating}
                  onClick={() => openRecipePreview(rec.id, rec.presentation, 'storyboard')}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    openMenu(e, rec.label, [
                      {
                        label: 'Inspect Recipe (No Copy)',
                        icon: <Film className="h-3.5 w-3.5 text-accent" />,
                        onSelect: () => openRecipePreview(rec.id, rec.presentation, 'storyboard')
                      },
                      {
                        label: 'Create Saved Copy…',
                        icon: <Save className="h-3.5 w-3.5 text-ok" />,
                        onSelect: () => void createFromRecipe(rec.id, rec.presentation, 'storyboard')
                      }
                    ])
                  }}
                  className={cn(
                    'group flex flex-col gap-2 border p-3 text-left transition-colors cursor-pointer',
                    idx === 0
                      ? 'border-accent/50 bg-accent/10 hover:border-accent hover:bg-accent/16'
                      : 'border-line/55 tone-well-60 hover:border-accent/65 hover:bg-accent/8'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <Sparkles className="h-4.5 w-4.5 text-accent" />
                    <span className="border border-accent/35 px-1.5 py-0.5 font-data text-[9px] font-bold uppercase text-accent">
                      {rec.presentation === 'inline' ? 'INLINE' : 'STAGE'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-display text-[13px] font-bold text-ink">{rec.label}</span>
                    <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">{rec.hint}</span>
                  </div>
                </button>
              ))}

              <button
                type="button"
                disabled={creating}
                onClick={handleImport}
                className="group flex flex-col gap-2 border border-line/55 tone-well-60 p-3 text-left transition-colors hover:border-accent/65 hover:bg-accent/8 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <FileUp className="h-4.5 w-4.5 text-accent" />
                  <span className="border border-line/50 px-1.5 py-0.5 font-data text-[9px] text-dim">IMPORT</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-[13px] font-bold text-ink">Import Storyboard</span>
                  <span className="text-[10.5px] leading-snug text-dim">
                    Bring in a `.storyrecipe`, JSON, PNG card, or `.sevenpack` bundle.
                  </span>
                </div>
              </button>
            </div>
          ) : (
            /* Logic Board Recipes ONLY (Blue) */
            <div className="grid grid-cols-1 gap-2.5 tablet:grid-cols-2 lg:grid-cols-3">
              {logicRecipes.map((rec, idx) => (
                <button
                  key={rec.id}
                  type="button"
                  disabled={creating}
                  onClick={() => openRecipePreview(rec.id, 'inline', 'logic')}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    openMenu(e, rec.label, [
                      {
                        label: 'Inspect Recipe (No Copy)',
                        icon: <Cpu className="h-3.5 w-3.5 text-tint-blue" />,
                        onSelect: () => openRecipePreview(rec.id, 'inline', 'logic')
                      },
                      {
                        label: 'Create Saved Copy…',
                        icon: <Save className="h-3.5 w-3.5 text-ok" />,
                        onSelect: () => void createFromRecipe(rec.id, 'inline', 'logic')
                      }
                    ])
                  }}
                  className={cn(
                    'group flex flex-col gap-2 border p-3 text-left transition-colors cursor-pointer',
                    idx === 0
                      ? 'border-tint-blue/50 bg-tint-blue/10 hover:border-tint-blue hover:bg-tint-blue/16'
                      : 'border-line/55 tone-well-60 hover:border-tint-blue/65 hover:bg-tint-blue/8'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <Cpu className="h-4.5 w-4.5 text-tint-blue" />
                    <span className="border border-tint-blue/35 px-1.5 py-0.5 font-data text-[9px] font-bold uppercase text-tint-blue">
                      {rec.category ?? 'LOGIC'}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-display text-[13px] font-bold text-ink">{rec.label}</span>
                    <span className="line-clamp-2 text-[10.5px] leading-snug text-dim">{rec.hint}</span>
                  </div>
                </button>
              ))}

              <button
                type="button"
                disabled={creating}
                onClick={handleImport}
                className="group flex flex-col gap-2 border border-line/55 tone-well-60 p-3 text-left transition-colors hover:border-tint-blue/65 hover:bg-tint-blue/8 cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <FileUp className="h-4.5 w-4.5 text-tint-blue" />
                  <span className="border border-line/50 px-1.5 py-0.5 font-data text-[9px] text-dim">IMPORT</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="font-display text-[13px] font-bold text-ink">Import Logic Board</span>
                  <span className="text-[10.5px] leading-snug text-dim">
                    Bring in a `.logicrecipe`, JSON, PNG card, or `.sevenpack` bundle.
                  </span>
                </div>
              </button>
            </div>
          )}
        </section>

        {/* Dedicated Gallery for Active Tab ONLY */}
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={cn('font-label text-[10.5px] font-bold caps-12', activeTone.text)}>
              Your {activeMeta.plural} ({filteredBoards.length})
            </span>
            {tabBoards.length > 0 && (
              <div className="w-60">
                <SearchBar
                  value={search}
                  onChange={setSearch}
                  placeholder={`Filter ${activeMeta.plural.toLowerCase()}…`}
                />
              </div>
            )}
          </div>

          {filteredBoards.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 border border-dashed border-line/50 tone-well-40 py-10 text-center">
              <Search className="h-5 w-5 text-faint" />
              <span className="text-[12px] text-dim">
                {tabBoards.length === 0
                  ? `No ${activeMeta.plural.toLowerCase()} yet — pick any ${isLogic ? '.logicrecipe' : '.storyrecipe'} above to create your first.`
                  : `No ${activeMeta.plural.toLowerCase()} match that search.`}
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 tablet:grid-cols-2 lg:grid-cols-3">
              {filteredBoards.map((b) => {
                const signalsCount = b.trigger?.signals?.length ?? 0
                return (
                  <div
                    key={b.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => select({ kind: 'storyboard', id: b.id })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        select({ kind: 'storyboard', id: b.id })
                      }
                    }}
                    onContextMenu={(e) => openMenu(e, b.title || b.id, menuFor(b))}
                    className={cn(
                      'group flex flex-col justify-between gap-2.5 border border-l-2 border-line/50 tone-panel-80 p-3 text-left transition-colors hover:border-line hover:tone-panel-90 cursor-pointer',
                      activeTone.rail
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className={cn('flex h-7 w-7 shrink-0 items-center justify-center border', activeTone.badge)}>
                          <BoardIcon kind={activeTab} className="h-3.5 w-3.5" />
                        </div>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="truncate font-display text-[13px] font-bold text-ink">{b.title || b.id}</span>
                          <div className="flex flex-wrap items-center gap-1.5 font-data text-[9.5px] text-faint">
                            {!isLogic && (
                              <span>{PRESENTATION_LABEL[b.presentation ?? 'stage'] ?? 'Full Stage'} ·</span>
                            )}
                            <span>
                              {b.nodes.length} node{b.nodes.length === 1 ? '' : 's'}
                            </span>
                            {isLogic && b.dmCallable && (
                              <span className="inline-flex items-center gap-0.5 text-tint-blue">
                                <Bot className="h-2.5 w-2.5" />
                                DM
                              </span>
                            )}
                            {isLogic && signalsCount > 0 && (
                              <span className="inline-flex items-center gap-0.5 text-tint-cyan">
                                <Radio className="h-2.5 w-2.5" />
                                {signalsCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                        <button
                          type="button"
                          title={isLogic ? 'Run Live (headless)' : 'Run in Chat'}
                          onClick={(e) => {
                            e.stopPropagation()
                            if (isLogic) runLogicLive(b)
                            else useChatStoryboards.getState().launchTest(b.id)
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center border border-line/50 tone-well-70 text-dim hover:border-accent hover:text-accent cursor-pointer"
                        >
                          <Play className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          title={`Delete "${b.title}"`}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDelete(b)
                          }}
                          className="inline-flex h-6 w-6 items-center justify-center border border-line/50 tone-well-70 text-dim hover:border-alert hover:text-alert cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {b.description && (
                      <p className="line-clamp-2 text-[11px] leading-snug text-dim">{b.description}</p>
                    )}

                    {b.tags && b.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {b.tags.slice(0, 4).map((tg) => (
                          <span key={tg} className="border border-line/40 tone-well-60 px-1.5 py-0.5 font-data text-[9px] text-faint">
                            #{tg}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
