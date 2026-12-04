import { useMemo } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash2 } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import {
  resolveNarrationBeats,
  type StoryDialogueLine,
  type StoryNodeData,
  type StoryScrollChoice
} from '@shared/game/storyboards'
import { useData } from '../../../../store/data'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { openArtMenu } from '../../../play/stageVisuals'
import { BrowsePick, type BrowseOption } from '../../../ui'
import { registerNodeInspector } from '../registry'
import { ArtField, CURTAIN_OPTIONS, Field, INP, INPUT_MODE_OPTIONS, MOOD_OPTIONS, TXT } from '../shared'

registerNodeInspector('curtain', function CurtainEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Curtain Style">
        <BrowsePick
          value={d.curtainMode ?? 'fade_black'}
          options={CURTAIN_OPTIONS}
          placeholder="Style"
          clearable={false}
          onChange={(v) => v && onPatchData({ curtainMode: v as StoryNodeData['curtainMode'] })}
        />
      </Field>
      <Field label="Caption">
        <input value={d.caption ?? ''} onChange={(e) => onPatchData({ caption: e.target.value })} placeholder="Caption over curtain…" className={INP} />
      </Field>
    </div>
  )
})

registerNodeInspector('title_card', function TitleCardEditor({ node, boardTitle, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Backdrop" onPatchData={onPatchData} />
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Eyebrow / Act">
          <input value={d.subtitle ?? ''} onChange={(e) => onPatchData({ subtitle: e.target.value })} placeholder="ACT I" className={INP} />
        </Field>
        <Field label="Tagline">
          <input value={d.caption ?? ''} onChange={(e) => onPatchData({ caption: e.target.value })} placeholder="Subtitle…" className={INP} />
        </Field>
      </div>
    </div>
  )
})

registerNodeInspector('narration', function NarrationEditor({ node, boardTitle, onPatchData }) {
  const d = node.data
  const beats = resolveNarrationBeats(d)
  const setBeats = (next: string[]) => {
    const cleaned = next.length ? next : ['']
    onPatchData({ beats: cleaned, text: cleaned[0] ?? '' })
  }
  const moveBeat = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= beats.length) return
    const copy = [...beats]
    const [item] = copy.splice(idx, 1)
    copy.splice(target, 0, item)
    setBeats(copy)
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_112px] items-center gap-2">
        <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Backdrop" onPatchData={onPatchData} />
        <Field label="Mood">
          <BrowsePick
            value={d.moodPreset ?? 'none'}
            options={MOOD_OPTIONS}
            placeholder="Mood"
            clearable={false}
            onChange={(v) => v && onPatchData({ moodPreset: v as ZoneMoodPreset })}
          />
        </Field>
      </div>
      <div className="flex items-center justify-between pt-0.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Beats ({beats.length})</span>
        <button
          type="button"
          onClick={() => setBeats([...beats, ''])}
          className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
        >
          <Plus className="h-3 w-3" /> Beat
        </button>
      </div>
      {beats.map((beat, idx) => (
        <div key={idx} className="flex flex-col gap-1 border-l-2 border-l-accent/45 tone-well-50 p-1.5">
          <div className="flex items-center justify-between gap-1 text-[10px] text-dim">
            <span className="font-data font-bold text-accent-soft">Beat {idx + 1}</span>
            <div className="flex items-center gap-1">
              <button type="button" disabled={idx === 0} onClick={() => moveBeat(idx, -1)} className="text-dim hover:text-ink disabled:opacity-25 cursor-pointer">
                <ArrowUp className="h-3 w-3" />
              </button>
              <button type="button" disabled={idx === beats.length - 1} onClick={() => moveBeat(idx, 1)} className="text-dim hover:text-ink disabled:opacity-25 cursor-pointer">
                <ArrowDown className="h-3 w-3" />
              </button>
              {beats.length > 1 && (
                <button type="button" onClick={() => setBeats(beats.filter((_, bi) => bi !== idx))} className="text-dim hover:text-alert cursor-pointer">
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>
          <textarea
            rows={2}
            value={beat}
            onChange={(e) => setBeats(beats.map((b, bi) => (bi === idx ? e.target.value : b)))}
            placeholder="Narration prose… (supports {{var}})"
            className={`${TXT} font-serif`}
          />
        </div>
      ))}
    </div>
  )
})

registerNodeInspector('story_scroll', function StoryScrollEditor({ node, boardTitle, opts, onPatchData }) {
  const d = node.data
  const choices = d.choices ?? []
  const patchChoice = (idx: number, patch: Partial<StoryScrollChoice>) => {
    onPatchData({ choices: choices.map((c, ci) => (ci === idx ? { ...c, ...patch } : c)) })
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_112px] items-center gap-2">
        <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Illustration" onPatchData={onPatchData} />
        <Field label="Mood">
          <BrowsePick
            value={d.moodPreset ?? 'none'}
            options={MOOD_OPTIONS}
            placeholder="Mood"
            clearable={false}
            onChange={(v) => v && onPatchData({ moodPreset: v as ZoneMoodPreset })}
          />
        </Field>
      </div>
      <Field label="Eyebrow">
        <input value={d.subtitle ?? ''} onChange={(e) => onPatchData({ subtitle: e.target.value })} placeholder="Prologue / Scene header" className={INP} />
      </Field>
      <Field label="Scene Prose" hint="supports {{var}}">
        <textarea
          rows={3}
          value={d.text ?? ''}
          onChange={(e) => onPatchData({ text: e.target.value })}
          placeholder="Describe the situation and stakes…"
          className={`${TXT} font-serif`}
        />
      </Field>

      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
        <div className="flex items-center justify-between">
          <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Choices ({choices.length})</span>
          <button
            type="button"
            onClick={() =>
              onPatchData({
                choices: [...choices, { id: `c_${Date.now().toString(36)}`, label: `Choice ${choices.length + 1}` }]
              })
            }
            className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Choice
          </button>
        </div>
        {choices.map((ch, idx) => (
          <div key={ch.id} className="flex flex-col gap-1.5 border-l-2 border-l-accent/50 tone-well-50 p-1.5">
            <div className="flex items-center gap-1">
              <input
                value={ch.label}
                onChange={(e) => patchChoice(idx, { label: e.target.value })}
                placeholder="Choice button text"
                className={`${INP} flex-1 font-semibold`}
              />
              <button
                type="button"
                onClick={() => onPatchData({ choices: choices.filter((_, ci) => ci !== idx) })}
                className="text-dim hover:text-alert cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
            <div className="grid grid-cols-[1fr_58px] gap-1">
              <BrowsePick
                value={ch.checkId || null}
                options={opts.checks}
                allowCustom
                placeholder="Optional skill check…"
                onChange={(v) => patchChoice(idx, { checkId: v || undefined })}
              />
              <input
                type="number"
                min={1}
                max={40}
                value={ch.dc ?? ''}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  patchChoice(idx, { dc: Number.isFinite(n) && n > 0 ? n : undefined })
                }}
                placeholder="DC"
                className={`${INP} text-right font-data`}
              />
            </div>
            <div className="grid grid-cols-2 gap-1">
              <BrowsePick
                value={ch.requireFlag || null}
                options={opts.flags}
                allowCustom
                placeholder="Require flag…"
                onChange={(v) => patchChoice(idx, { requireFlag: v || undefined })}
              />
              <BrowsePick
                value={ch.requireComponent || null}
                options={opts.components}
                allowCustom
                placeholder="Require ECS…"
                onChange={(v) => patchChoice(idx, { requireComponent: v || undefined })}
              />
            </div>
            <input
              value={ch.outcomeText ?? ''}
              onChange={(e) => patchChoice(idx, { outcomeText: e.target.value || undefined })}
              placeholder="Inline outcome text (if unwired)…"
              className={`${INP} text-dim`}
            />
          </div>
        ))}
      </div>
    </div>
  )
})

registerNodeInspector('scene_line', function SceneLineEditor({ node, boardTitle, opts, onPatchData }) {
  const d = node.data
  const pages = useData((s) => s.pages)

  const sheetOptions = useMemo<BrowseOption[]>(() => {
    const seen = new Set<string>()
    const out: BrowseOption[] = []
    for (const o of opts.npcs) {
      if (seen.has(o.value)) continue
      seen.add(o.value)
      out.push(o)
    }
    for (const p of pages) {
      if (p.type !== 'sheet' || seen.has(p.id)) continue
      seen.add(p.id)
      out.push({ value: p.id, label: p.title, group: 'Character Sheets' })
    }
    return out
  }, [opts.npcs, pages])

  const rawLines: StoryDialogueLine[] =
    d.lines && d.lines.length > 0
      ? d.lines
      : [
          {
            id: 'line_1',
            speakerSheet: d.speakerSheet,
            speakerName: d.speakerName ?? '',
            speakerImage: d.speakerImage,
            standeeSide: d.standeeSide ?? 'left',
            text: d.text ?? ''
          }
        ]

  const setLines = (next: StoryDialogueLine[]) => {
    const safe = next.length ? next : [{ id: `l_${Date.now().toString(36)}`, text: '' }]
    const first = safe[0]
    onPatchData({
      lines: safe,
      speakerSheet: first.speakerSheet,
      speakerName: first.speakerName,
      speakerImage: first.speakerImage,
      standeeSide: first.standeeSide,
      text: first.text
    })
  }

  const updateLine = (idx: number, patch: Partial<StoryDialogueLine>) => {
    setLines(rawLines.map((l, li) => (li === idx ? { ...l, ...patch } : l)))
  }

  const moveLine = (idx: number, dir: -1 | 1) => {
    const target = idx + dir
    if (target < 0 || target >= rawLines.length) return
    const copy = [...rawLines]
    const [item] = copy.splice(idx, 1)
    copy.splice(target, 0, item)
    setLines(copy)
  }

  const addLine = (flipSpeaker: boolean) => {
    const last = rawLines[rawLines.length - 1]
    const lastSide = last?.standeeSide ?? 'left'
    const nextSide: 'left' | 'center' | 'right' = flipSpeaker ? (lastSide === 'right' ? 'left' : 'right') : lastSide
    const prevOpposite = flipSpeaker ? [...rawLines].reverse().find((l) => (l.standeeSide ?? 'left') === nextSide) : last
    setLines([
      ...rawLines,
      {
        id: `l_${Date.now().toString(36)}`,
        speakerSheet: flipSpeaker ? prevOpposite?.speakerSheet : last?.speakerSheet,
        speakerName: flipSpeaker ? (prevOpposite?.speakerName ?? '') : (last?.speakerName ?? ''),
        speakerImage: flipSpeaker ? prevOpposite?.speakerImage : last?.speakerImage,
        standeeSide: nextSide,
        text: ''
      }
    ])
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_112px] items-center gap-2">
        <ArtField node={node} boardTitle={boardTitle} fieldKey="image" label="Backdrop" onPatchData={onPatchData} />
        <Field label="Mood">
          <BrowsePick
            value={d.moodPreset ?? 'none'}
            options={MOOD_OPTIONS}
            placeholder="Mood"
            clearable={false}
            onChange={(v) => v && onPatchData({ moodPreset: v as ZoneMoodPreset })}
          />
        </Field>
      </div>

      <div className="flex items-center justify-between pt-0.5">
        <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Script ({rawLines.length})</span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => addLine(false)} className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer">
            <Plus className="h-3 w-3" /> Line
          </button>
          <button type="button" title="Add reply on opposite side" onClick={() => addLine(true)} className="flex items-center gap-0.5 text-[10.5px] font-semibold text-tint-cyan hover:underline cursor-pointer">
            <Plus className="h-3 w-3" /> Reply
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        {rawLines.map((line, idx) => (
          <div key={line.id} className="flex flex-col gap-1 border-l-2 border-l-accent/45 tone-well-50 p-1.5">
            <BrowsePick
              value={line.speakerSheet || null}
              options={sheetOptions}
              allowCustom
              placeholder={idx > 0 ? 'Same character sheet (or pick)…' : 'Character sheet (auto portrait & name)…'}
              onChange={(v) => updateLine(idx, { speakerSheet: v || undefined })}
            />
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Override standee portrait"
                onClick={(e) =>
                  openArtMenu(e, {
                    title: `Portrait — ${line.speakerName || `Line ${idx + 1}`}`,
                    prompt: line.speakerName || line.text || node.title,
                    currentImage: line.speakerImage || null,
                    onPicked: (assetId) => updateLine(idx, { speakerImage: assetId || undefined })
                  })
                }
                className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden border border-line/55 tone-panel-70 hover:border-accent cursor-pointer"
              >
                {line.speakerImage ? (
                  <AssetMedia id={line.speakerImage} className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-3 w-3 text-faint" />
                )}
              </button>
              <input
                value={line.speakerName ?? ''}
                onChange={(e) => updateLine(idx, { speakerName: e.target.value })}
                placeholder={line.speakerSheet ? 'Name override (optional)' : idx > 0 ? 'Same speaker' : 'Speaker'}
                className={`${INP} min-w-0 flex-1`}
              />
              <div className="flex shrink-0 items-center border border-line/45">
                {(['left', 'center', 'right'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => updateLine(idx, { standeeSide: side })}
                    className={`h-6 w-5 font-label text-[9px] font-bold uppercase cursor-pointer ${
                      (line.standeeSide ?? 'left') === side ? 'bg-accent/20 text-accent' : 'text-dim hover:text-ink'
                    }`}
                  >
                    {side[0]}
                  </button>
                ))}
              </div>
              <button type="button" disabled={idx === 0} onClick={() => moveLine(idx, -1)} className="text-dim hover:text-ink disabled:opacity-25 cursor-pointer">
                <ArrowUp className="h-3 w-3" />
              </button>
              <button type="button" disabled={idx === rawLines.length - 1} onClick={() => moveLine(idx, 1)} className="text-dim hover:text-ink disabled:opacity-25 cursor-pointer">
                <ArrowDown className="h-3 w-3" />
              </button>
              {rawLines.length > 1 && (
                <button type="button" onClick={() => setLines(rawLines.filter((_, li) => li !== idx))} className="text-dim hover:text-alert cursor-pointer">
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
            <textarea
              rows={2}
              value={line.text}
              onChange={(e) => updateLine(idx, { text: e.target.value })}
              placeholder="Spoken line… (supports {{var}})"
              className={`${TXT} font-serif`}
            />
          </div>
        ))}
      </div>
    </div>
  )
})

registerNodeInspector('player_input', function PlayerInputEditor({ node, onPatchData }) {
  const d = node.data
  const mode = d.inputMode ?? 'choices'
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Save to Variable">
          <input value={d.varName ?? 'answer'} onChange={(e) => onPatchData({ varName: e.target.value })} placeholder="answer" className={`${INP} font-data`} />
        </Field>
        <Field label="Input Mode">
          <BrowsePick
            value={mode}
            options={INPUT_MODE_OPTIONS}
            placeholder="Mode"
            clearable={false}
            onChange={(v) => v && onPatchData({ inputMode: v as StoryNodeData['inputMode'] })}
          />
        </Field>
      </div>
      <Field label="Prompt">
        <textarea rows={2} value={d.text ?? ''} onChange={(e) => onPatchData({ text: e.target.value })} placeholder="Question shown to the player…" className={TXT} />
      </Field>
      {mode === 'choices' && (
        <Field label="Choices" hint="1 per line">
          <textarea
            rows={3}
            value={(d.choiceOptions ?? []).join('\n')}
            onChange={(e) =>
              onPatchData({
                choiceOptions: e.target.value
                  .split('\n')
                  .map((l) => l.trim())
                  .filter(Boolean)
              })
            }
            placeholder="Option A&#10;Option B"
            className={TXT}
          />
        </Field>
      )}
      {mode === 'slider' && (
        <div className="grid grid-cols-2 gap-1.5">
          <Field label="Min">
            <input type="number" value={d.min ?? 1} onChange={(e) => onPatchData({ min: Number(e.target.value) || 0 })} className={`${INP} text-right font-data`} />
          </Field>
          <Field label="Max">
            <input type="number" value={d.max ?? 10} onChange={(e) => onPatchData({ max: Number(e.target.value) || 10 })} className={`${INP} text-right font-data`} />
          </Field>
        </div>
      )}
    </div>
  )
})

registerNodeInspector('character_setup', function CharacterSetupEditor({ node, onPatchData }) {
  const d = node.data
  return (
    <div className="flex flex-col gap-2">
      <Field label="Prompt Placeholder">
        <input value={d.promptPlaceholder ?? ''} onChange={(e) => onPatchData({ promptPlaceholder: e.target.value })} placeholder="Name or concept…" className={INP} />
      </Field>
      <label className="flex items-center gap-2 text-[11px] text-dim cursor-pointer">
        <input type="checkbox" checked={d.allowPresets !== false} onChange={(e) => onPatchData({ allowPresets: e.target.checked })} />
        Allow picking an existing Character Sheet
      </label>
    </div>
  )
})

registerNodeInspector('card_draw', function CardDrawEditor({ node, opts, onPatchData }) {
  const d = node.data
  const isRepo = (d.deckKind ?? 'repo') === 'repo'
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-[1fr_62px] gap-1.5">
        <Field label="Source Kind">
          <BrowsePick
            value={d.deckKind ?? 'repo'}
            options={[
              { value: 'repo', label: 'Seven Repo', group: 'Source' },
              { value: 'deck', label: 'Card Deck', group: 'Source' }
            ]}
            placeholder="Source"
            clearable={false}
            onChange={(v) => v && onPatchData({ deckKind: v as 'repo' | 'deck' })}
          />
        </Field>
        <Field label="Qty">
          <input
            type="number"
            min={1}
            max={5}
            value={d.drawCount ?? 1}
            onChange={(e) => onPatchData({ drawCount: Math.max(1, Math.min(5, Number(e.target.value) || 1)) })}
            className={`${INP} text-right font-data`}
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <Field label={isRepo ? 'Repo' : 'Deck ID'}>
          <BrowsePick
            value={d.sourceId || null}
            options={isRepo ? opts.repos : []}
            allowCustom
            placeholder="Pick or type…"
            onChange={(v) => onPatchData({ sourceId: v ?? '' })}
          />
        </Field>
        <Field label="Save to {{var}}">
          <input value={d.varName ?? 'drawn_card'} onChange={(e) => onPatchData({ varName: e.target.value })} className={`${INP} font-data`} />
        </Field>
      </div>
      <Field label="Caption" hint="optional">
        <input value={d.caption ?? ''} onChange={(e) => onPatchData({ caption: e.target.value })} placeholder="Card reveal caption…" className={INP} />
      </Field>
    </div>
  )
})