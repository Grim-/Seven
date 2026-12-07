import { ImagePlus, X } from 'lucide-react'
import type { CharacterSplashStyle } from '@shared/game/storyboards'
import { cn } from '../../../../../lib/cn'
import { CharacterAvatar } from '../../../../chat/CharacterAvatar'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { openArtMenu } from '../../../../play/stageVisuals'
import { ChipInput } from '../../../../ui'
import { VisualActorPicker } from '../../pickers'
import { registerNodeInspector } from '../../registry'
import { Field, TXT } from '../../shared'
import { StoryLinkInput, StoryMarkdownInput } from '../../StoryLinkInput'

const SPLASH_STYLES: readonly { id: CharacterSplashStyle; label: string; hint: string }[] = [
  { id: 'hades', label: 'Hades Plaque', hint: 'Sculpted card + unboxed standee' },
  { id: 'borderlands', label: 'Slash Freeze', hint: 'Angled graphic slash + bold title' },
  { id: 'manga', label: 'Manga Impact', hint: 'Radial speedlines + kinetic bar' }
]

registerNodeInspector('character_card', function CharacterCardEditor({ node, opts, onPatchData }) {
  const d = node.data
  const style = d.splashStyle ?? 'hades'

  return (
    <div className="flex flex-col gap-3">
      {/* 1-Click Visual Splash Style Tiles */}
      <Field label="Splash Style">
        <div className="grid grid-cols-3 gap-1.5">
          {SPLASH_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => onPatchData({ splashStyle: st.id })}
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

      {/* Character Binding via Visual Portrait Picker + Direct Portrait Override */}
      <Field label="Character / Actor" hint="auto-pulls portrait & bio">
        <VisualActorPicker
          value={d.speakerSheet || null}
          options={opts.actors}
          placeholder="Pick Character Sheet, NPC, Player, or {{var}}…"
          onChange={(v) => onPatchData({ speakerSheet: v || undefined })}
        />
      </Field>

      <div className="flex items-start gap-2.5">
        <div className="relative shrink-0 pt-4">
          <button
            type="button"
            title={d.speakerImage ? 'Change portrait override' : 'Override character portrait'}
            onClick={(e) =>
              openArtMenu(e, {
                title: `Splash Portrait — ${d.speakerName || node.title}`,
                prompt: `${d.speakerName || node.title} ${d.epithet || ''} character splash portrait`.trim(),
                currentImage: d.speakerImage || null,
                onPicked: (assetId) => onPatchData({ speakerImage: assetId || undefined })
              })
            }
            className={cn(
              'group/pic relative flex h-16 w-14 items-center justify-center overflow-hidden border bg-bg cursor-pointer',
              d.speakerImage ? 'border-accent ring-1 ring-accent/50' : 'border-line/55 hover:border-accent'
            )}
          >
            {d.speakerImage ? (
              <AssetMedia id={d.speakerImage} className="h-full w-full object-cover object-top" />
            ) : d.speakerSheet && !d.speakerSheet.startsWith('@') && !d.speakerSheet.startsWith('{{') ? (
              <CharacterAvatar sheetId={d.speakerSheet} size={56} />
            ) : (
              <ImagePlus className="h-4 w-4 text-faint" />
            )}
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-bg/65 opacity-0 transition-opacity group-hover/pic:opacity-100">
              <ImagePlus className="h-3.5 w-3.5 text-accent" />
            </span>
          </button>
          {d.speakerImage && (
            <button
              type="button"
              title="Clear portrait override"
              onClick={() => onPatchData({ speakerImage: undefined })}
              className="absolute -right-1 top-3 z-10 flex h-4 w-4 items-center justify-center border border-accent bg-bg text-accent hover:border-alert hover:text-alert cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          )}
        </div>

        <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5">
          <Field label="Display Name" hint="optional override">
            <StoryLinkInput
              value={d.speakerName ?? ''}
              onValue={(next) => onPatchData({ speakerName: next || undefined })}
              placeholder="From sheet or {{var}}…"
            />
          </Field>
          <Field label="Epithet / Role">
            <StoryLinkInput
              value={d.epithet ?? ''}
              onValue={(next) => onPatchData({ epithet: next || undefined })}
              placeholder="Discount Summoner of Heroes"
            />
          </Field>
        </div>
      </div>

      <Field label="Trait / Role Chips" hint="optional">
        <ChipInput
          value={d.traitChips ?? []}
          onChange={(traitChips) => onPatchData({ traitChips: traitChips.length ? traitChips : undefined })}
          placeholder="Arcanist, Wanted, Chaotic"
        />
      </Field>

      <Field label="Tagline / Bio" hint="supports @links & {{var}}">
        <StoryMarkdownInput
          compact
          value={d.caption ?? ''}
          onValue={(caption) => onPatchData({ caption })}
          placeholder="Punchy intro tagline or bio…"
          className={`${TXT} font-serif`}
        />
      </Field>
    </div>
  )
})
