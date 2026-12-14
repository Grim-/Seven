import { useMemo } from 'react'
import { cleanWorldLaunch, type WorldLaunch, type WorldMeta } from '@shared/world'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { mapCoverage } from './WorldRegionPick'
import { useLive } from '../../lib/useLive'
import { CharacterAvatar } from '../chat/CharacterAvatar'
import { Chip } from '../chat/References'
import { LinkInlineEdit } from '../data/LinkInlineEdit'
import { MarkdownEditor } from '../data/MarkdownEditor'
import { SheetSelect } from '../data/sheet/SheetSelect'
import { LinkFaceList } from '../entries/LinkFaces'
import { BrowsePick, Eyebrow, Field, InlineNumber } from '../ui'
import { cleanWorldPulseConfig } from '@shared/game/worldPulse'
import { useApp } from '../../store/app'
import { WorldPulseConfigPanel } from './WorldPulseConfigPanel'
import { WorldPlacePick } from './WorldPlacePick'

interface Props {
  world: WorldMeta
}

export function WorldOpening({ world }: Props) {
  const launch = useMemo(() => cleanWorldLaunch(world.launch), [world.launch])
  const mapUses = useLive(() => engine('worlds.maps', { id: world.id }), 'worlds.changed', [world.id]) ?? []

  const worldStoryboards = useLive(() => engine('storyboards.list', { world: world.id }), 'storyboards.changed', [world.id]) ?? []
  const globalStoryboards = useLive(() => engine('storyboards.list', { world: '' }), 'storyboards.changed', []) ?? []

  const mapOptions = useMemo(
    () =>
      mapUses.map((u) => ({
        value: u.map,
        label: u.instance.name,
        group: 'World Maps',
        note: mapCoverage(u)
      })),
    [mapUses]
  )

  const worldBoardIds = useMemo(() => new Set(worldStoryboards.map((b) => b.id)), [worldStoryboards])

  const allStoryboards = useMemo(() => {
    const seen = new Set<string>()
    const merged: typeof worldStoryboards = []
    for (const b of [...worldStoryboards, ...globalStoryboards]) {
      if (seen.has(b.id)) continue
      seen.add(b.id)
      merged.push(b)
    }
    return merged
  }, [worldStoryboards, globalStoryboards])

  const availableStoryboardOptions = useMemo(
    () =>
      allStoryboards
        .filter((b) => !launch.openingStoryboardIds.includes(b.id))
        .map((b) => ({
          value: b.id,
          label: b.title || b.id,
          group: worldBoardIds.has(b.id) ? 'World Storyboards' : 'Global Storyboards',
          note: b.description || undefined
        })),
    [allStoryboards, worldBoardIds, launch.openingStoryboardIds]
  )

  const totalMinutes = Math.floor(launch.startingTime / 60)
  const day = Math.floor(totalMinutes / (24 * 60)) + 1
  const hour = Math.floor((totalMinutes % (24 * 60)) / 60)
  const minute = totalMinutes % 60

  const saveLaunch = (patch: Partial<WorldLaunch>) => {
    void engine('worlds.setLaunch', { id: world.id, launch: patch }).catch(failed('Could not save opening setup'))
  }

  const setClock = (d: number, h: number, m: number) => {
    const clampedDay = Math.max(1, d)
    const clampedHour = Math.max(0, Math.min(23, h))
    const clampedMin = Math.max(0, Math.min(59, m))
    saveLaunch({ startingTime: ((clampedDay - 1) * 24 * 60 + clampedHour * 60 + clampedMin) * 60 })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-bg p-5 font-ui select-none">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
        {/* CAMPAIGN HEADER BANNER */}
        <section className="flex flex-col gap-4 border border-accent/40 tone-panel-60 p-5">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line/40 pb-4">
            <div className="flex flex-col gap-1">
              <Eyebrow className="text-accent">Campaign Opening &amp; Story Frame</Eyebrow>
              <h2 className="text-[22px] font-bold text-ink">{world.name}</h2>
            </div>

            {/* STARTING CLOCK */}
            <div className="flex flex-col items-end gap-1">
              <span className="font-label text-[9.5px] caps-8 text-faint">Starting World Clock</span>
              <div className="flex h-9 items-center gap-2 border border-line/70 tone-well-70 px-3 font-data text-[13px] text-ink">
                <span className="text-dim">Day</span>
                <InlineNumber value={day} min={1} onSave={(v) => setClock(v, hour, minute)} />
                <span className="text-faint">·</span>
                <InlineNumber value={hour} min={0} max={23} onSave={(v) => setClock(day, v, minute)} />
                <span>:</span>
                <InlineNumber value={minute} min={0} max={59} onSave={(v) => setClock(day, hour, v)} />
              </div>
            </div>
          </div>

          {/* SETTING / ERA / TONE STRIP */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Field label="Setting">
              <div className="border border-line/60 tone-well-50 px-3 py-2 text-[13px] text-ink">
                <LinkInlineEdit
                  value={launch.setting}
                  onSave={(setting) => saveLaunch({ setting })}
                  placeholder="e.g. Rain-slicked port city on the edge of the Rift"
                />
              </div>
            </Field>
            <Field label="Era &amp; Calendar">
              <div className="border border-line/60 tone-well-50 px-3 py-2 text-[13px] text-ink">
                <LinkInlineEdit
                  value={launch.timePeriod}
                  onSave={(timePeriod) => saveLaunch({ timePeriod })}
                  placeholder="e.g. Late Autumn, Year 412"
                />
              </div>
            </Field>
            <Field label="Tone &amp; Stakes">
              <div className="border border-line/60 tone-well-50 px-3 py-2 text-[13px] text-ink">
                <LinkInlineEdit
                  value={launch.tone}
                  onSave={(tone) => saveLaunch({ tone })}
                  placeholder="e.g. Tense, investigative, low-magic survival"
                />
              </div>
            </Field>
          </div>
        </section>

        {/* STORY PREMISE & INCITING INCIDENT (RICH MARKDOWN + LINK CHIPS) */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="flex flex-col gap-2.5 border border-line/60 tone-surface-60 p-4">
            <div className="border-b border-line/40 pb-2">
              <Eyebrow>World Premise</Eyebrow>
            </div>
            <MarkdownEditor
              compact
              rolls={false}
              value={launch.premise}
              onValue={(premise) => saveLaunch({ premise })}
              placeholder="The overarching premise and tension driving this world — type @ to link factions, places, or lore…"
            />
            <LinkFaceList text={launch.premise} />
          </div>

          <div className="flex flex-col gap-2.5 border border-line/60 tone-surface-60 p-4">
            <div className="border-b border-line/40 pb-2">
              <Eyebrow className="text-secondary-ink">Session 1 · Opening Situation</Eyebrow>
            </div>
            <MarkdownEditor
              compact
              rolls={false}
              value={launch.incitingIncident}
              onValue={(incitingIncident) => saveLaunch({ incitingIncident })}
              placeholder="What is unfolding the moment a new playthrough opens in the starting place — type @ to link characters, places, or events…"
            />
            <LinkFaceList text={launch.incitingIncident} />
          </div>
        </section>

        {/* STARTING STAGE: PROTAGONIST, STARTING LOCATION, AND LAUNCH TRIGGERS */}
        <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* PROTAGONIST SPOTLIGHT */}
          <div className="flex flex-col gap-3 border border-line/60 tone-surface-60 p-4">
            <Eyebrow>Default Protagonist</Eyebrow>
            <div className="flex items-center gap-3 border border-line/40 tone-well-50 p-3">
              <CharacterAvatar sheetId={world.player} size={44} />
              <div className="min-w-0 flex-1">
                {world.player ? (
                  <Chip
                    kind="sheet"
                    refText={world.player}
                    onRemove={() =>
                      void engine('worlds.setPlayer', { id: world.id, sheet: null }).catch(
                        failed('Could not clear default player')
                      )
                    }
                  />
                ) : (
                  <span className="text-[12px] text-faint">No default protagonist chosen</span>
                )}
              </div>
            </div>
            <SheetSelect
              value={world.player}
              onChange={(sheet) =>
                void engine('worlds.setPlayer', { id: world.id, sheet }).catch(failed('Could not set default player'))
              }
            />
          </div>

          {/* STARTING PLACE & MAP */}
          <div className="flex flex-col gap-3 border border-line/60 tone-surface-60 p-4">
            <Eyebrow>Starting Stage</Eyebrow>
            <Field label="Starting Place">
              <div className="flex flex-col gap-1.5">
                {launch.startingPlace && (
                  <Chip
                    kind="world"
                    refText={`${world.id}/place/${launch.startingPlace}`}
                    onRemove={() => saveLaunch({ startingPlace: null })}
                  />
                )}
                <WorldPlacePick
                  world={world.id}
                  value={launch.startingPlace}
                  placeholder="Choose starting place…"
                  onChange={(startingPlace) => saveLaunch({ startingPlace })}
                />
              </div>
            </Field>
            <Field label="Starting Map">
              <div className="flex flex-col gap-1.5">
                {launch.startingMap && (
                  <Chip
                    kind="map"
                    refText={launch.startingMap}
                    onRemove={() => saveLaunch({ startingMap: null })}
                  />
                )}
                <BrowsePick
                  value={launch.startingMap}
                  options={mapOptions}
                  placeholder="Auto / First map"
                  onChange={(startingMap) => saveLaunch({ startingMap })}
                />
              </div>
            </Field>
          </div>

          {/* OPENING STORYBOARDS */}
          <div className="flex flex-col gap-3 border border-line/60 tone-surface-60 p-4">
            <Eyebrow>On New Save · Storyboards</Eyebrow>
            {launch.openingStoryboardIds.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {launch.openingStoryboardIds.map((storyboardId) => (
                  <Chip
                    key={storyboardId}
                    kind="storyboard"
                    refText={worldBoardIds.has(storyboardId) ? `${world.id}/${storyboardId}` : storyboardId}
                    onRemove={() =>
                      saveLaunch({
                        openingStoryboardIds: launch.openingStoryboardIds.filter((id) => id !== storyboardId)
                      })
                    }
                  />
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-faint">
                Run Storyboards automatically when a new save begins to set flags, grant starter items, or apply buffs.
              </p>
            )}
            <BrowsePick
              value={null}
              options={availableStoryboardOptions}
              placeholder={allStoryboards.length ? 'Add opening storyboard…' : 'No storyboards created yet'}
              onChange={(storyboardId) => {
                if (storyboardId && !launch.openingStoryboardIds.includes(storyboardId)) {
                  saveLaunch({ openingStoryboardIds: [...launch.openingStoryboardIds, storyboardId] })
                }
              }}
            />
          </div>
        </section>
      </div>

      <WorldPulseSection world={world} />
    </div>
  )
}

function WorldPulseSection({ world }: { world: WorldMeta }) {
  const globalPulse = useApp((s) => s.settings?.worldPulse)
  const effective = cleanWorldPulseConfig({ ...globalPulse, ...world.pulseConfig })
  const hasOverride = Boolean(world.pulseConfig && Object.keys(world.pulseConfig).length > 0)
  return (
    <WorldPulseConfigPanel
      title={hasOverride ? 'World Pulse & Place Stage (World Override)' : 'World Pulse & Place Stage (Inheriting Global Default)'}
      value={effective}
      resetLabel={hasOverride ? 'Use Global Default' : 'Reset defaults'}
      onChange={(next) => {
        void engine('worlds.setPulseConfig', { id: world.id, config: next }).catch(
          failed('Could not save World Pulse settings')
        )
      }}
      onReset={() => {
        void engine('worlds.setPulseConfig', { id: world.id, config: null }).catch(
          failed('Could not reset World Pulse settings')
        )
      }}
    />
  )
}
