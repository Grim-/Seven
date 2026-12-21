import { useEffect, useMemo, useState } from 'react'
import { Compass, Globe2, Plus } from 'lucide-react'
import { create } from 'zustand'
import { BOARD_KINDS, type EditableBoardKind } from '@shared/boards/boardIdentity'
import type { Storyboard, StoryboardPresentation, TargetWorldMode } from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useLive } from '../../../lib/useLive'
import { toast } from '../../../store/toasts'
import { BoardIcon, boardToneStyle } from '../../boards/BoardBadge'
import { Button, Modal } from '../../ui'
import { VisualEntityPicker } from '../inspector/pickers'
import { useLogicRecipes, useStoryRecipes } from './starterMeta'

export interface OpenCreateStoryboardOpts {
  /** World where the board will be saved (`''` for standalone / global boards). */
  worldId: string
  /** Optional board type to pre-select (`'storyboard'` or `'logic'`). */
  initialBoardKind?: EditableBoardKind
  /** Optional starting recipe id to highlight. */
  initialStarter?: string
  /** Called immediately with the saved board so callers can switch right onto it. */
  onCreated?: (board: Storyboard) => void
}

interface CreateStoryboardModalState {
  request: OpenCreateStoryboardOpts | null
  open: (opts: OpenCreateStoryboardOpts) => void
  close: () => void
}

export const useCreateStoryboardModal = create<CreateStoryboardModalState>((set) => ({
  request: null,
  open: (request) => set({ request }),
  close: () => set({ request: null })
}))

export function openCreateStoryboardModal(opts: OpenCreateStoryboardOpts): void {
  useCreateStoryboardModal.getState().open(opts)
}

const PRESENTATIONS: readonly { id: StoryboardPresentation; label: string; hint: string }[] = [
  { id: 'stage', label: 'Full Stage', hint: 'Cinematic illustrated full-viewport stage' },
  { id: 'inline', label: 'Inline Card', hint: 'Compact interactive card right inside Chat' }
]

const EDITABLE_KINDS: readonly EditableBoardKind[] = ['storyboard', 'logic']

export function CreateStoryboardModalHost() {
  const request = useCreateStoryboardModal((s) => s.request)
  const close = useCreateStoryboardModal((s) => s.close)

  const worlds =
    useLive(() => (request ? engine('worlds.list').catch(() => []) : Promise.resolve([])), 'worlds.changed', [Boolean(request)]) ?? []

  const storyRecipes = useStoryRecipes({ includeWorldOpening: Boolean(request?.worldId) })
  const logicRecipes = useLogicRecipes()

  const [boardKind, setBoardKind] = useState<EditableBoardKind>('storyboard')
  const [starter, setStarter] = useState<string>('prelude')
  const [presentation, setPresentation] = useState<StoryboardPresentation>('stage')
  const [targetWorldMode, setTargetWorldMode] = useState<TargetWorldMode>('running')
  const [targetWorldId, setTargetWorldId] = useState<string>('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (!request) return
    const nextKind: EditableBoardKind = request.initialBoardKind ?? 'storyboard'
    const pool = nextKind === 'logic' ? logicRecipes : storyRecipes
    const first = pool.find((st) => st.id === request.initialStarter) ?? pool[0]
    setBoardKind(nextKind)
    if (first) {
      setStarter(first.id)
      setPresentation(first.presentation)
    }
    setTargetWorldMode(request.worldId ? 'specific' : 'running')
    setTargetWorldId(request.worldId || '')
    setTitle('')
    setDescription('')
    setCreating(false)
  }, [request, storyRecipes, logicRecipes])

  const worldChoices = useMemo(
    () =>
      worlds.map((w) => ({
        value: w.id,
        label: w.name,
        note: w.id,
        group: 'Worlds',
        leading: <Compass className="h-3.5 w-3.5 text-accent" />
      })),
    [worlds]
  )

  if (!request) return null

  const pool = boardKind === 'logic' ? logicRecipes : storyRecipes
  const starterMeta = pool.find((st) => st.id === starter) ?? pool[0]
  const activeTone = boardToneStyle(boardKind)

  const switchBoardKind = (next: EditableBoardKind) => {
    setBoardKind(next)
    const nextPool = next === 'logic' ? logicRecipes : storyRecipes
    if (nextPool[0]) {
      setStarter(nextPool[0].id)
      setPresentation(nextPool[0].presentation)
    }
  }

  const handleCreate = async () => {
    if (creating) return
    setCreating(true)
    try {
      const created = await engine('storyboards.createStarter', {
        world: request.worldId,
        boardKind,
        title: title.trim() || undefined,
        starter,
        presentation: boardKind === 'logic' ? 'inline' : presentation,
        description: description.trim() || undefined,
        targetWorldMode,
        ...(targetWorldMode === 'specific' && targetWorldId ? { targetWorldId } : {})
      })
      const cb = request.onCreated
      close()
      cb?.(created)
      toast.success(`${BOARD_KINDS[boardKind].label} Created`, `Switched to "${created.title}"`)
    } catch (err) {
      failed(`Could not create ${BOARD_KINDS[boardKind].label.toLowerCase()}`)(err)
    } finally {
      setCreating(false)
    }
  }

  return (
    <Modal open={Boolean(request)} title={`New ${BOARD_KINDS[boardKind].label}`} onClose={close} wide>
      <div className="flex flex-col gap-4 font-ui">
        {/* Step 1: Board Type — Storyboard (Amber) vs Logic Board (Blue) */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {EDITABLE_KINDS.map((kind) => {
            const meta = BOARD_KINDS[kind]
            const tone = boardToneStyle(kind)
            const active = boardKind === kind
            return (
              <button
                key={kind}
                type="button"
                onClick={() => switchBoardKind(kind)}
                className={cn(
                  'flex items-start gap-2.5 border border-l-2 p-2.5 text-left transition-colors cursor-pointer',
                  tone.rail,
                  active ? tone.activeCard : 'border-line/50 tone-well-60 text-dim hover:border-line hover:text-ink'
                )}
              >
                <BoardIcon kind={kind} className="mt-0.5 h-4 w-4" />
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-display text-[12.5px] font-bold text-ink">{meta.label}</span>
                  <span className="text-[10.5px] leading-snug text-dim">{meta.purpose}</span>
                </div>
              </button>
            )
          })}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Board Name</span>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !creating) void handleCreate()
              }}
              placeholder={`e.g. ${starterMeta?.label ?? BOARD_KINDS[boardKind].label}`}
              className="h-8 w-full border border-line/60 tone-well-80 px-2.5 text-[12px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Short Purpose (Optional)</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !creating) void handleCreate()
              }}
              placeholder="Shown to you & agents when picking this board…"
              className="h-8 w-full border border-line/60 tone-well-80 px-2.5 text-[12px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </div>
        </div>

        {/* Purpose-built Starter Blueprints for the chosen Board Type */}
        <div className="flex flex-col gap-1">
          <span className="font-label text-[9.5px] font-bold caps-10 text-dim">
            {boardKind === 'logic' ? 'Logic Board Recipes (.logicrecipe)' : 'Storyboard Recipes (.storyrecipe)'}
          </span>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {pool.map((st) => {
              const active = starter === st.id
              return (
                <button
                  key={`${st.boardKind}-${st.id}`}
                  type="button"
                  onClick={() => {
                    setStarter(st.id)
                    setPresentation(st.presentation)
                  }}
                  className={cn(
                    'flex flex-col gap-0.5 border p-2 text-left transition-colors cursor-pointer',
                    active ? activeTone.activeCard : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                  )}
                >
                  <span className="font-display text-[11.5px] font-bold text-ink">{st.label}</span>
                  <span className="line-clamp-2 text-[10px] leading-snug text-dim">{st.hint}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Presentation (Storyboards only) & Target World */}
        <div className={cn('grid grid-cols-1 gap-3', boardKind === 'storyboard' && 'sm:grid-cols-2')}>
          {boardKind === 'storyboard' && (
            <div className="flex flex-col gap-1">
              <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Presentation</span>
              <div className="grid grid-cols-2 gap-1">
                {PRESENTATIONS.map((pr) => (
                  <button
                    key={pr.id}
                    type="button"
                    title={pr.hint}
                    onClick={() => setPresentation(pr.id)}
                    className={cn(
                      'h-8 border px-2 text-[11px] font-semibold transition-colors cursor-pointer',
                      presentation === pr.id
                        ? 'border-accent bg-accent/15 text-accent'
                        : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                    )}
                  >
                    {pr.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Target World</span>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setTargetWorldMode('running')}
                className={cn(
                  'inline-flex h-8 items-center justify-center gap-1.5 border px-2 text-[11px] font-semibold cursor-pointer',
                  targetWorldMode === 'running'
                    ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                <Globe2 className="h-3.5 w-3.5" />
                Running World
              </button>
              <button
                type="button"
                onClick={() => setTargetWorldMode('specific')}
                className={cn(
                  'inline-flex h-8 items-center justify-center gap-1.5 border px-2 text-[11px] font-semibold cursor-pointer',
                  targetWorldMode === 'specific'
                    ? 'border-accent bg-accent/15 text-accent'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                <Compass className="h-3.5 w-3.5" />
                Specific World
              </button>
            </div>
            {targetWorldMode === 'specific' && (
              <VisualEntityPicker
                value={targetWorldId || null}
                options={worldChoices}
                placeholder="Pick target world…"
                onChange={(v) => setTargetWorldId(v ?? '')}
              />
            )}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line/40 pt-3">
          <Button size="sm" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Plus className="h-3.5 w-3.5" />}
            disabled={creating}
            onClick={() => void handleCreate()}
          >
            {creating ? 'Creating…' : `Create ${BOARD_KINDS[boardKind].label}`}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
