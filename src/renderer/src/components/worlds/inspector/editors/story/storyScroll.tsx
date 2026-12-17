import { useState } from 'react'
import { Check, ChevronDown, ChevronUp, Dices, Flag, ImagePlus, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import type { StoryScrollChoice } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { Segmented, SliderNumber } from '../../../../ui'
import { VarKeyPicker, VisualChipPicker } from '../../pickers'
import { registerNodeCard } from '../../cardRegistry'
import { registerNodeInspector } from '../../registry'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { Field, TXT } from '../../shared'
import { OutputSendRow, PickedVarField } from '../../OutputDataFields'
import { StoryLinkInput, StoryMarkdownInput } from '../../StoryLinkInput'

registerNodeCard('story_scroll', { bodyHeight: 112 })

registerNodeInspector('story_scroll', function StoryScrollEditor({ node, opts, onPatchData }) {
  const [openRulesById, setOpenRulesById] = useState<Record<string, boolean>>({})
  const d = node.data
  const choices = d.choices ?? []
  const patchChoice = (idx: number, patch: Partial<StoryScrollChoice>) => {
    onPatchData({ choices: choices.map((c, ci) => (ci === idx ? { ...c, ...patch } : c)) })
  }
  const toggleRules = (id: string) => setOpenRulesById((prev) => ({ ...prev, [id]: !prev[id] }))

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-[180px] flex-1">
          <Field label="Eyebrow">
            <StoryLinkInput
              value={d.subtitle ?? ''}
              onValue={(subtitle) => onPatchData({ subtitle })}
              placeholder="Prologue / Scene header"
            />
          </Field>
        </div>
        <button
          type="button"
          onClick={() => onPatchData({ allowDmImprov: d.allowDmImprov === false })}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 border px-2.5 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.allowDmImprov !== false
              ? 'border-accent bg-accent/15 text-accent'
              : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.allowDmImprov !== false && <Check className="h-3 w-3" />}
          Allow custom response
        </button>
      </div>

      <Field label="Scene Prose" hint="supports @links & {{var}}">
        <StoryMarkdownInput
          compact
          value={d.text ?? ''}
          onValue={(text) => onPatchData({ text })}
          placeholder="Describe the situation and stakes…"
          className={`${TXT} font-serif`}
        />
      </Field>

      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
        <div className="flex items-center justify-between">
          <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Choices ({choices.length})</span>
          <PickedVarField value={d.choiceVar} opts={opts} onChange={(choiceVar) => onPatchData({ choiceVar })} />
          <button
            type="button"
            onClick={() =>
              onPatchData({
                choices: [...choices, { id: `c_${Date.now().toString(36)}`, label: `Choice ${choices.length + 1}` }]
              })
            }
            className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Add Choice
          </button>
        </div>

        {choices.map((ch, idx) => {
          const rollMode: 'none' | 'check' | 'chance' =
            ch.checkId ? 'check' : (ch.chancePercent ?? 0) > 0 ? 'chance' : 'none'
          const hasRoll = rollMode !== 'none'
          const ruleCount =
            (hasRoll ? 1 : 0) +
            (ch.requireFlag ? 1 : 0) +
            (ch.outcomeText ? 1 : 0) +
            (ch.failOutcomeText ? 1 : 0)
          const rulesExpanded = Boolean(openRulesById[ch.id])

          return (
            <div key={ch.id} className="flex flex-col gap-1 border-l-2 border-l-accent/55 tone-well-50 p-1.5">
              {/* Primary Clean 1-Row Choice */}
              <div className="flex items-center gap-1.5">
                <div className="relative h-7 w-7 shrink-0 overflow-hidden border border-line/55 tone-panel-70">
                  <button
                    type="button"
                    title="Art for this option"
                    onClick={(e) =>
                      openArtMenu(e, {
                        title: `Option — ${ch.label}`,
                        prompt: ch.label || node.title,
                        currentImage: ch.image || null,
                        onPicked: (assetId) => patchChoice(idx, { image: assetId || undefined })
                      })
                    }
                    className="flex h-full w-full items-center justify-center hover:border-accent cursor-pointer"
                  >
                    {ch.image ? (
                      <AssetMedia id={ch.image} className="h-full w-full object-cover" />
                    ) : (
                      <ImagePlus className="h-3 w-3 text-faint" />
                    )}
                  </button>
                  {ch.image && (
                    <button
                      type="button"
                      title="Clear choice art"
                      onClick={() => patchChoice(idx, { image: undefined })}
                      className="absolute right-0 top-0 flex h-3.5 w-3.5 items-center justify-center bg-bg/90 text-dim hover:text-alert cursor-pointer"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>

                <StoryLinkInput
                  value={ch.label}
                  onValue={(next) => patchChoice(idx, { label: next })}
                  placeholder="Choice button text"
                  className="font-semibold"
                />

                <button
                  type="button"
                  onClick={() => toggleRules(ch.id)}
                  title="Expand or hide skill check, chance %, flag gate, and outcome text"
                  className={cn(
                    'inline-flex h-7 items-center gap-1 border px-2 font-ui text-[10.5px] font-semibold cursor-pointer',
                    rulesExpanded || ruleCount > 0
                      ? 'border-accent/60 bg-accent/15 text-accent'
                      : 'border-line/50 tone-panel-70 text-dim hover:border-accent hover:text-ink'
                  )}
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  <span>Rules{ruleCount > 0 ? ` (${ruleCount})` : ''}</span>
                  {rulesExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>

                <button
                  type="button"
                  onClick={() => onPatchData({ choices: choices.filter((_, ci) => ci !== idx) })}
                  className="text-dim hover:text-alert cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <OutputSendRow
                value={ch.outValue}
                outVar={ch.outVar}
                fallback={ch.label}
                opts={opts}
                onChange={(patch) => patchChoice(idx, patch)}
              />

              {/* Active Rule Chips — 1-click clear on every active condition */}
              {ruleCount > 0 && (
                <div className="flex flex-wrap items-center gap-1 pl-8">
                  {ch.checkId && (
                    <span className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-data text-[9.5px] text-accent">
                      <Dices className="h-2.5 w-2.5" />
                      {ch.checkId} DC {ch.dc ?? 12}
                      <button
                        type="button"
                        onClick={() => patchChoice(idx, { checkId: undefined, dc: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {(ch.chancePercent ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 border border-accent/45 tone-panel-80 px-1.5 py-0.5 font-data text-[9.5px] text-accent">
                      <Dices className="h-2.5 w-2.5" />
                      {ch.chancePercent}%
                      <button
                        type="button"
                        onClick={() => patchChoice(idx, { chancePercent: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {ch.requireFlag && (
                    <span className="inline-flex items-center gap-1 border border-tint-cyan/45 tone-panel-80 px-1.5 py-0.5 font-data text-[9.5px] text-tint-cyan">
                      <Flag className="h-2.5 w-2.5" />
                      {ch.requireFlag}
                      <button
                        type="button"
                        onClick={() => patchChoice(idx, { requireFlag: undefined })}
                        className="text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                  {ch.outcomeText && (
                    <span className="inline-flex max-w-[180px] items-center gap-1 border border-line/50 tone-panel-80 px-1.5 py-0.5 font-ui text-[9.5px] text-dim">
                      <span className="truncate">→ {ch.outcomeText}</span>
                      <button
                        type="button"
                        onClick={() => patchChoice(idx, { outcomeText: undefined })}
                        className="shrink-0 text-dim hover:text-alert cursor-pointer"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </span>
                  )}
                </div>
              )}

              {/* Inline Expandable Rules Drawer — spacious when open, zero clutter when hidden */}
              {rulesExpanded && (
                <div className="mt-1 flex flex-col gap-2 border-t border-line/40 tone-panel-70 p-2">
                  <div className="flex flex-wrap items-end gap-2">
                    <Field label="Roll / Check">
                      <Segmented
                        value={rollMode}
                        options={[
                          { value: 'none', label: 'None' },
                          { value: 'check', label: 'Skill Check' },
                          { value: 'chance', label: 'Chance %' }
                        ]}
                        onChange={(nextMode) => {
                          if (nextMode === 'none') {
                            patchChoice(idx, { checkId: undefined, dc: undefined, chancePercent: undefined })
                          } else if (nextMode === 'check') {
                            patchChoice(idx, {
                              checkId: ch.checkId || opts.checks[0]?.value || 'perception',
                              dc: ch.dc ?? 12,
                              chancePercent: undefined
                            })
                          } else {
                            patchChoice(idx, {
                              chancePercent: ch.chancePercent ?? 50,
                              checkId: undefined,
                              dc: undefined
                            })
                          }
                        }}
                      />
                    </Field>
                    <div className="min-w-[150px] flex-1">
                      <Field label="Require Flag">
                        <VarKeyPicker
                          value={ch.requireFlag || null}
                          options={opts.flags}
                          placeholder="None"
                          onChange={(v) => patchChoice(idx, { requireFlag: v || undefined })}
                        />
                      </Field>
                    </div>
                  </div>

                  {rollMode === 'check' && (
                    <div className="grid grid-cols-[1fr_84px] gap-2">
                      <Field label="Check">
                        <VisualChipPicker
                          value={ch.checkId || null}
                          options={opts.checks}
                          allowCustom
                          placeholder="perception"
                          onChange={(v) => patchChoice(idx, { checkId: v || undefined })}
                        />
                      </Field>
                      <Field label="DC">
                        <SliderNumber
                          value={ch.dc ?? 12}
                          min={1}
                          max={40}
                          onChange={(v) => patchChoice(idx, { dc: v })}
                          className="w-full"
                        />
                      </Field>
                    </div>
                  )}

                  {rollMode === 'chance' && (
                    <div className="w-40">
                      <Field label="Success Chance %">
                        <SliderNumber
                          value={ch.chancePercent ?? 50}
                          min={1}
                          max={99}
                          onChange={(v) => patchChoice(idx, { chancePercent: Math.max(1, Math.min(99, v)) })}
                          className="w-full"
                        />
                      </Field>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <Field label={hasRoll ? 'Pass Outcome Text' : 'Outcome Text'} hint="optional">
                      <StoryLinkInput
                        value={ch.outcomeText ?? ''}
                        onValue={(outcomeText) => patchChoice(idx, { outcomeText: outcomeText || undefined })}
                        placeholder="Shown & sent to agent…"
                      />
                    </Field>
                    {hasRoll && (
                      <Field label="Fail Outcome Text" hint="optional">
                        <StoryLinkInput
                          value={ch.failOutcomeText ?? ''}
                          onValue={(failOutcomeText) => patchChoice(idx, { failOutcomeText: failOutcomeText || undefined })}
                          placeholder="On fail…"
                        />
                      </Field>
                    )}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
})
