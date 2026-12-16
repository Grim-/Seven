import { useMemo } from 'react'
import { Layers, MapPin, Plus } from 'lucide-react'
import {
  formatPlaceStageRef,
  parsePlaceStageRef,
  readPlaceStage,
  type StageSet
} from '@shared/stageSet'
import { PLACE_TYPE_KEY, worldId as toWorldKey, type WorldEntity, type WorldMeta } from '@shared/world'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { failed } from '../../lib/notify'
import { assetUrl, useData } from '../../store/data'
import { noteFailure } from '../../store/problems'
import { useScreenSlates } from '../../store/screenSlates'
import { BrowsePick, Button, askText, type BrowseOption } from '../ui'

export interface ResolvedPlaceStage {
  worldId: string
  placeKey: string
  placeName: string
  looks: string
  stage: StageSet | undefined
}

/**
 * Live hook resolving a `World Place`'s canonical `StageSet` from any `@world:<id>/place/<key>` reference.
 * Updates automatically whenever the Place is edited in the World Editor.
 */
export function usePlaceStage(
  placeRef?: string | null,
  fallbackWorldId?: string | null
): ResolvedPlaceStage | null {
  const parsed = useMemo(
    () => parsePlaceStageRef(placeRef, fallbackWorldId),
    [placeRef, fallbackWorldId]
  )

  const records = useLive<Record<string, WorldEntity> | null>(
    () =>
      parsed
        ? engine('worlds.records', { id: parsed.worldId, type: PLACE_TYPE_KEY }).catch(
            noteFailure('worlds', 'Could not load place stage', () => ({}))
          )
        : Promise.resolve(null),
    'worlds.changed',
    [parsed?.worldId]
  )

  return useMemo(() => {
    if (!parsed || !records) return null
    const entity = records[parsed.placeKey]
    if (!entity) return null
    return {
      worldId: parsed.worldId,
      placeKey: parsed.placeKey,
      placeName: String(entity.Name || parsed.placeKey),
      looks: String(entity.Looks || ''),
      stage: readPlaceStage(entity)
    }
  }, [parsed, records])
}

/** Opens (or raises & retargets) a floating Place Stage Editor Slate so you can edit live over Chat, Storyboards, or the World Editor. */
export function openPlaceStageSlate(
  worldId: string,
  placeKey: string,
  placeName?: string,
  options?: { preview?: boolean }
): void {
  const title = `Stage · ${placeName?.trim() || placeKey}`
  const body = {
    kind: 'place-stage',
    worldId,
    placeKey,
    ...(options?.preview !== undefined ? { preview: options.preview } : {})
  }
  const size = options?.preview
    ? { w: Math.min(880, window.innerWidth - 120), h: Math.min(620, window.innerHeight - 120) }
    : { w: 460, h: Math.min(580, window.innerHeight - 120) }
  const store = useScreenSlates.getState()
  const existing = store.slates.find((s) => s.body.kind === 'place-stage')
  if (existing) {
    store.place(existing.id, {
      body,
      title,
      ...(options?.preview && existing.w < 680 ? size : {}),
      open: true,
      expanded: true
    })
    store.raise(existing.id)
    return
  }
  const id = store.add(body, title)
  store.place(id, size)
}

/**
 * Compact World + Place picker returning a canonical `@world:<worldId>/place/<placeKey>` ref,
 * with inline `+ New` Place creation and 1-click `Edit Stage` modal so authors can create and dress
 * a Place Stage directly from Chat or Storyboards without ever touching a Map.
 */
export function usePlaceStageCatalog(value?: string | null, defaultWorldId?: string | null) {
  const worlds =
    useLive<WorldMeta[]>(
      () => engine('worlds.list').catch(noteFailure('worlds', 'Could not list worlds', () => [])),
      'worlds.changed'
    ) ?? []

  const worldIdsKey = worlds.map((w) => w.id).join('|')
  const placesByWorld =
    useLive<Record<string, Record<string, WorldEntity>>>(
      async () => {
        if (!worlds.length) return {}
        const entries = await Promise.all(
          worlds.map(async (w) => {
            const recs = await engine('worlds.records', { id: w.id, type: PLACE_TYPE_KEY }).catch(
              noteFailure('worlds', 'Could not load places', () => ({}))
            )
            return [w.id, recs] as const
          })
        )
        return Object.fromEntries(entries)
      },
      'worlds.changed',
      [worldIdsKey]
    ) ?? {}

  const parsed = useMemo(() => parsePlaceStageRef(value, defaultWorldId), [value, defaultWorldId])
  const canonicalValue = parsed ? formatPlaceStageRef(parsed.worldId, parsed.placeKey) : null
  const createWorldId = parsed?.worldId || defaultWorldId || worlds[0]?.id || ''
  const selectedPlace = parsed ? placesByWorld[parsed.worldId]?.[parsed.placeKey] : undefined

  const assets = useData((s) => s.assets)
  const assetById = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])

  const options = useMemo<BrowseOption[]>(() => {
    const out: BrowseOption[] = []
    for (const w of worlds) {
      const group = w.name || w.id
      const recs = placesByWorld[w.id] ?? {}
      const sorted = Object.entries(recs).sort((a, b) =>
        String(a[1].Name || a[0]).localeCompare(String(b[1].Name || b[0]))
      )
      for (const [key, ent] of sorted) {
        const stage = readPlaceStage(ent)
        const backdropAsset = stage?.backdrop ? assetById.get(stage.backdrop) : undefined
        const name = String(ent.Name || key)
        const parts: string[] = []
        if (stage?.backdrop) parts.push('Backdrop')
        if (stage?.effects?.length) parts.push(`${stage.effects.length} FX`)
        if (stage?.props?.length) parts.push(`${stage.props.length} Props`)
        const looks = String(ent.Looks || '').trim()
        if (looks) parts.push(looks.slice(0, 64))
        out.push({
          value: formatPlaceStageRef(w.id, key),
          label: name,
          group,
          note: parts.join(' · ') || 'No stage dressed yet',
          leading: backdropAsset ? (
            <img
              src={assetUrl(backdropAsset)}
              alt=""
              className="h-6 w-9 shrink-0 border border-line/60 object-cover"
            />
          ) : (
            <span className="flex h-6 w-9 shrink-0 items-center justify-center border border-line/50 tone-well-60 text-dim">
              <MapPin className="h-3.5 w-3.5" />
            </span>
          )
        })
      }
    }
    return out
  }, [worlds, placesByWorld, assetById])

  const createNewPlace = (onCreated: (ref: string) => void) => {
    if (!createWorldId) return
    const existing = placesByWorld[createWorldId] ?? {}
    askText('New Place Stage', 'Place name (e.g. The Rusty Flagon, Rainy Rooftop)', '', async (rawName) => {
      const name = rawName.trim()
      if (!name) return
      const base = toWorldKey(name) || 'place'
      let key = base
      let n = 2
      while (existing[key]) key = `${base}_${n++}`
      await engine('worlds.put', {
        id: createWorldId,
        type: PLACE_TYPE_KEY,
        key,
        entity: { Name: name }
      }).catch(failed('Could not create place'))
      onCreated(formatPlaceStageRef(createWorldId, key))
      openPlaceStageSlate(createWorldId, key, name)
    })
  }

  return { parsed, canonicalValue, createWorldId, selectedPlace, options, createNewPlace }
}

/**
 * Rich searchable World + Place picker (`BrowsePick`) returning a canonical `@world:<worldId>/place/<placeKey>` ref,
 * with inline `+ New` Place creation and 1-click `Edit Stage` floating Slate.
 */
export function PlaceStagePicker({
  value,
  defaultWorldId,
  onChange,
  allowClear = true
}: {
  value?: string | null
  defaultWorldId?: string | null
  onChange: (ref: string | null) => void
  allowClear?: boolean
}) {
  const { parsed, canonicalValue, createWorldId, selectedPlace, options, createNewPlace } =
    usePlaceStageCatalog(value, defaultWorldId)

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="min-w-[180px] flex-1">
        <BrowsePick
          value={canonicalValue}
          options={options}
          placeholder="Choose a Place Stage…"
          clearable={allowClear}
          onChange={(next) => onChange(next)}
          popoverClassName="w-[min(24rem,92vw)] p-2.5"
        />
      </div>
      {createWorldId && (
        <Button
          size="sm"
          variant="ghost"
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={() => createNewPlace((ref) => onChange(ref))}
          title="Create a new Place and open its Stage editor"
        >
          New
        </Button>
      )}
      {parsed && selectedPlace && (
        <Button
          size="sm"
          variant="secondary"
          icon={<Layers className="h-3.5 w-3.5" />}
          onClick={() =>
            openPlaceStageSlate(parsed.worldId, parsed.placeKey, String(selectedPlace.Name || parsed.placeKey))
          }
          title="Edit this Place's backdrop, camera, VFX, audio & interactive props"
        >
          Edit Stage
        </Button>
      )}
    </div>
  )
}
