import { Play } from 'lucide-react'
import { SEVEN_THEME } from '@shared/theme'
import { DEFAULT_ANGLE } from '@shared/gradient'
import { BACKGROUND_MODULE, CORE_EFFECTS, backgroundInfo, backgroundList, effectSettingsFor } from '@shared/backgrounds'
import type { Backdrop } from '@shared/types'
import { Button, GradientField, ScrubNumber, Select } from '../../ui'
import { PictureField } from '../../pictures/PictureField'
import { MEDIA_OPTIONS } from '../../pictures/mediaOptions'
import { SettingControls } from '../../settingSpec/SettingControls'
import { runCue } from '../../shell/ThemeStage'
import { useTools } from '../../../store/tools'
import { useRoleColours } from '../../../lib/skins/useRoleColours'
import { InspectorSection, PropRow } from './InspectorSection'
import type { SectionProps } from './edit'

function BackgroundSection({ draft, set }: SectionProps) {
  const backdrop = draft.backdrop
  const change = (patch: Partial<Backdrop>) => {
    const next: Backdrop = { colors: [], image: backdrop?.image ?? null, slideshow: backdrop?.slideshow ?? null, dim: backdrop?.dim ?? 0.55, ...patch }
    set({ backdrop: next.image || next.slideshow ? next : null })
  }
  return (
    <InspectorSection title="Background">
      <PropRow label="Picture or video" hint="Behind everything, under the sky." changed={Boolean(backdrop)} onReset={() => set({ backdrop: null })}>
        <PictureField value={backdrop?.image ?? null} options={MEDIA_OPTIONS} onChange={(image) => change({ image })} />
      </PropRow>
      {backdrop && (
        <PropRow label="Darken">
          <ScrubNumber value={Math.round(backdrop.dim * 100)} min={0} max={90} unit="%" defaultValue={55} onChange={(v) => change({ dim: v / 100 })} className="w-28" />
        </PropRow>
      )}
    </InspectorSection>
  )
}

function GradientSection({ draft, set }: SectionProps) {
  const roles = useRoleColours()
  const gradient = draft.gradient
  const angle = gradient?.angle ?? DEFAULT_ANGLE
  return (
    <InspectorSection title="Gradient" hint="Over the picture and sky, under the mood light.">
      <PropRow label="Stops" changed={Boolean(gradient)} onReset={() => set({ gradient: null })} stack>
        <GradientField
          stops={gradient?.stops ?? []}
          newColour={(draft.colours.bg ?? roles.colours.bg).slice(0, 7)}
          angle={angle}
          onAngle={(next) => gradient && set({ gradient: { ...gradient, angle: next } })}
          onChange={(stops) => set({ gradient: stops.length ? { stops, angle } : null })}
        />
      </PropRow>
    </InspectorSection>
  )
}

function EffectSection({ draft, set }: SectionProps) {
  const addonOn = useTools((s) => s.list.some((m) => m.id === BACKGROUND_MODULE && m.state === 'on'))
  const info = backgroundInfo(draft.effect)
  const options = [...CORE_EFFECTS.map((e) => ({ value: e.id, label: e.name })), ...(addonOn || info ? backgroundList().map((b) => ({ value: b.id, label: b.name })) : [])]
  const values = info ? effectSettingsFor(info, draft.effectSettings) : {}
  const hint = info ? (addonOn ? info.description : 'Backgrounds add-on is off.') : addonOn ? 'Off if animated backgrounds are disabled in Settings.' : 'Enable the Backgrounds add-on in Tools for more.'
  return (
    <InspectorSection title="Animated effect">
      <PropRow label="Effect" hint={hint} changed={draft.effect !== SEVEN_THEME.effect} onReset={() => set({ effect: SEVEN_THEME.effect, effectSettings: {} })}>
        <span className="w-48">
          <Select value={draft.effect} options={options} onChange={(v) => set({ effect: v, effectSettings: v === draft.effect ? draft.effectSettings : {} })} />
        </span>
      </PropRow>
      {info && info.reactions.length > 0 && (
        <PropRow label="Reactions" hint="Agent cue reactions. Click to preview.">
          <span className="flex flex-wrap gap-1">
            {info.reactions.map((r) => (
              <Button key={r.name} size="sm" variant="secondary" icon={<Play />} title={r.description} onClick={() => runCue({ sound: null, flash: null, shake: false, reaction: r.name })}>
                {r.name.replace(/_/g, ' ')}
              </Button>
            ))}
          </span>
        </PropRow>
      )}
      {info && <SettingControls specs={info.settings} values={values} readOnly={false} onChange={(name, value) => set({ effectSettings: { ...draft.effectSettings, [name]: value as number | string } })} />}
    </InspectorSection>
  )
}

function ChatFadeSection({ draft, set }: SectionProps) {
  return (
    <InspectorSection title="Tabletop chat">
      <PropRow
        label="Unpinned fade"
        hint="Opacity of the chat stream in Tabletop mode when unpinned and not hovered."
        changed={draft.chatFadeOpacity !== SEVEN_THEME.chatFadeOpacity}
        onReset={() => set({ chatFadeOpacity: SEVEN_THEME.chatFadeOpacity })}
      >
        <ScrubNumber
          value={Math.round(draft.chatFadeOpacity * 100)}
          min={0}
          max={100}
          unit="%"
          defaultValue={Math.round(SEVEN_THEME.chatFadeOpacity * 100)}
          onChange={(v) => set({ chatFadeOpacity: v / 100 })}
          className="w-28"
        />
      </PropRow>
    </InspectorSection>
  )
}

export function SceneryPage(props: SectionProps) {
  return (
    <>
      <BackgroundSection {...props} />
      <GradientSection {...props} />
      <EffectSection {...props} />
      <ChatFadeSection {...props} />
    </>
  )
}
