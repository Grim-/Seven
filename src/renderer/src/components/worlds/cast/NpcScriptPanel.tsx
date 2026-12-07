import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, GitBranch, Plus, ScrollText, Trash2 } from 'lucide-react'
import type { DialogueChoice, NpcQuestScript, NpcScriptBeat } from '@shared/game/dialogue'
import { hasStoryboardBinding, type StoryboardBinding } from '@shared/game/storyboards'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { useLive } from '../../../lib/useLive'
import { toast } from '../../../store/toasts'
import { cn } from '../../../lib/cn'
import { StoryboardBindingEditor } from '../StoryboardBindingEditor'

const EMPTY_SCRIPT: NpcQuestScript = {
  isQuestNpc: false,
  brief: '',
  beats: []
}

export function NpcScriptPanel({ worldId, npcId }: { worldId: string; npcId: string }) {
  const npc = useLive(
    () => engine('npcs.get', { id: npcId, world: worldId, layer: 'play' }),
    ['npcs.changed', 'saves.changed'],
    [worldId, npcId]
  )
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [optimisticBinding, setOptimisticBinding] = useState<{ npcId: string; at: number; binding: StoryboardBinding } | null>(null)

  useEffect(() => {
    setOptimisticBinding((prev) => {
      if (!prev || !npc || prev.npcId !== npc.id) return null
      if (npc.updatedAt >= prev.at) return null
      return prev
    })
  }, [npc?.id, npc?.updatedAt])

  if (!npc) return null

  const liveBinding: StoryboardBinding =
    optimisticBinding && optimisticBinding.npcId === npc.id
      ? optimisticBinding.binding
      : {
          storyboardId: npc.storyboardId,
          subInputs: npc.subInputs,
          graph: npc.graph
        }

  const script: NpcQuestScript = npc.script ?? EMPTY_SCRIPT
  const options: DialogueChoice[] = npc.dialogueOptions ?? []

  const persist = async (
    patch: {
      script?: NpcQuestScript | null
      dialogueOptions?: DialogueChoice[]
    } & Partial<StoryboardBinding>,
    quiet = false
  ) => {
    setSaving(true)
    try {
      await engine('npcs.save', {
        world: worldId,
        previousId: npc.id,
        npc: { ...npc, ...patch }
      })
      if (!quiet) toast.success('Saved', 'Updated NPC script & dialogue options.')
    } catch (err) {
      failed('Could not save NPC script')(err)
    } finally {
      setSaving(false)
    }
  }

  const updateScript = (next: NpcQuestScript) => {
    const empty = !next.isQuestNpc && !next.brief.trim() && next.beats.length === 0
    void persist({ script: empty ? null : next })
  }

  const updateBeat = (idx: number, patch: Partial<NpcScriptBeat>) => {
    const beats = script.beats.map((b, i) => (i === idx ? { ...b, ...patch } : b))
    updateScript({ ...script, beats })
  }

  const addBeat = () => {
    const next: NpcScriptBeat = {
      id: `beat_${Date.now().toString(36)}`,
      title: `Beat ${script.beats.length + 1}`,
      direction: ''
    }
    updateScript({ ...script, isQuestNpc: true, beats: [...script.beats, next] })
  }

  const removeBeat = (idx: number) => {
    updateScript({ ...script, beats: script.beats.filter((_, i) => i !== idx) })
  }

  const addQuickOption = () => {
    const next: DialogueChoice = {
      id: `opt_${Date.now().toString(36)}`,
      label: ''
    }
    void persist({ dialogueOptions: [...options, next] })
  }

  const updateQuickOption = (idx: number, patch: Partial<DialogueChoice>) => {
    void persist({
      dialogueOptions: options.map((o, i) => (i === idx ? { ...o, ...patch } : o))
    })
  }

  const removeQuickOption = (idx: number) => {
    void persist({ dialogueOptions: options.filter((_, i) => i !== idx) })
  }

  return (
    <div className="mb-3 border border-line/55 tone-panel-70 font-ui">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-ink/[0.03] cursor-pointer"
      >
        <div className="flex items-center gap-2">
          {open ? <ChevronDown className="h-3.5 w-3.5 text-dim" /> : <ChevronRight className="h-3.5 w-3.5 text-dim" />}
          <ScrollText className="h-3.5 w-3.5 text-accent" />
          <span className="font-label text-[10px] font-bold caps-8 text-accent">
            INTERACTION STORYBOARD, QUEST SCRIPT &amp; QUICK ACTIONS
          </span>
          {hasStoryboardBinding(npc) && (
            <span className="border border-tint-cyan/50 bg-tint-cyan/15 px-1.5 py-px font-label text-[8.5px] caps text-tint-cyan">
              Storyboard
            </span>
          )}
          {script.isQuestNpc && (
            <span className="border border-accent/50 bg-accent/15 px-1.5 py-px font-label text-[8.5px] caps text-accent">
              Quest NPC · {script.beats.length} beat{script.beats.length === 1 ? '' : 's'}
            </span>
          )}
          {options.length > 0 && (
            <span className="border border-line/50 tone-well-60 px-1.5 py-px font-data text-[9px] text-dim">
              {options.length} option{options.length === 1 ? '' : 's'}
            </span>
          )}
        </div>
        {saving && <span className="text-[10px] text-faint">Saving…</span>}
      </button>

      {open && (
        <div className="flex flex-col gap-3 border-t border-line/45 p-3 text-[11.5px]">
          {/* Interaction Storyboard Graph */}
          <div className="flex flex-col gap-1.5 border-b border-line/35 pb-3">
            <div className="flex items-center gap-1.5 font-label text-[9.5px] font-bold caps-8 text-tint-cyan">
              <GitBranch className="h-3 w-3" />
              <span>Interaction Storyboard (Runs When Talking To This NPC)</span>
            </div>
            <StoryboardBindingEditor
              worldId={worldId}
              title={npc.title}
              context="world"
              value={liveBinding}
              onChange={(binding) => {
                setOptimisticBinding({ npcId: npc.id, at: Date.now(), binding })
                void persist(
                  {
                    storyboardId: binding.storyboardId,
                    subInputs: binding.subInputs,
                    graph: binding.graph
                  },
                  true
                )
              }}
            />
          </div>

          {/* Quest NPC Script */}
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={script.isQuestNpc}
                onChange={(e) => updateScript({ ...script, isQuestNpc: e.target.checked })}
                className="accent-[var(--color-accent)]"
              />
              <span className="font-semibold text-ink">Mark as Quest NPC (inject plot script into DM prompts)</span>
            </label>

            <textarea
              rows={2}
              defaultValue={script.brief}
              onBlur={(e) => {
                if (e.target.value !== script.brief) updateScript({ ...script, brief: e.target.value })
              }}
              placeholder="Plot role, secrets, boundaries, and instructions the DM must follow when voicing this NPC…"
              className="w-full border border-line/50 tone-well-80 px-2.5 py-1.5 text-[11.5px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />

            <div className="flex items-center justify-between">
              <span className="font-label text-[9.5px] font-bold caps-8 text-dim">SCRIPT BEATS</span>
              <button
                type="button"
                onClick={addBeat}
                className="flex items-center gap-1 border border-accent/60 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold text-accent hover:bg-accent/20 cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add Beat</span>
              </button>
            </div>

            {script.beats.map((beat, i) => (
              <div key={beat.id} className="flex flex-col gap-1.5 border border-line/40 tone-well-50 p-2">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    defaultValue={beat.title}
                    onBlur={(e) => e.target.value !== beat.title && updateBeat(i, { title: e.target.value })}
                    placeholder="Beat title"
                    className="h-6 flex-1 border border-line/45 tone-panel-80 px-2 text-[11px] font-semibold text-ink focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    defaultValue={beat.needsFlag ?? ''}
                    onBlur={(e) => e.target.value !== (beat.needsFlag ?? '') && updateBeat(i, { needsFlag: e.target.value.trim() || undefined })}
                    placeholder="Requires flag…"
                    className="h-6 w-28 border border-line/45 tone-panel-80 px-2 text-[10.5px] text-dim focus:border-accent focus:outline-none"
                  />
                  <input
                    type="text"
                    defaultValue={beat.doneFlag ?? ''}
                    onBlur={(e) => e.target.value !== (beat.doneFlag ?? '') && updateBeat(i, { doneFlag: e.target.value.trim() || undefined })}
                    placeholder="Done flag…"
                    className="h-6 w-28 border border-line/45 tone-panel-80 px-2 text-[10.5px] text-dim focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removeBeat(i)}
                    title="Remove beat"
                    className="text-faint hover:text-alert cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  defaultValue={beat.direction}
                  onBlur={(e) => e.target.value !== beat.direction && updateBeat(i, { direction: e.target.value })}
                  placeholder="What the NPC must convey, ask for, or trigger on this beat…"
                  className="w-full border border-line/40 tone-panel-80 px-2 py-1 text-[11px] text-ink placeholder:text-faint focus:border-accent focus:outline-none"
                />
              </div>
            ))}
          </div>

          {/* Optional Custom Quick Actions (NONE by default) */}
          <div className="flex flex-col gap-1.5 border-t border-line/40 pt-2.5">
            <div className="flex items-center justify-between">
              <div className="flex flex-col">
                <span className="font-label text-[9.5px] font-bold caps-8 text-dim">OPTIONAL QUICK ACTIONS</span>
                <span className="text-[10px] text-faint">Empty by default — add only if this NPC needs fixed buttons.</span>
              </div>
              <button
                type="button"
                onClick={addQuickOption}
                className="flex items-center gap-1 border border-line/55 tone-well-70 px-2 py-0.5 text-[10px] font-semibold text-ink hover:border-accent hover:text-accent cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Add Option</span>
              </button>
            </div>

            {options.map((opt, idx) => (
              <div key={opt.id} className={cn('flex items-center gap-1.5 border border-line/35 tone-well-50 p-1.5')}>
                <input
                  type="text"
                  defaultValue={opt.label}
                  onBlur={(e) => e.target.value !== opt.label && updateQuickOption(idx, { label: e.target.value })}
                  placeholder="Button text (e.g. Rent a room (5 GP))"
                  className="h-6 flex-1 border border-line/45 tone-panel-80 px-2 text-[11px] text-ink focus:border-accent focus:outline-none"
                />
                <input
                  type="text"
                  defaultValue={opt.condition?.flagRequired ?? ''}
                  onBlur={(e) => {
                    const req = e.target.value.trim()
                    updateQuickOption(idx, {
                      condition: req ? { ...(opt.condition ?? {}), flagRequired: req } : undefined
                    })
                  }}
                  placeholder="Flag required…"
                  className="h-6 w-28 border border-line/45 tone-panel-80 px-2 text-[10.5px] text-dim focus:border-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => removeQuickOption(idx)}
                  title="Remove option"
                  className="text-faint hover:text-alert cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
