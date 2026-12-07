import { useEffect, useMemo, useState } from 'react'
import { Check, Compass, Globe2, Plus, Sparkles } from 'lucide-react'
import { create } from 'zustand'
import type {
  Storyboard,
  StoryboardKind,
  StoryboardPresentation,
  StoryboardStarterKind,
  TargetWorldMode
} from '@shared/game/storyboards'
import { cn } from '../../../lib/cn'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useLive } from '../../../lib/useLive'
import { toast } from '../../../store/toasts'
import { Button, Modal } from '../../ui'
import { VisualEntityPicker } from '../inspector/pickers'
import { BOARD_KIND_BY_ID, BOARD_KIND_LIST } from './boardKindMeta'

export interface OpenCreateStoryboardOpts {
  /** World where the board will be saved (`''` for standalone / global storyboards). */
  worldId: string
  /** Optional pre-highlighted board kind. */
  initialKind?: StoryboardKind
  /** Called immediately with the saved Storyboard so callers can switch right onto it. */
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
  { id: 'inline', label: 'Inline Card', hint: 'Compact interactive card right inside Chat' },
  { id: 'background', label: 'Silent Background', hint: 'Executes mutations & effects without opening UI' }
]

export function CreateStoryboardModalHost() {
  const request = useCreateStoryboardModal((s) => s.request)
  const close = useCreateStoryboardModal((s) => s.close)

  const worlds =
    useLive(() => (request ? engine('worlds.list').catch(() => []) : Promise.resolve([])), 'worlds.changed', [Boolean(request)]) ?? []

  const [kind, setKind] = useState<StoryboardKind>('story')
  const [starter, setStarter] = useState<StoryboardStarterKind>('prelude')
  const [presentation, setPresentation] = useState<StoryboardPresentation>('stage')
  const [targetWorldMode, setTargetWorldMode] = useState<TargetWorldMode>('running')
  const [targetWorldId, setTargetWorldId] = useState<string>('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (!request) return
    const k = request.initialKind ?? 'story'
    const meta = BOARD_KIND_BY_ID[k]
    setKind(k)
    setStarter(meta.defaultStarter)
    setPresentation(meta.defaultPresentation)
    setTargetWorldMode(request.worldId ? 'specific' : 'running')
    setTargetWorldId(request.worldId || '')
    setTitle('')
    setDescription('')
    setCreating(false)
  }, [request])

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

  const kindMeta = BOARD_KIND_BY_ID[kind]
  const showWorldTargeting = kind !== 'story' || !request.worldId

  const selectKind = (nextKind: StoryboardKind) => {
    const meta = BOARD_KIND_BY_ID[nextKind]
    setKind(nextKind)
    setStarter(meta.defaultStarter)
    setPresentation(meta.defaultPresentation)
  }

  const handleCreate = async () => {
    if (creating) return
    setCreating(true)
    try {
      const created = await engine('storyboards.createStarter', {
        world: request.worldId,
        title: title.trim() || undefined,
        starter,
        boardKind: kind,
        presentation,
        description: description.trim() || undefined,
        ...(showWorldTargeting
          ? {
              targetWorldMode,
              ...(targetWorldMode === 'specific' && targetWorldId ? { targetWorldId } : {})
            }
          : {})
      })
      const cb = request.onCreated
      close()
      cb?.(created)
      toast.success('Storyboard Created', `Switched to "${created.title}" (${kindMeta.shortLabel})`)
    } catch (err) {
      failed('Could not create storyboard')(err)
    } finally {
      setCreating(false)
    }
  }

  return (
    <Modal open={Boolean(request)} title="New Storyboard" onClose={close} wide>
      <div className="flex flex-col gap-4 font-ui">
        {/* STEP 1: CHOOSE BOARD KIND & WHAT IT IS TYPICALLY USED FOR */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[10px] font-bold caps-12 text-accent">
              1. What kind of board are you building?
            </span>
            <span className="text-[11px] text-dim">Unlocks the matching node categories &amp; defaults</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {BOARD_KIND_LIST.map((item) => {
              const active = kind === item.kind
              return (
                <button
                  key={item.kind}
                  type="button"
                  onClick={() => selectKind(item.kind)}
                  className={cn(
                    'flex flex-col gap-1.5 border p-3 text-left transition-colors cursor-pointer',
                    active
                      ? `${item.borderClass} ${item.bgClass}`
                      : 'border-line/50 tone-well-60 hover:border-line hover:tone-panel-80'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className={cn('flex h-7 w-7 items-center justify-center border border-line/40 tone-panel-90', item.toneClass)}>
                        {item.icon}
                      </span>
                      <span className="font-display text-[13px] font-bold text-ink">{item.label}</span>
                    </div>
                    {active && <Check className={cn('h-4 w-4 shrink-0', item.toneClass)} />}
                  </div>
                  <p className="text-[11.5px] leading-snug text-ink/90">{item.summary}</p>
                  <ul className="flex flex-col gap-0.5 pl-3.5 text-[10.5px] leading-snug text-dim list-disc">
                    {item.typicalUses.map((use) => (
                      <li key={use}>{use}</li>
                    ))}
                  </ul>
                </button>
              )
            })}
          </div>
        </div>

        {/* STEP 2: BLUEPRINT, NAME & TARGETING */}
        <div className="flex flex-col gap-3 border-t border-line/45 pt-3">
          <span className="font-label text-[10px] font-bold caps-12 text-accent">
            2. Starting Blueprint &amp; Details
          </span>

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
                placeholder={`e.g. ${kindMeta.starters[0]?.label ?? 'New Storyboard'}`}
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

          {/* Starter Blueprint Cards */}
          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Starter Layout</span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {kindMeta.starters.map((st) => {
                const active = starter === st.kind
                return (
                  <button
                    key={st.kind}
                    type="button"
                    onClick={() => {
                      setStarter(st.kind)
                      if (st.presentation) setPresentation(st.presentation)
                    }}
                    className={cn(
                      'flex flex-col gap-0.5 border p-2 text-left transition-colors cursor-pointer',
                      active
                        ? 'border-accent bg-accent/15 text-ink'
                        : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
                    )}
                  >
                    <span className="font-display text-[11.5px] font-bold text-ink">{st.label}</span>
                    <span className="line-clamp-2 text-[10px] leading-snug text-dim">{st.hint}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Presentation & Target World */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <span className="font-label text-[9.5px] font-bold caps-10 text-dim">Presentation</span>
              <div className="grid grid-cols-3 gap-1">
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

            {showWorldTargeting && (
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
                  <div className="pt-1">
                    <VisualEntityPicker
                      value={targetWorldId || null}
                      options={worldChoices}
                      placeholder="Pick target world…"
                      onChange={(id) => setTargetWorldId(id)}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* FOOTER ACTIONS */}
        <div className="flex items-center justify-between gap-2 border-t border-line/45 pt-3">
          <div className="flex items-center gap-1.5 text-[11px] text-dim">
            <Sparkles className={cn('h-3.5 w-3.5', kindMeta.toneClass)} />
            <span>
              Creates a <strong className="text-ink">{kindMeta.label}</strong> board and opens it immediately.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={creating}
              icon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => void handleCreate()}
            >
              {creating ? 'Creating…' : `Create ${kindMeta.shortLabel} Board`}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
