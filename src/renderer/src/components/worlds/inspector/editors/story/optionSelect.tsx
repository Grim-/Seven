import { Check, ImagePlus, Plus, Trash2, X } from 'lucide-react'
import type { StorySelectOption } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { PickedVarField } from '../../OutputDataFields'
import { registerNodeCard, type NodeCardBodyProps } from '../../cardRegistry'
import { registerNodeInspector } from '../../registry'
import { Field } from '../../shared'
import { StoryLinkInput } from '../../StoryLinkInput'
import { PickKindSource } from './PickKindSource'

function OptionSelectCardBody({ node: { data: d } }: NodeCardBodyProps) {
  const opts = d.selectOptions ?? []
  return (
    <div className="flex flex-col gap-0.5 text-[10.5px] leading-snug">
      <span className="font-semibold text-accent">
        {opts.length} option{opts.length === 1 ? '' : 's'}
        {d.pickKind && ` + every ${d.pickKind}${d.pickTags?.length ? ` #${d.pickTags.join(' #')}` : ''}`}
      </span>
      {d.choiceVar && <span className="font-data text-dim">→ {`{{${d.choiceVar}}}`}</span>}
    </div>
  )
}

registerNodeCard('option_select', { Body: OptionSelectCardBody })

registerNodeInspector('option_select', function OptionSelectEditor({ node, opts, onPatchData }) {
  const d = node.data
  const options = d.selectOptions ?? []
  const patchOption = (idx: number, patch: Partial<StorySelectOption>) =>
    onPatchData({ selectOptions: options.map((o, oi) => (oi === idx ? { ...o, ...patch } : o)) })

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[180px] flex-1">
          <Field label="Heading">
            <StoryLinkInput
              value={d.pickerHeading ?? ''}
              onValue={(pickerHeading) => onPatchData({ pickerHeading: pickerHeading || undefined })}
              placeholder="Choose one"
            />
          </Field>
        </div>
        <button
          type="button"
          title="Give every hand-made option its own output wire instead of one Next (entries listed from a Kind share one wire)"
          onClick={() => onPatchData({ branchPerOption: !d.branchPerOption })}
          className={cn(
            'inline-flex h-7 items-center gap-1.5 border px-2.5 font-ui text-[10.5px] font-semibold cursor-pointer',
            d.branchPerOption ? 'border-accent bg-accent/15 text-accent' : 'border-line/45 tone-well-60 text-dim hover:text-ink'
          )}
        >
          {d.branchPerOption && <Check className="h-3 w-3" />}
          Output per option
        </button>
      </div>

      <PickedVarField label="Picked →" value={d.choiceVar} opts={opts} onChange={(choiceVar) => onPatchData({ choiceVar })} />

      <PickKindSource d={d} onPatchData={onPatchData} />

      <div className="flex flex-col gap-1.5 border-t border-line/35 pt-2">
        <div className="flex items-center justify-between">
          <span className="font-label text-[9.5px] font-bold caps-8 text-accent-soft">Hand-made Options ({options.length})</span>
          <button
            type="button"
            onClick={() =>
              onPatchData({
                selectOptions: [...options, { id: `opt_${Date.now().toString(36)}`, label: `Option ${options.length + 1}` }]
              })
            }
            className="flex items-center gap-0.5 text-[10.5px] font-semibold text-accent hover:underline cursor-pointer"
          >
            <Plus className="h-3 w-3" /> Add Option
          </button>
        </div>

        {options.map((o, idx) => (
          <div key={o.id} className="grid grid-cols-[56px_1fr_auto] gap-1.5 border-l-2 border-l-accent/55 tone-well-50 p-1.5">
            <div className="relative h-14 w-14 overflow-hidden border border-line/55 tone-panel-70">
              <button
                type="button"
                title="Art for this option"
                onClick={(e) =>
                  openArtMenu(e, {
                    title: `Option — ${o.label}`,
                    prompt: o.description || o.label || node.title,
                    currentImage: o.image || null,
                    onPicked: (assetId) => patchOption(idx, { image: assetId || undefined })
                  })
                }
                className="flex h-full w-full items-center justify-center cursor-pointer"
              >
                {o.image ? <AssetMedia id={o.image} className="h-full w-full object-cover" /> : <ImagePlus className="h-4 w-4 text-faint" />}
              </button>
              {o.image && (
                <button
                  type="button"
                  title="Clear art"
                  onClick={() => patchOption(idx, { image: undefined })}
                  className="absolute right-0 top-0 flex h-3.5 w-3.5 items-center justify-center bg-bg/90 text-dim hover:text-alert cursor-pointer"
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              )}
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <StoryLinkInput
                value={o.label}
                onValue={(label) => patchOption(idx, { label })}
                placeholder="Option name"
                className="font-semibold"
              />
              <div className="flex items-center gap-1">
                <span className="shrink-0 font-label text-[9px] font-bold caps-8 text-faint" title="What picking this sends">
                  Sends
                </span>
                <div className="min-w-0 flex-1">
                  <StoryLinkInput
                    value={o.value ?? ''}
                    onValue={(value) => patchOption(idx, { value: value.trim() || undefined })}
                    placeholder={`"${o.label}" · or @sheet / @page / @repo link, {{var}}`}
                  />
                </div>
              </div>
              <StoryLinkInput
                value={o.description ?? ''}
                onValue={(description) => patchOption(idx, { description: description.trim() || undefined })}
                placeholder="Short description (optional)"
              />
            </div>
            <button
              type="button"
              title="Remove option"
              onClick={() => onPatchData({ selectOptions: options.filter((_, oi) => oi !== idx) })}
              className="self-start text-dim hover:text-alert cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
})
