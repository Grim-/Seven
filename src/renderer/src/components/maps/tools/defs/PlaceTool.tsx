import { Layers, MapPin } from 'lucide-react'
import { PREDEFINED_OBJECTS, type PredefinedObject } from '@shared/game/predefinedObjects'
import type { StoredMapObject } from '@shared/game/mapObjects'
import { parentOf } from '@shared/game/geography'
import { placeName, recordKey } from '@shared/world'
import { failed } from '../../../../lib/notify'
import { toast } from '../../../../store/toasts'
import { PictureLibrary, PictureStrip, PictureSwitch } from '../../../canvasEditor/PictureGrid'
import { registerCanvasTool, type ToolKey, type ToolProps, type ToolSlate } from '../../../canvasEditor/toolRegistry'
import { BrowsePick, Input, ScrubNumber, Segmented } from '../../../ui'
import { useViewPlace } from '../../../../lib/viewPlace'
import { AtlasTool, type AtlasToolContext } from '../AtlasTool'
import { BrushStatus } from '../brushes/BrushStatus'
import { PointBrushLayer } from '../brushes/PointBrushLayer'
import { PROP_BRUSH } from '../brushes/PropBrush'
import { HeldProp } from '../HeldProp'
import { propPivotOf } from '../propPlacement'
import { SPACE_TOOLS } from '../toolFamilies'
import type { ToolPaletteSection } from '../toolPalette'
import { FlipPicture, PlacePicture } from '../toolPictures'

export interface PlaceToolOptions {
  /** `'new'` names and places a brand-new Place; `'existing'` binds an unbound Place record. */
  targetMode: 'new' | 'existing'
  /** Explicit Place key when binding an existing Place (or pre-seeded new Place). */
  placeKey: string | null
  /** Name for a new Place (entered inline in the Place slate). */
  placeName: string
  /** Parent Place key (`ctx.inside` by default). */
  parent: string | null
  /** Chosen prop artwork (`library:<id>` or `built-in:<id>`). */
  template: string | null
  scale: number
  rotation: number
  flip: boolean
}

type Props = ToolProps<AtlasToolContext, PlaceToolOptions>
type Prop = PredefinedObject | StoredMapObject

function resolveProp(ctx: AtlasToolContext, template: string | null): Prop | null {
  if (!template) return null
  if (template.startsWith('library:')) {
    const id = template.slice('library:'.length)
    return ctx.libraryObjects.find((o) => o.id === id) ?? null
  }
  if (template.startsWith('built-in:')) {
    const id = template.slice('built-in:'.length)
    return PREDEFINED_OBJECTS.find((o) => o.id === id) ?? null
  }
  return null
}

function PlaceSlateBody({ ctx, opts, setOpts }: Props) {
  const [recent, setRecent] = useViewPlace<string[]>('brush.recent.place-props', [])
  const choices = PROP_BRUSH.choices(ctx)
  const unbound = Object.keys(ctx.places)
    .filter((k) => !ctx.boundPlaces.has(k) && parentOf(ctx.places, k) === ctx.inside)
    .map((k) => ({ value: k, label: placeName(ctx.places, k), group: 'Unbound Places' }))

  const pickTemplate = (value: string) => {
    setOpts({ template: value })
    setRecent([value, ...recent.filter((v) => v !== value)].slice(0, 8))
  }

  return (
    <>
      <div className="flex flex-col gap-1.5 border-b border-line/50 p-2">
        <Segmented
          value={opts.targetMode}
          onChange={(targetMode) =>
            setOpts({
              targetMode,
              ...(targetMode === 'existing' ? { placeKey: unbound[0]?.value ?? null } : { placeKey: null })
            })
          }
          options={[
            { value: 'new', label: 'New Place' },
            { value: 'existing', label: `Unbound (${unbound.length})` }
          ]}
        />
        {opts.targetMode === 'new' ? (
          <Input
            value={opts.placeName}
            onChange={(e) => setOpts({ placeName: e.target.value, placeKey: recordKey(e.target.value.trim()) || null })}
            placeholder="Place name (e.g. Ironhold Keep)"
          />
        ) : (
          <BrowsePick
            value={opts.placeKey ?? ''}
            options={unbound}
            placeholder={unbound.length ? 'Choose unbound Place…' : 'No unbound Places here'}
            onChange={(val) => setOpts({ placeKey: val || null, placeName: val ? placeName(ctx.places, val) : '' })}
          />
        )}
      </div>

      <PictureStrip grid>
        <ScrubNumber
          label="Scale"
          unit="×"
          value={opts.scale}
          min={0.25}
          max={3}
          step={0.05}
          defaultValue={1}
          onChange={(scale) => setOpts({ scale })}
        />
        <ScrubNumber
          label="Turn"
          unit="°"
          value={opts.rotation}
          min={0}
          max={345}
          step={15}
          defaultValue={0}
          onChange={(rotation) => setOpts({ rotation })}
        />
        <PictureSwitch
          picture={<FlipPicture on={opts.flip} />}
          label="Flip"
          hint="Mirrors the entrance artwork (F)"
          on={opts.flip}
          onChange={(flip) => setOpts({ flip })}
        />
      </PictureStrip>

      <PictureLibrary
        choices={choices}
        value={opts.template}
        values={opts.template ? [opts.template] : []}
        recent={recent}
        onPick={(v) => pickTemplate(v)}
      />
    </>
  )
}

/** Places a new or unbound Place entrance directly on the World Studio canvas with a live prop ghost. */
export class PlaceTool extends AtlasTool<PlaceToolOptions> {
  readonly id = 'place'
  readonly label = 'Place'
  readonly icon = 'MapPin'
  readonly group = 'space'
  readonly family = SPACE_TOOLS
  readonly picture = <PlacePicture />
  readonly mode = 'armed' as const
  readonly holds: keyof PlaceToolOptions = 'template'
  readonly shortcut = 'P'
  readonly description = 'Name or pick a Place and stamp its physical entrance onto the map. Q / E turn, F flips.'
  readonly order = 30
  readonly cellLook = 'clear' as const
  readonly optionsSlate: ToolSlate | null = { tag: 'PLACE', storage: 'active-tool', width: 380, corner: 'top-right' }
  readonly keys: readonly ToolKey<PlaceToolOptions, AtlasToolContext>[] = [
    { id: 'turnLeft', key: 'Q', label: 'Turn left', whileActive: true, opts: (o) => ({ rotation: (o.rotation + 345) % 360 }) },
    { id: 'turnRight', key: 'E', label: 'Turn right', whileActive: true, opts: (o) => ({ rotation: (o.rotation + 15) % 360 }) },
    { id: 'flip', key: 'F', label: 'Flip', whileActive: true, opts: (o) => ({ flip: !o.flip }) }
  ]

  /** Its artwork and how it stands; which Place is being placed is only of that placement. */
  readonly keeps: readonly (keyof PlaceToolOptions)[] = ['template', 'scale', 'rotation', 'flip']

  /** Artwork that is gone is let go of. */
  override fitted(ctx: AtlasToolContext, opts: PlaceToolOptions): Partial<PlaceToolOptions> | null {
    return opts.template && !PROP_BRUSH.has(ctx, opts.template) ? { template: null } : null
  }

  defaultOptions(): PlaceToolOptions {
    return {
      targetMode: 'new',
      placeKey: null,
      placeName: '',
      parent: null,
      template: null,
      scale: 1,
      rotation: 0,
      flip: false
    }
  }

  override canvas(props: Props) {
    const { ctx, opts, setOpts } = props
    const prop = resolveProp(ctx, opts.template)
    const pivot = prop ? propPivotOf(prop.image, ctx.atlasOf) : undefined
    return (
      <PointBrushLayer
        brush={{
          ...PROP_BRUSH,
          mix: () => (prop && opts.template ? [{ value: opts.template, share: 1 }] : []),
          adjusts: () => []
        } as never}
        {...props}
        held={prop ? <HeldProp prop={prop} scale={opts.scale} rotation={opts.rotation} flip={opts.flip} pivot={pivot} /> : undefined}
        place={(at) => {
          if (!ctx.canPlaceEntrances) {
            toast.info('Place unavailable', 'Show Places and unlock Places and Props.')
            return
          }
          if (!prop || !opts.template) {
            toast.info('Pick entrance artwork', 'Choose a building or marker sprite in the Place slate.')
            return
          }
          const existing = opts.targetMode === 'existing'
          const trimmedName = existing ? (opts.placeKey ? placeName(ctx.places, opts.placeKey) : '') : opts.placeName.trim()
          const key = existing ? (opts.placeKey ?? '') : (opts.placeKey || recordKey(trimmedName))
          if (!key || !trimmedName) {
            toast.info('Name this Place first', existing ? 'Pick an unbound Place in the Place slate.' : 'Enter a Place name in the Place slate.')
            return
          }
          if (!existing && Object.hasOwn(ctx.places, key)) {
            toast.info('Place already exists', 'Choose a unique Place name or switch to Unbound.')
            return
          }
          if (ctx.boundPlaces.has(key)) {
            toast.info('Already placed', 'This Place already has an entrance object on a map.')
            return
          }
          const parent = opts.parent !== null ? opts.parent : ctx.inside
          void ctx
            .placeEntranceObject(
              { key, name: trimmedName, parent, existing },
              { prop, template: opts.template, at, scale: opts.scale, rotation: opts.rotation, flip: opts.flip, pivot }
            )
            .then(() => {
              setOpts({ placeKey: null, placeName: '' })
            })
            .catch(failed('Could not place entrance'))
        }}
      />
    )
  }

  override options(props: Props) {
    return <PlaceSlateBody {...props} />
  }

  override status({ ctx, opts }: Props) {
    const prop = resolveProp(ctx, opts.template)
    const targetLabel =
      opts.targetMode === 'existing'
        ? opts.placeKey
          ? placeName(ctx.places, opts.placeKey)
          : ''
        : opts.placeName.trim()
    const summary = [targetLabel, prop?.name].filter(Boolean).join(' · ')
    return <BrushStatus holding={summary} what="a Place name and entrance sprite" />
  }

  override palette({ ctx }: Props): ToolPaletteSection {
    return {
      category: { id: 'regions', label: 'Regions', icon: <Layers />, count: Object.keys(ctx.places).length, subFilters: ['Tools', 'Places'] },
      order: 30,
      items: [
        {
          id: 'place-new',
          label: 'New Place',
          subFilter: 'Tools',
          badge: 'PLACE',
          description: 'Name a Place, pick its artwork, and stamp its entrance on the Atlas.',
          art: <MapPin className="h-7 w-7 text-accent" />,
          onPick: () => ctx.pickTool(this.id, { targetMode: 'new', placeKey: null, placeName: '', parent: ctx.inside })
        },
        ...Object.entries(ctx.places).map(([key, rec]) => {
          const bound = ctx.boundPlaces.has(key)
          return {
            id: `p-${key}`,
            label: String(rec?.Name || key),
            subFilter: 'Places',
            badge: bound ? 'MAPPED' : 'UNBOUND',
            description: bound ? 'Locate this Place and edit its entrances.' : 'Pick artwork and place this unbound Place on the map.',
            active: ctx.selectedPlace === key,
            art: <MapPin className="h-6 w-6 text-accent" />,
            onPick: () => {
              if (bound) ctx.selectPlace(key)
              else ctx.pickTool(this.id, { targetMode: 'existing', placeKey: key, placeName: String(rec?.Name || key), parent: ctx.inside })
            }
          }
        })
      ]
    }
  }
}

registerCanvasTool(new PlaceTool())
