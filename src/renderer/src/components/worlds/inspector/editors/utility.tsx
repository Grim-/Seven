import { Plus, Trash2 } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import type { StoryVarOp, StoryVarOpKind } from '@shared/game/storyboards'
import { useAgents } from '../../../../store/agents'
import { BrowsePick, ChipInput } from '../../../ui'
import { LinkTextarea } from '../../../data/LinkTextarea'
import { registerNodeInspector } from '../registry'
import { Field, INP, MOOD_OPTIONS, TXT, VAR_OP_OPTIONS, WEATHER_OPTIONS } from '../shared'

registerNodeInspector('set_var', function SetVarEditor({ node, opts, onPatchData }) {
  const d = node.data
  const ops: StoryVarOp[] =
    d.varOps && d.varOps.length > 0
      ? d.varOps
      : [{ varName: d.varName ?? '', varOp: d.varOp ?? 'set', varValue: d.varValue ?? '' }]

  const setOps = (next: StoryVarOp[]) => {
    const safe = next.length ? next : [{ varName: '', varOp: 'set' as StoryVarOpKind, varValue: '' }]
    onPatchData({
      varOps: safe,
      varName: safe[0].varName,
      varOp: safe[0].varOp,
      varValue: safe[0].varValue
    })
  }
  const updateOp = (idx: number, patch: Partial<StoryVarOp>) => {
    setOps(ops.map((o, oi) => (oi === idx ? { ...o, ...patch } : o)))
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Assignments ({ops.length})</span>
        <button
          type="button"
          onClick={() => setOps([...ops, { varName: '', varOp: 'set', varValue: '' }])}
          className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
        >
          <Plus className="h-3 w-3" /> Variable
        </button>
      </div>
      {ops.map((row, idx) => (
        <div key={idx} className="flex flex-col gap-1 border-l-2 border-l-ok/50 tone-well-50 p-1.5">
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <BrowsePick
                value={row.varName || null}
                options={opts.flags}
                allowCustom
                placeholder="Variable / flag key…"
                onChange={(v) => updateOp(idx, { varName: v ?? '' })}
              />
            </div>
            {ops.length > 1 && (
              <button type="button" onClick={() => setOps(ops.filter((_, oi) => oi !== idx))} className="text-dim hover:text-alert cursor-pointer">
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1">
            <BrowsePick
              value={row.varOp}
              options={VAR_OP_OPTIONS}
              placeholder="Op"
              clearable={false}
              onChange={(v) => v && updateOp(idx, { varOp: v as StoryVarOpKind })}
            />
            {row.varOp !== 'toggle' && row.varOp !== 'clear' ? (
              <input
                value={row.varValue}
                onChange={(e) => updateOp(idx, { varValue: e.target.value })}
                placeholder="Value / delta"
                className={INP}
              />
            ) : (
              <span className="flex items-center px-1.5 text-[10px] italic text-faint">no value</span>
            )}
          </div>
        </div>
      ))}
    </div>
  )
})

registerNodeInspector('audio_cue', function AudioCueEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="grid grid-cols-[120px_1fr] gap-1.5">
      <Field label="Action">
        <BrowsePick
          value={d.audioAction ?? 'play'}
          options={[
            { value: 'play', label: 'Play Track', group: 'Audio' },
            { value: 'stop', label: 'Stop / Silence', group: 'Audio' }
          ]}
          placeholder="Action"
          clearable={false}
          onChange={(v) => v && onPatchData({ audioAction: v as 'play' | 'stop' })}
        />
      </Field>
      {(d.audioAction ?? 'play') === 'play' && (
        <Field label="Audio Asset">
          <BrowsePick
            value={d.ambientTrack || null}
            options={opts.audio}
            allowCustom
            placeholder="Pick audio…"
            onChange={(v) => onPatchData({ ambientTrack: v ?? '' })}
          />
        </Field>
      )}
    </div>
  )
})

registerNodeInspector('atmosphere', function AtmosphereEditor({ node, opts, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Weather">
          <BrowsePick value={d.weather ?? 'clear'} options={WEATHER_OPTIONS} placeholder="Weather" clearable={false} onChange={(v) => v && onPatchData({ weather: v })} />
        </Field>
        <Field label="Mood Light">
          <BrowsePick value={d.moodPreset ?? 'none'} options={MOOD_OPTIONS} placeholder="Mood" clearable={false} onChange={(v) => v && onPatchData({ moodPreset: v as ZoneMoodPreset })} />
        </Field>
      </div>
      <Field label="Ambient Track" hint="optional">
        <BrowsePick
          value={d.ambientTrack || null}
          options={opts.audio}
          allowCustom
          placeholder="Keep current track"
          onChange={(v) => onPatchData({ ambientTrack: v ?? '' })}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('chronicle_note', function ChronicleNoteEditor({ node, onPatchData }) {
  return (
    <Field label="Chronicle Entry" hint="supports {{var}}">
      <LinkTextarea
        rows={3}
        value={node.data.text ?? ''}
        onValue={(text) => onPatchData({ text })}
        placeholder="Silent log line appended to Chronicle…"
        className={`${TXT} font-serif`}
      />
    </Field>
  )
})

registerNodeInspector('chat_context', function ChatContextEditor({ node, onPatchData }) {
  const agents = useAgents((s) => s.list)
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Target Chat Agent">
        <BrowsePick
          value={d.agentId ?? ''}
          options={[{ value: '', label: 'Keep Active Agent', group: 'Agents' }, ...agents.map((a) => ({ value: a.id, label: a.name, group: 'Agents' }))]}
          placeholder="Agent"
          clearable={false}
          onChange={(v) => onPatchData({ agentId: v || undefined })}
        />
      </Field>
      <Field label="Attach @Refs" hint="comma-separated">
        <ChipInput
          value={d.attachRefs ?? []}
          onChange={(attachRefs) => onPatchData({ attachRefs })}
          placeholder="@sheet:hero"
        />
      </Field>
      <Field label="Director Guidance">
        <LinkTextarea
          rows={2}
          value={d.directorNote ?? ''}
          onValue={(directorNote) => onPatchData({ directorNote })}
          placeholder="Tone / scene guidance for agent…"
          className={TXT}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('card_swap', function CardSwapEditor({ node, onPatchData }) {
  const d = node.data
  const give = d.cardSwap?.give ?? []
  const take = d.cardSwap?.take ?? []
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Give Cards">
          <ChipInput
            value={give}
            onChange={(next) => onPatchData({ cardSwap: { give: next, take } })}
            placeholder="Potion"
          />
        </Field>
        <Field label="Take Cards">
          <ChipInput
            value={take}
            onChange={(next) => onPatchData({ cardSwap: { give, take: next } })}
            placeholder="Torch"
          />
        </Field>
      </div>
      <Field label="Chronicle Note" hint="optional">
        <LinkTextarea
          rows={1}
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Summary note…"
          className={INP}
        />
      </Field>
    </div>
  )
})

registerNodeInspector('chat_handoff', function ChatHandoffEditor({ node, onPatchData }) {
  const agents = useAgents((s) => s.list)
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Agent Hint" hint="for new chats">
        <BrowsePick
          value={d.agentId ?? ''}
          options={[{ value: '', label: 'Active / Caller Agent', group: 'Agents' }, ...agents.map((a) => ({ value: a.id, label: a.name, group: 'Agents' }))]}
          placeholder="Agent"
          clearable={false}
          onChange={(v) => onPatchData({ agentId: v || undefined })}
        />
      </Field>
      <Field label="Return Directive" hint="supports {{var}}">
        <LinkTextarea
          rows={3}
          value={d.openingPrompt ?? ''}
          onValue={(openingPrompt) => onPatchData({ openingPrompt })}
          placeholder="Outcome & instructions handed back to the caller…"
          className={`${TXT} font-serif`}
        />
      </Field>
      <label className="flex items-center gap-2 text-[11px] text-dim cursor-pointer">
        <input type="checkbox" checked={d.includeChronicle !== false} onChange={(e) => onPatchData({ includeChronicle: e.target.checked })} />
        Include choices, lines &amp; rolls as Chronicle
      </label>
    </div>
  )
})