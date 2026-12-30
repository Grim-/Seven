import { Flame, Globe, MapPin } from 'lucide-react'
import type { ZoneMoodPreset } from '@shared/game/components'
import { Segmented } from '../../../ui'
import { WorldMapPick } from '../../WorldMapPick'
import { VarKeyPicker, VisualChipPicker, VisualEntityPicker } from '../../inspector/pickers'
import { StoryLinkInput } from '../../inspector/StoryLinkInput'
import { registerMutationEditor } from '../registry'
import { MOOD_OPTS, MutField, parseFlagVal, WEATHER_OPTS } from '../shared'

registerMutationEditor({
  kind: 'set_flag',
  createDefault: () => ({ kind: 'set_flag', flag: 'story_flag', value: true }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Flag">
        <VarKeyPicker
          value={mut.flag || null}
          options={options.flags}
          placeholder="flag_key"
          onChange={(v) => onChange({ ...mut, flag: v })}
        />
      </MutField>
      <MutField label="Value">
        <StoryLinkInput
          value={String(mut.value)}
          onValue={(next) => onChange({ ...mut, value: parseFlagVal(next) })}
          placeholder="true"
          className="font-data"
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'clear_flag',
  createDefault: () => ({ kind: 'clear_flag', flag: 'story_flag' }),
  Component: ({ mut, options, onChange }) => (
    <MutField label="Flag">
      <VarKeyPicker
        value={mut.flag || null}
        options={options.flags}
        placeholder="flag_key"
        onChange={(v) => onChange({ ...mut, flag: v })}
      />
    </MutField>
  )
})

registerMutationEditor({
  kind: 'set_object_flag',
  createDefault: () => ({ kind: 'set_object_flag', mapId: '', objectId: '', flag: 'opened', value: true }),
  Component: ({ mut, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Map">
        <WorldMapPick value={mut.mapId} onChange={(mapId) => onChange({ ...mut, mapId })} />
      </MutField>
      <div className="grid grid-cols-2 gap-1.5">
        <MutField label="Object ID">
          <StoryLinkInput
            value={mut.objectId}
            onValue={(objectId) => onChange({ ...mut, objectId })}
            placeholder="object_id"
            className="font-data"
          />
        </MutField>
        <MutField label="Flag">
          <StoryLinkInput
            value={mut.flag}
            onValue={(flag) => onChange({ ...mut, flag })}
            placeholder="opened"
            className="font-data"
          />
        </MutField>
      </div>
      <MutField label="Value">
        <StoryLinkInput
          value={String(mut.value)}
          onValue={(next) => onChange({ ...mut, value: parseFlagVal(next) })}
          placeholder="true"
          className="font-data"
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'toggle_map_layer',
  createDefault: () => ({ kind: 'toggle_map_layer', mapId: '', layerId: '', visible: true }),
  Component: ({ mut, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Map">
        <WorldMapPick value={mut.mapId} onChange={(mapId) => onChange({ ...mut, mapId })} />
      </MutField>
      <div className="grid grid-cols-[1fr_auto] items-end gap-1.5">
        <MutField label="Layer ID">
          <StoryLinkInput
            value={mut.layerId}
            onValue={(layerId) => onChange({ ...mut, layerId })}
            placeholder="layer_id"
          />
        </MutField>
        <Segmented
          value={mut.visible ? 'show' : 'hide'}
          options={[
            { value: 'show', label: 'Show' },
            { value: 'hide', label: 'Hide' }
          ]}
          onChange={(v) => onChange({ ...mut, visible: v === 'show' })}
        />
      </div>
    </div>
  )
})

registerMutationEditor({
  kind: 'update_place',
  createDefault: () => ({ kind: 'update_place', placeKey: '', now: '' }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Place">
        <VisualEntityPicker
          value={mut.placeKey || null}
          options={options.places}
          icon={<MapPin className="h-3.5 w-3.5 text-accent" />}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onChange({ ...mut, placeKey: v })}
        />
      </MutField>
      <MutField label="Current State (Now)">
        <StoryLinkInput
          value={mut.now ?? ''}
          onValue={(now) => onChange({ ...mut, now })}
          placeholder="What changed here…"
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'update_region',
  createDefault: () => ({ kind: 'update_region', regionKey: '', summary: '' }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Region">
        <VisualEntityPicker
          value={mut.regionKey || null}
          options={options.regions}
          icon={<Globe className="h-3.5 w-3.5 text-tint-cyan" />}
          allowCustom
          placeholder="Pick Region…"
          onChange={(v) => onChange({ ...mut, regionKey: v })}
        />
      </MutField>
      <MutField label="Summary">
        <StoryLinkInput
          value={mut.summary ?? ''}
          onValue={(summary) => onChange({ ...mut, summary })}
          placeholder="Updated region summary…"
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'set_atmosphere',
  createDefault: () => ({ kind: 'set_atmosphere', weather: 'storm', moodPreset: 'storm', moodStrength: 0.4 }),
  Component: ({ mut, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Map">
        <WorldMapPick
          value={mut.mapId}
          placeholder="Whole World"
          onChange={(mapId) => onChange({ ...mut, mapId: mapId || undefined, mapLayer: undefined, ...(mapId ? {} : { followWorld: undefined }) })}
        />
      </MutField>
      {mut.mapId && (
        <Segmented
          value={mut.followWorld ? 'world' : 'own'}
          options={[
            { value: 'own', label: 'Its own weather' },
            { value: 'world', label: "The World's again" }
          ]}
          onChange={(v) => onChange({ ...mut, followWorld: v === 'world' || undefined })}
        />
      )}
      {!mut.followWorld && (
        <>
          <MutField label="Weather">
            <VisualChipPicker
              value={mut.weather}
              options={WEATHER_OPTS}
              clearable={false}
              onChange={(v) => v && onChange({ ...mut, weather: v })}
            />
          </MutField>
          <MutField label="Mood">
            <VisualChipPicker
              value={mut.moodPreset ?? 'none'}
              options={MOOD_OPTS}
              clearable={false}
              onChange={(v) => v && onChange({ ...mut, moodPreset: v as ZoneMoodPreset })}
            />
          </MutField>
        </>
      )}
    </div>
  )
})

registerMutationEditor({
  kind: 'activate_event',
  createDefault: () => ({ kind: 'activate_event', eventId: '' }),
  Component: ({ mut, options, onChange }) => (
    <MutField label="World Event">
      <VisualEntityPicker
        value={mut.eventId || null}
        options={options.events}
        icon={<Flame className="h-3.5 w-3.5 text-alert" />}
        allowCustom
        placeholder="Pick World Event…"
        onChange={(v) => onChange({ ...mut, eventId: v })}
      />
    </MutField>
  )
})
