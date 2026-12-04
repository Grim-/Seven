import { useMemo } from 'react'
import { ArrowDown, ArrowUp, ImagePlus, Images, Plus, Trash2 } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import type { StoryDialogueLine } from '@shared/game/storyboards'
import { useData } from '../../../../../store/data'
import { CharacterAvatar } from '../../../../chat/CharacterAvatar'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { BrowsePick, DraftInput, type BrowseOption } from '../../../../ui'
import { MarkdownEditor } from '../../../../data/MarkdownEditor'
import { registerNodeInspector } from '../../registry'
import { ArtField, Field, INP, MOOD_OPTIONS, TXT } from '../../shared'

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
      out.push({
        value: p.id,
        label: p.title,
        group: 'Character Sheets',
        leading: <CharacterAvatar sheetId={p.id} size={18} />
      })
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
              <button
                type="button"
                title="Beat backdrop"
                onClick={(e) =>
                  openArtMenu(e, {
                    title: `Beat backdrop — ${line.speakerName || `Line ${idx + 1}`}`,
                    prompt: line.text || node.title,
                    currentImage: line.image || null,
                    onPicked: (assetId) => updateLine(idx, { image: assetId || undefined })
                  })
                }
                className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden border border-line/55 tone-panel-70 hover:border-accent cursor-pointer"
              >
                {line.image ? (
                  <AssetMedia id={line.image} className="h-full w-full object-cover" />
                ) : (
                  <Images className="h-3 w-3 text-faint" />
                )}
              </button>
              <DraftInput
                value={line.speakerName ?? ''}
                onValue={(next) => updateLine(idx, { speakerName: next })}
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
            <MarkdownEditor
              compact
              value={line.text}
              onValue={(text) => updateLine(idx, { text })}
              placeholder="Spoken line… (supports {{var}})"
              className={`${TXT} font-serif`}
            />
          </div>
        ))}
      </div>
    </div>
  )
})
