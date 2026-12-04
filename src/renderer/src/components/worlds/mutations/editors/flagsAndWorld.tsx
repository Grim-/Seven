import type { ZoneMoodPreset } from '@shared/game/components'
import { BrowsePick } from '../../../ui'
import { registerMutationEditor } from '../registry'
import { COMPACT_INPUT, MOOD_OPTS, MutField, parseFlagVal, WEATHER_OPTS } from '../shared'

registerMutationEditor({
  kind: 'set_flag',
  createDefault: () => ({ kind: 'set_flag', flag: 'story_flag', value: true }),
  Component: ({ mut, options, onChange }) => (
    <div className="grid grid-cols-[1fr_92px] gap-1.5">
      <MutField label="Flag">
        <BrowsePick
          value={mut.flag || null}
          options={options.flags}
          allowCustom
          placeholder="flag_key"
          onChange={(v) => onChange({ ...mut, flag: v ?? '' })}
        />
      </MutField>
      <MutField label="Value">
        <input
          value={String(mut.value)}
          onChange={(e) => onChange({ ...mut, value: parseFlagVal(e.target.value) })}
          placeholder="true"
          className={`${COMPACT_INPUT} font-data`}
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
      <BrowsePick
        value={mut.flag || null}
        options={options.flags}
        allowCustom
        placeholder="flag_key"
        onChange={(v) => onChange({ ...mut, flag: v ?? '' })}
      />
    </MutField>
  )
})

registerMutationEditor({
  kind: 'set_object_flag',
  createDefault: () => ({ kind: 'set_object_flag', mapId: '', objectId: '', flag: 'opened', value: true }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        <MutField label="Map">
          <BrowsePick
            value={mut.mapId || null}
            options={options.maps}
            allowCustom
            placeholder="Map ID"
            onChange={(v) => onChange({ ...mut, mapId: v ?? '' })}
          />
        </MutField>
        <MutField label="Object ID">
          <input
            value={mut.objectId}
            onChange={(e) => onChange({ ...mut, objectId: e.target.value })}
            placeholder="object_id"
            className={`${COMPACT_INPUT} font-data`}
          />
        </MutField>
      </div>
      <div className="grid grid-cols-[1fr_90px] gap-1.5">
        <MutField label="Flag">
          <input
            value={mut.flag}
            onChange={(e) => onChange({ ...mut, flag: e.target.value })}
            placeholder="opened"
            className={`${COMPACT_INPUT} font-data`}
          />
        </MutField>
        <MutField label="Value">
          <input
            value={String(mut.value)}
            onChange={(e) => onChange({ ...mut, value: parseFlagVal(e.target.value) })}
            placeholder="true"
            className={`${COMPACT_INPUT} font-data`}
          />
        </MutField>
      </div>
    </div>
  )
})

registerMutationEditor({
  kind: 'toggle_map_layer',
  createDefault: () => ({ kind: 'toggle_map_layer', mapId: '', layerId: '', visible: true }),
  Component: ({ mut, options, onChange }) => (
    <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-1.5">
      <MutField label="Map">
        <BrowsePick
          value={mut.mapId || null}
          options={options.maps}
          allowCustom
          placeholder="Map"
          onChange={(v) => onChange({ ...mut, mapId: v ?? '' })}
        />
      </MutField>
      <MutField label="Layer ID">
        <input
          value={mut.layerId}
          onChange={(e) => onChange({ ...mut, layerId: e.target.value })}
          placeholder="layer_id"
          className={COMPACT_INPUT}
        />
      </MutField>
      <button
        type="button"
        onClick={() => onChange({ ...mut, visible: !mut.visible })}
        className={`h-7 border px-2 text-[10.5px] font-semibold cursor-pointer ${
          mut.visible ? 'border-ok/60 bg-ok/15 text-ok' : 'border-line/50 tone-panel-60 text-dim'
        }`}
      >
        {mut.visible ? 'Show' : 'Hide'}
      </button>
    </div>
  )
})

registerMutationEditor({
  kind: 'update_place',
  createDefault: () => ({ kind: 'update_place', placeKey: '', now: '' }),
  Component: ({ mut, options, onChange }) => (
    <div className="flex flex-col gap-1.5">
      <MutField label="Place">
        <BrowsePick
          value={mut.placeKey || null}
          options={options.places}
          allowCustom
          placeholder="Pick Place…"
          onChange={(v) => onChange({ ...mut, placeKey: v ?? '' })}
        />
      </MutField>
      <MutField label="Current State (Now)">
        <input
          value={mut.now ?? ''}
          onChange={(e) => onChange({ ...mut, now: e.target.value })}
          placeholder="What changed here…"
          className={COMPACT_INPUT}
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
        <BrowsePick
          value={mut.regionKey || null}
          options={options.regions}
          allowCustom
          placeholder="Pick Region…"
          onChange={(v) => onChange({ ...mut, regionKey: v ?? '' })}
        />
      </MutField>
      <MutField label="Summary">
        <input
          value={mut.summary ?? ''}
          onChange={(e) => onChange({ ...mut, summary: e.target.value })}
          placeholder="Updated region summary…"
          className={COMPACT_INPUT}
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'set_atmosphere',
  createDefault: () => ({ kind: 'set_atmosphere', weather: 'storm', moodPreset: 'storm', moodStrength: 0.4 }),
  Component: ({ mut, onChange }) => (
    <div className="grid grid-cols-2 gap-1.5">
      <MutField label="Weather">
        <BrowsePick
          value={mut.weather}
          options={WEATHER_OPTS}
          placeholder="Weather"
          clearable={false}
          onChange={(v) => v && onChange({ ...mut, weather: v })}
        />
      </MutField>
      <MutField label="Mood">
        <BrowsePick
          value={mut.moodPreset ?? 'none'}
          options={MOOD_OPTS}
          placeholder="Mood"
          clearable={false}
          onChange={(v) => v && onChange({ ...mut, moodPreset: v as ZoneMoodPreset })}
        />
      </MutField>
    </div>
  )
})

registerMutationEditor({
  kind: 'activate_event',
  createDefault: () => ({ kind: 'activate_event', eventId: '' }),
  Component: ({ mut, options, onChange }) => (
    <MutField label="World Event">
      <BrowsePick
        value={mut.eventId || null}
        options={options.events}
        allowCustom
        placeholder="Pick World Event…"
        onChange={(v) => onChange({ ...mut, eventId: v ?? '' })}
      />
    </MutField>
  )
})
