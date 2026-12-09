import { Check, Globe, Plus, Trash2 } from 'lucide-react'
import { resolveLegacyAudioPatch } from '@shared/audio'
import {
  handoffTarget,
  STORYBOARD_HANDOFF_TARGETS,
  STORYBOARD_SEND_MODES,
  type StoryNodeData,
  type StoryVarOp,
  type StoryVarOpKind
} from '@shared/game/storyboards'
import { resolveActiveEffects } from '@shared/visualEffects'
import { cn } from '../../../../lib/cn'
import { useAgents } from '../../../../store/agents'
import { isRunnable, sortModels, useModels } from '../../../../store/models'
import { VisualEffectsPicker } from '../../../backdrop/VisualEffectsPicker'
import { SheetSelect } from '../../../data/sheet/SheetSelect'
import { AudioCuePanel } from '../../../shell/AudioCuePanel'
import { CardSection } from '../../../cards/CardSection'
import { ChipInput, Segmented } from '../../../ui'
import { VarKeyPicker, VisualEntityPicker } from '../pickers'
import { registerNodeInspector } from '../registry'
import { Field, TXT } from '../shared'
import { StoryLinkInput, StoryMarkdownInput } from '../StoryLinkInput'

const VAR_OP_PILLS: readonly { value: StoryVarOpKind; label: string; tip: string }[] = [
  { value: 'set', label: '=', tip: 'Set value' },
  { value: 'add', label: '+', tip: 'Add number' },
  { value: 'sub', label: '−', tip: 'Subtract number' },
  { value: 'toggle', label: 'Toggle', tip: 'Toggle boolean' },
  { value: 'clear', label: 'Clear', tip: 'Delete variable' }
]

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
              <VarKeyPicker
                value={row.varName || null}
                options={opts.flags}
                placeholder="Variable / flag key…"
                onChange={(v) => updateOp(idx, { varName: v })}
              />
            </div>
            {ops.length > 1 && (
              <button type="button" onClick={() => setOps(ops.filter((_, oi) => oi !== idx))} className="text-dim hover:text-alert cursor-pointer">
                <Trash2 className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex border border-line/50 tone-well-60">
              {VAR_OP_PILLS.map((op) => (
                <button
                  key={op.value}
                  type="button"
                  title={op.tip}
                  onClick={() => updateOp(idx, { varOp: op.value })}
                  className={cn(
                    'h-6 px-1.5 font-data text-[10.5px] font-semibold cursor-pointer',
                    row.varOp === op.value
                      ? 'bg-accent text-on-accent'
                      : 'text-dim hover:tone-panel-80 hover:text-ink'
                  )}
                >
                  {op.label}
                </button>
              ))}
            </div>
            {row.varOp !== 'toggle' && row.varOp !== 'clear' && (
              <StoryLinkInput
                value={row.varValue}
                onValue={(next) => updateOp(idx, { varValue: next })}
                placeholder="Value, @link, or {{var}}"
              />
            )}
          </div>
        </div>
      ))}
    </div>
  )
})

registerNodeInspector('audio_cue', function AudioCueEditor({ node, onPatchData }) {
  const d = node.data
  const value = resolveLegacyAudioPatch(d.audio, d.ambientTrack, d.audioAction)
  return (
    <AudioCuePanel
      value={value}
      onChange={(audio) =>
        onPatchData({
          audio,
          ambientTrack: undefined,
          audioAction: undefined
        })
      }
    />
  )
})

registerNodeInspector('atmosphere', function AtmosphereEditor({ node, onPatchData }) {
  const d = node.data
  const activeEffects = resolveActiveEffects({
    weather: d.weather,
    moodPreset: d.moodPreset,
    moodStrength: d.moodStrength,
    effects: d.effects
  })
  const audioValue = resolveLegacyAudioPatch(d.audio, d.ambientTrack)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Visual Effects Stack</span>
        <VisualEffectsPicker
          effects={activeEffects}
          compact
          onChange={(effects) =>
            onPatchData({
              effects: effects.length ? effects : undefined,
              weather: undefined,
              moodPreset: undefined,
              moodStrength: undefined
            })
          }
        />
      </div>
      <div className="flex flex-col gap-1 border-t border-line/40 pt-2.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Soundscape &amp; Audio</span>
        <AudioCuePanel
          value={audioValue}
          onChange={(audio) =>
            onPatchData({
              audio,
              ambientTrack: undefined
            })
          }
        />
      </div>
    </div>
  )
})

registerNodeInspector('chronicle_note', function ChronicleNoteEditor({ node, onPatchData }) {
  return (
    <Field label="Chronicle Entry" hint="supports @links & {{var}}">
      <StoryMarkdownInput
        compact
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
  const activeAgent = d.agentId ?? ''
  return (
    <div className="flex flex-col gap-2">
      <Field label="Target Chat Agent">
        <div className="flex flex-wrap gap-1">
          {[{ id: '', name: 'Keep Active' }, ...agents].map((a) => (
            <button
              key={a.id || 'keep'}
              type="button"
              onClick={() => onPatchData({ agentId: a.id || undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                activeAgent === a.id
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Attach @Refs" hint="entity links auto-collected too">
        <ChipInput
          value={d.attachRefs ?? []}
          onChange={(attachRefs) => onPatchData({ attachRefs })}
          placeholder="@sheet:hero"
        />
      </Field>
      <Field label="Director Guidance">
        <StoryMarkdownInput
          compact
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
        <StoryLinkInput
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Summary note…"
        />
      </Field>
    </div>
  )
})

registerNodeInspector('chat_handoff', function ChatHandoffEditor({ node, opts, onPatchData }) {
  const agents = useAgents((s) => s.list)
  const d = node.data
  const target = handoffTarget(d.targetView)
  const activeAgent = d.agentId ?? ''
  const promptMode = d.promptMode ?? 'append'
  return (
    <div className="flex flex-col gap-2.5">
      <CardSection label="Destination" open>
      <div className="flex flex-col gap-2">
      <Field label="Send To" hint={target.description}>
        <div className="flex flex-wrap gap-1">
          {STORYBOARD_HANDOFF_TARGETS.map((t) => (
            <button
              key={t.value}
              type="button"
              title={t.description}
              onClick={() => onPatchData({ targetView: t.value })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                target.value === t.value
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Field>
      {target.needsWorld && (
        <>
          <Field label="Target World" hint="blank = current world">
            <VisualEntityPicker
              value={d.targetWorldId || null}
              options={opts.worlds}
              refPrefix="world"
              icon={<Globe className="h-3.5 w-3.5 text-accent" />}
              allowCustom
              placeholder="Running World"
              onChange={(v) => onPatchData({ targetWorldId: v || undefined })}
            />
          </Field>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Field label="Play Entry Mode">
              <Segmented
                value={d.playHandoffMode ?? 'enter_save'}
                options={[
                  { value: 'enter_save', label: 'Enter Save' },
                  { value: 'new_adventure', label: 'New Adventure Setup' }
                ]}
                onChange={(playHandoffMode) =>
                  onPatchData({ playHandoffMode: playHandoffMode as StoryNodeData['playHandoffMode'] })
                }
              />
            </Field>
            <Field label="Player Sheet" hint="optional {{var}} or sheet ID">
              <StoryLinkInput
                value={d.playerSheetRef ?? ''}
                onValue={(playerSheetRef) => onPatchData({ playerSheetRef: playerSheetRef.trim() || undefined })}
                placeholder="{{created_sheet}}"
              />
            </Field>
          </div>
        </>
      )}
      </div>
      </CardSection>
      {!target.needsWorld && (
        <CardSection label="Session" open>
          <Field label="Chat" hint={d.newSession !== false ? 'always opens a brand-new chat' : 'the chat this board ran in'}>
            <Segmented
              value={d.newSession !== false ? 'new' : 'continue'}
              options={[
                { value: 'new', label: 'New chat' },
                { value: 'continue', label: 'Continue current chat' }
              ]}
              onChange={(v) => onPatchData({ newSession: v === 'new' })}
            />
          </Field>
        </CardSection>
      )}
      <CardSection label="Agent & Prompt" open>
      <div className="flex flex-col gap-2">
      <Field label="Agent" hint="for new chats">
        <div className="flex flex-wrap gap-1">
          {[{ id: '', name: 'Active / Caller' }, ...agents].map((a) => (
            <button
              key={a.id || 'caller'}
              type="button"
              onClick={() => onPatchData({ agentId: a.id || undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                activeAgent === a.id
                  ? 'border-accent bg-accent/15 text-accent'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      </Field>
      {!target.needsWorld && (
        <>
          <Field label="Agent Prompt Override" hint="applied to the agent's system prompt">
            <Segmented
              value={promptMode}
              options={[
                { value: 'append', label: 'Append' },
                { value: 'prepend', label: 'Prepend' },
                { value: 'replace', label: 'Replace' }
              ]}
              onChange={(mode) => onPatchData({ promptMode: mode as StoryNodeData['promptMode'] })}
            />
          </Field>
          <Field label="Prompt Text" hint="supports @links & {{var}}">
            <StoryMarkdownInput
              compact
              value={d.agentPrompt ?? ''}
              onValue={(agentPrompt) => onPatchData({ agentPrompt: agentPrompt || undefined })}
              placeholder={
                promptMode === 'replace'
                  ? "Replaces the agent's whole system prompt for this chat…"
                  : `Text ${promptMode === 'prepend' ? 'placed before' : 'added after'} the agent's system prompt…`
              }
              className={TXT}
            />
          </Field>
        </>
      )}
      <Field label="Return Directive" hint={target.needsWorld ? 'sent into Play' : `goes into the agent prompt (${promptMode})`}>
        <StoryMarkdownInput
          compact
          value={d.openingPrompt ?? ''}
          onValue={(openingPrompt) => onPatchData({ openingPrompt })}
          placeholder="Outcome & instructions handed to the agent…"
          className={`${TXT} font-serif`}
        />
      </Field>
      </div>
      </CardSection>
      {!target.needsWorld && (
        <CardSection label="Characters" open={Boolean(d.agentCharacterMode || d.userCharacterMode || d.agentSheetRef || d.playerSheetRef)}>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Field label="Agent Character" hint="session persona override">
            <div className="flex flex-col gap-1.5">
              <Segmented
                value={d.agentCharacterMode ?? (d.agentSheetRef ? 'set' : 'default')}
                options={[
                  { value: 'default', label: 'Keep' },
                  { value: 'set', label: 'Set' },
                  { value: 'unset', label: 'Unset' }
                ]}
                onChange={(mode) =>
                  onPatchData({
                    agentCharacterMode: mode === 'default' ? undefined : (mode as 'set' | 'unset'),
                    ...(mode !== 'set' ? { agentSheetRef: undefined } : {})
                  })
                }
              />
              {(d.agentCharacterMode === 'set' || (!d.agentCharacterMode && Boolean(d.agentSheetRef))) && (
                <div className="flex flex-col gap-1">
                  <SheetSelect
                    value={d.agentSheetRef && !d.agentSheetRef.includes('{{') ? d.agentSheetRef : null}
                    noneLabel="Pick agent character…"
                    onChange={(id) =>
                      onPatchData({
                        agentCharacterMode: 'set',
                        agentSheetRef: id || undefined
                      })
                    }
                  />
                  <StoryLinkInput
                    value={d.agentSheetRef ?? ''}
                    onValue={(agentSheetRef) =>
                      onPatchData({
                        agentCharacterMode: 'set',
                        agentSheetRef: agentSheetRef.trim() || undefined
                      })
                    }
                    placeholder="Or {{var}} / sheet ID…"
                  />
                </div>
              )}
            </div>
          </Field>
          <Field label="User Character" hint="session player character">
            <div className="flex flex-col gap-1.5">
              <Segmented
                value={d.userCharacterMode ?? (d.playerSheetRef ? 'set' : 'default')}
                options={[
                  { value: 'default', label: 'Keep' },
                  { value: 'set', label: 'Set' },
                  { value: 'unset', label: 'Unset' }
                ]}
                onChange={(mode) =>
                  onPatchData({
                    userCharacterMode: mode === 'default' ? undefined : (mode as 'set' | 'unset'),
                    ...(mode !== 'set' ? { playerSheetRef: undefined } : {})
                  })
                }
              />
              {(d.userCharacterMode === 'set' || (!d.userCharacterMode && Boolean(d.playerSheetRef))) && (
                <div className="flex flex-col gap-1">
                  <SheetSelect
                    value={d.playerSheetRef && !d.playerSheetRef.includes('{{') ? d.playerSheetRef : null}
                    noneLabel="Pick user character…"
                    onChange={(id) =>
                      onPatchData({
                        userCharacterMode: 'set',
                        playerSheetRef: id || undefined
                      })
                    }
                  />
                  <StoryLinkInput
                    value={d.playerSheetRef ?? ''}
                    onValue={(playerSheetRef) =>
                      onPatchData({
                        userCharacterMode: 'set',
                        playerSheetRef: playerSheetRef.trim() || undefined
                      })
                    }
                    placeholder="Or {{var}} / sheet ID…"
                  />
                </div>
              )}
            </div>
          </Field>
        </div>
        </CardSection>
      )}
      <CardSection label="First Message" open>
        <div className="flex flex-col gap-2">
          <Field label="On Arrival">
            <Segmented
              value={d.handoffSendMode ?? 'send'}
              options={STORYBOARD_SEND_MODES.map((m) => ({ value: m.value, label: m.label }))}
              onChange={(handoffSendMode) =>
                onPatchData({ handoffSendMode: handoffSendMode as StoryNodeData['handoffSendMode'] })
              }
            />
          </Field>
          {!target.needsWorld && (d.handoffSendMode ?? 'send') !== 'open_only' && (
            <Field label="Message" hint="sent as you · supports {{var}}">
              <StoryLinkInput
                value={d.openingMessage ?? ''}
                onValue={(openingMessage) => onPatchData({ openingMessage: openingMessage || undefined })}
                placeholder="Empty = the chat opens and waits for you"
              />
            </Field>
          )}
        </div>
      </CardSection>
      <CardSection label="Context">
        <button
          type="button"
          onClick={() => onPatchData({ includeChronicle: d.includeChronicle === false })}
          className={cn(
            'inline-flex items-center gap-1.5 self-start border px-2.5 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.includeChronicle !== false
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.includeChronicle !== false && <Check className="h-3 w-3" />}
          Add Chronicle &amp; @entity links to the agent prompt
        </button>
      </CardSection>
    </div>
  )
})

registerNodeInspector('ensure_model', function EnsureModelEditor({ node, onPatchData }) {
  const agents = useAgents((s) => s.list)
  const models = useModels((s) => s.list)
  const loadedId = useModels((s) => s.host.modelId)
  const localModels = sortModels(models.filter((m) => !m.remote && isRunnable(m)), loadedId)
  const d = node.data
  const activeAgent = d.agentId ?? ''
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Target Agent" hint="uses agent's configured model">
        <div className="flex flex-wrap gap-1">
          {[{ id: '', name: 'Active / Default' }, ...agents].map((a) => (
            <button
              key={a.id || 'default'}
              type="button"
              onClick={() => onPatchData({ agentId: a.id || undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                activeAgent === a.id
                  ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      </Field>
      {localModels.length > 0 && (
        <Field label="Preferred Local Model" hint="optional">
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => onPatchData({ modelId: undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                !d.modelId ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              Auto / Loaded
            </button>
            {localModels.slice(0, 6).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onPatchData({ modelId: m.id })}
                className={cn(
                  'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                  d.modelId === m.id
                    ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                    : 'border-line/45 tone-well-60 text-dim hover:text-ink'
                )}
              >
                {m.name}
              </button>
            ))}
          </div>
        </Field>
      )}
      <Field label="Status Caption">
        <StoryLinkInput
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Preparing the AI model before continuing…"
        />
      </Field>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onPatchData({ autoLoadModel: d.autoLoadModel === false })}
          className={cn(
            'inline-flex items-center gap-1 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.autoLoadModel !== false
              ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.autoLoadModel !== false && <Check className="h-3 w-3" />}
          Auto-load model
        </button>
        <button
          type="button"
          onClick={() => onPatchData({ skipIfReady: d.skipIfReady === false })}
          className={cn(
            'inline-flex items-center gap-1 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.skipIfReady !== false
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.skipIfReady !== false && <Check className="h-3 w-3" />}
          Skip if already ready
        </button>
        <button
          type="button"
          onClick={() => onPatchData({ autoContinue: d.autoContinue === false })}
          className={cn(
            'inline-flex items-center gap-1 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.autoContinue !== false
              ? 'border-ok bg-ok/15 text-ok'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.autoContinue !== false && <Check className="h-3 w-3" />}
          Auto-continue on ready
        </button>
      </div>
    </div>
  )
})

registerNodeInspector('agent_turn', function AgentTurnEditor({ node, onPatchData }) {
  const agents = useAgents((s) => s.list)
  const d = node.data
  const activeAgent = d.agentId ?? ''
  return (
    <div className="flex flex-col gap-2.5">
      <Field label="Agent">
        <div className="flex flex-wrap gap-1">
          {[{ id: '', name: 'Active / Default' }, ...agents].map((a) => (
            <button
              key={a.id || 'default'}
              type="button"
              onClick={() => onPatchData({ agentId: a.id || undefined })}
              className={cn(
                'border px-2 py-0.5 font-ui text-[10.5px] font-semibold cursor-pointer',
                activeAgent === a.id
                  ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
                  : 'border-line/45 tone-well-60 text-dim hover:text-ink'
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Prompt Sent To Agent" hint="supports {{var}} & @links">
        <StoryMarkdownInput
          value={d.prompt ?? ''}
          onValue={(prompt) => onPatchData({ prompt })}
          placeholder="Tell the agent what to write or which tool (e.g. sheet_write) to run…"
          className={TXT}
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Reply Output Var" hint="stores prose">
          <StoryLinkInput
            value={d.outputVar ?? 'agent_reply'}
            onValue={(outputVar) => onPatchData({ outputVar: outputVar.trim() || 'agent_reply' })}
            placeholder="agent_reply"
          />
        </Field>
        <Field label="Sheet Output Var" hint="captures @sheet">
          <StoryLinkInput
            value={d.outputSheetVar ?? 'created_sheet'}
            onValue={(outputSheetVar) => onPatchData({ outputSheetVar: outputSheetVar.trim() || 'created_sheet' })}
            placeholder="created_sheet"
          />
        </Field>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => onPatchData({ autoLoadModel: d.autoLoadModel === false })}
          className={cn(
            'inline-flex items-center gap-1 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.autoLoadModel !== false
              ? 'border-tint-cyan bg-tint-cyan/15 text-tint-cyan'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.autoLoadModel !== false && <Check className="h-3 w-3" />}
          Auto-spool model
        </button>
        <button
          type="button"
          onClick={() => onPatchData({ allowFollowUp: d.allowFollowUp === false })}
          className={cn(
            'inline-flex items-center gap-1 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.allowFollowUp !== false
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.allowFollowUp !== false && <Check className="h-3 w-3" />}
          Allow follow-up reply
        </button>
        <button
          type="button"
          onClick={() => onPatchData({ autoContinue: !d.autoContinue })}
          className={cn(
            'inline-flex items-center gap-1 border px-2 py-1 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.autoContinue
              ? 'border-ok bg-ok/15 text-ok'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.autoContinue && <Check className="h-3 w-3" />}
          Auto-continue when done
        </button>
      </div>
    </div>
  )
})
