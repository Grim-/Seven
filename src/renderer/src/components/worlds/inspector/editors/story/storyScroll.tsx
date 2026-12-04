import { ImagePlus, Plus, Trash2 } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import type { StoryScrollChoice } from '@shared/game/storyboards'
import { BrowsePick, DraftInput } from '../../../../ui'
import { LinkInlineEdit } from '../../../../data/LinkInlineEdit'
import { MarkdownEditor } from '../../../../data/MarkdownEditor'
import { registerNodeInspector } from '../../registry'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { ArtField, Field, INP, MOOD_OPTIONS, TXT } from '../../shared'

registerNodeInspector('story_scroll', function StoryScrollEditor({ node, boardTitle, opts, onPatchData }) {
  const d = node.data
  const choices = d.choices ?? []
  const patchChoice = (idx: number, patch: Partial<StoryScrollChoice>) => {
    onPatchData({ choices: choices.map((c, ci) => (ci === idx ? { ...c, ...patch } : c)) })
  }

  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-[11px] text-dim cursor-pointer">
        <input
          type="checkbox"
          checked={d.allowDmImprov !== false}
          onChange={(e) => onPatchData({ allowDmImprov: e.target.checked })}
        />
        Let the player write their own option
      </label>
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
      <ArtField node={node} boardTitle={boardTitle} fieldKey="frameImage" label="Frame" onPatchData={onPatchData} />
      <Field label="Eyebrow">
        <LinkInlineEdit
          value={d.subtitle ?? ''}
          onSave={(subtitle) => onPatchData({ subtitle })}
          placeholder="Prologue / Scene header"
        />
      </Field>
      <Field label="Scene Prose" hint="supports {{var}}">
        <MarkdownEditor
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
                className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden border border-line/55 tone-panel-70 hover:border-accent cursor-pointer"
              >
                {ch.image ? (
                  <AssetMedia id={ch.image} className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-3 w-3 text-faint" />
                )}
              </button>
              <DraftInput
                value={ch.label}
                onValue={(next) => patchChoice(idx, { label: next })}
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
              <DraftInput
                value={ch.dc  ?? ''}
                onValue={(next) => {
                  const n = Number(next)
                  patchChoice(idx, { dc: Number.isFinite(n) && n > 0 ? n : undefined })
                }}
                type="number"
                min={1}
                max={40}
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
            <LinkInlineEdit
              value={ch.outcomeText ?? ''}
              onSave={(outcomeText) => patchChoice(idx, { outcomeText: outcomeText || undefined })}
              placeholder="Inline outcome text (if unwired)…"
            />
          </div>
        ))}
      </div>
    </div>
  )
})
