import { Check, ImagePlus, X } from 'lucide-react'
import { cn } from '../../../../../lib/cn'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { SliderNumber } from '../../../../ui'
import { VisualItemPicker } from '../../pickers'
import { registerNodeInspector } from '../../registry'
import { Field, TXT } from '../../shared'
import { StoryLinkInput, StoryMarkdownInput } from '../../StoryLinkInput'

registerNodeInspector('item_spotlight', function ItemSpotlightEditor({ node, opts, onPatchData }) {
  const d = node.data

  return (
    <div className="flex flex-col gap-3">
      <Field label="Catalog Item" hint="auto-pulls art, name & description">
        <VisualItemPicker
          value={d.itemId || null}
          options={opts.items}
          placeholder="Pick Catalog Item (or leave blank for custom relic)…"
          onChange={(v) => onPatchData({ itemId: v || undefined })}
        />
      </Field>

      <div className="flex items-start gap-2.5">
        <div className="relative shrink-0 pt-4">
          <button
            type="button"
            title={d.image ? 'Change custom relic artwork' : 'Pick or generate custom relic artwork'}
            onClick={(e) =>
              openArtMenu(e, {
                title: `Relic Art — ${node.title}`,
                prompt: `${node.title} ${d.caption || ''} RPG relic icon`.trim(),
                currentImage: d.image || null,
                onPicked: (assetId) => onPatchData({ image: assetId || undefined })
              })
            }
            className="flex h-14 w-14 items-center justify-center overflow-hidden border border-line/55 bg-bg hover:border-accent cursor-pointer"
          >
            {d.image ? (
              <AssetMedia id={d.image} className="h-full w-full object-cover" />
            ) : (
              <ImagePlus className="h-4 w-4 text-faint" />
            )}
          </button>
          {d.image && (
            <button
              type="button"
              title="Clear custom art (use catalog item art)"
              onClick={() => onPatchData({ image: undefined })}
              className="absolute -right-1 top-3 z-10 flex h-4 w-4 items-center justify-center border border-accent bg-bg text-accent hover:border-alert hover:text-alert cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <Field label="Eyebrow / Rarity Banner">
            <StoryLinkInput
              value={d.subtitle ?? ''}
              onValue={(next) => onPatchData({ subtitle: next })}
              placeholder="Relic Acquired"
            />
          </Field>
        </div>
      </div>

      <Field label="Lore / Discovery Caption" hint="supports @links & {{var}}">
        <StoryMarkdownInput
          compact
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="A blade forged from fallen starlight…"
          className={`${TXT} font-serif`}
        />
      </Field>

      {d.itemId && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/35 pt-2">
          <button
            type="button"
            onClick={() => onPatchData({ grantItemOnView: !d.grantItemOnView })}
            className={cn(
              'inline-flex items-center gap-1.5 border px-2.5 py-1 font-ui text-[11px] font-semibold cursor-pointer',
              d.grantItemOnView
                ? 'border-accent bg-accent/15 text-accent'
                : 'border-line/45 tone-well-60 text-dim hover:text-ink'
            )}
          >
            {d.grantItemOnView && <Check className="h-3 w-3" />}
            Grant item to player on reveal
          </button>
          {d.grantItemOnView && (
            <div className="w-20">
              <SliderNumber
                value={d.quantity ?? 1}
                min={1}
                max={20}
                openMax
                onChange={(v) => onPatchData({ quantity: Math.max(1, v) })}
                className="w-full"
              />
            </div>
          )}
        </div>
      )}
    </div>
  )
})
