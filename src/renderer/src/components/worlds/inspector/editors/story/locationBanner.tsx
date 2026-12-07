import { MapPin } from 'lucide-react'
import type { LocationBannerStyle } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { VisualEntityPicker } from '../../pickers'
import { registerNodeInspector } from '../../registry'
import { Field } from '../../shared'
import { StoryLinkInput } from '../../StoryLinkInput'

const BANNER_STYLES: readonly { id: LocationBannerStyle; label: string; hint: string }[] = [
  { id: 'souls', label: 'Souls Hairline', hint: 'Wide tracked title + glowing rules' },
  { id: 'persona', label: 'Persona Ribbon', hint: 'Bold angled corner stamp' },
  { id: 'storybook', label: 'Storybook Plaque', hint: 'Framed serif chapter card' }
]

registerNodeInspector('location_banner', function LocationBannerEditor({ node, opts, onPatchData }) {
  const d = node.data
  const style = d.bannerStyle ?? 'souls'

  return (
    <div className="flex flex-col gap-3">
      <Field label="Banner Style">
        <div className="grid grid-cols-3 gap-1.5">
          {BANNER_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onPatchData({ bannerStyle: st.id })}
              className={cn(
                'flex flex-col gap-0.5 border p-2 text-left transition-colors cursor-pointer',
                style === st.id
                  ? 'border-accent bg-accent/15 text-ink'
                  : 'border-line/45 tone-well-60 text-dim hover:border-line hover:text-ink'
              )}
            >
              <span className="font-display text-[11px] font-bold text-ink">{st.label}</span>
              <span className="line-clamp-1 font-ui text-[9.5px] text-faint">{st.hint}</span>
            </button>
          ))}
        </div>
      </Field>

      {opts.places.length > 0 && (
        <Field label="Link World Place" hint="optional · emits @place link">
          <VisualEntityPicker
            value={d.placeKey || null}
            options={opts.places}
            icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
            allowCustom
            placeholder="None (custom title below)"
            onChange={(v) => {
              const found = opts.places.find((p) => p.value === v)
              onPatchData({
                placeKey: v || undefined,
                ...(found && !d.subtitle?.trim() ? { subtitle: found.label } : {})
              })
            }}
          />
        </Field>
      )}

      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Location / Chapter Name">
          <StoryLinkInput
            value={d.subtitle ?? ''}
            onValue={(next) => onPatchData({ subtitle: next })}
            placeholder="The Sunken Citadel"
          />
        </Field>
        <Field label="Time / Region Stamp" hint="optional">
          <StoryLinkInput
            value={d.stampMeta ?? ''}
            onValue={(next) => onPatchData({ stampMeta: next })}
            placeholder="ACT II · DUSK"
          />
        </Field>
      </div>

      <Field label="Epigraph / Tagline" hint="supports @links & {{var}}">
        <StoryLinkInput
          value={d.caption ?? ''}
          onValue={(next) => onPatchData({ caption: next })}
          placeholder="Where the sea swallows the bells…"
        />
      </Field>
    </div>
  )
})
