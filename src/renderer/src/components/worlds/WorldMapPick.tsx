import { useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronDown, ExternalLink, Map as MapIcon, Plus, X } from 'lucide-react'
import type { WorldMapOutline } from '@shared/mapLayers'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { openEntry } from '../../lib/library'
import { useBusy } from '../../lib/useBusy'
import { useLive } from '../../lib/useLive'
import { useWorldScope } from '../game/worldScope'
import { MapPicture, MapThumb } from '../maps/MapSurfaces'
import { useHeldMap, useWorldMapOutlines } from '../maps/useMap'
import { Button, Popover, openMenu, type MenuItem } from '../ui'
import { FloatLayer } from '../ui/FloatLayer'
import { SearchBar } from '../ui/SearchBar'

/** A picture of one of a world's own maps. */
export function WorldMapThumb({ world, outline }: { world: string; outline: WorldMapOutline }) {
  const held = useHeldMap(world, outline)
  return held && <MapPicture map={outline.use.instance} held={held} />
}

function MapTile({ name, note, picture, current = false, disabled = false, onPick, menu }: { name: string; note?: string; picture: ReactNode; current?: boolean; disabled?: boolean; onPick?: () => void; menu?: MenuItem[] }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPick}
      onContextMenu={menu && ((e) => openMenu(e, name, menu))}
      title={note ? `${name} · ${note}` : name}
      className={cn(
        'group flex min-w-0 flex-col overflow-hidden border text-left transition-colors',
        current ? 'border-accent bg-accent/15' : 'border-line/50 tone-well-70',
        onPick && !disabled && 'cursor-pointer hover:border-accent',
        disabled && 'opacity-50'
      )}
    >
      <span className="block h-20 w-full overflow-hidden border-b border-line/40 bg-bg">{picture}</span>
      <span className="flex min-w-0 items-baseline gap-1.5 px-2 py-1">
        <span className="truncate font-ui text-[11.5px] font-semibold text-ink">{name}</span>
        {note && <span className="ml-auto truncate font-data text-[9.5px] text-faint">{note}</span>}
      </span>
    </button>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h4 className="type-label text-accent-soft">{title}</h4>
      <div className="grid grid-cols-2 gap-1.5">{children}</div>
    </section>
  )
}

/**
 * Maps to choose from, as pictures. In a world: the maps it has, and any map from Map Studio, which gives the world its own
 * copy (with a copy of each map it leads to, shown before they are added). Without a world: the maps in Map Studio.
 */
export function MapChoices({ world, value = '', copies = true, onPick }: { world: string | null; value?: string; copies?: boolean; onPick: (map: string) => void }) {
  const [query, setQuery] = useState('')
  const [bringing, setBringing] = useState<{ id: string; name: string }[] | null>(null)
  const [busy, run] = useBusy()
  const atlas = useWorldMapOutlines(world)
  const studio = useLive(() => engine('maps.list'), 'maps.changed', [])
  const matches = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase())
  const own = copies ? (atlas?.outlines ?? []).filter((o) => matches(o.use.instance.name)) : []
  const made = (studio ?? []).filter((m) => matches(m.name))
  const nameOf = (id: string) => studio?.find((m) => m.id === id)?.name

  const add = (template: string) =>
    run(async () => {
      // Null when it was stopped: nothing was added, so there is nothing to pick.
      const map = await engine('worlds.addMap', { id: world!, template })
      if (map) onPick(map)
      else setBringing(null)
    }, 'Could not add the map')
  const choose = (id: string) => {
    if (!world) return onPick(id)
    void run(async () => {
      const brought = await engine('maps.brings', { id })
      if (brought.length > 1) setBringing(brought)
      else await add(id)
    }, 'Could not read the map')
  }

  if (bringing) {
    return (
      <div className="flex w-96 max-w-full flex-col gap-2 p-2.5">
        <Section title={`${bringing[0].name} leads to ${bringing.length - 1 === 1 ? 'another map' : `${bringing.length - 1} other maps`}, added with it`}>
          {bringing.map((m) => (
            <MapTile key={m.id} name={m.name} picture={<MapThumb id={m.id} />} />
          ))}
        </Section>
        <div className="flex justify-end gap-1.5">
          <Button size="sm" variant="ghost" icon={<ArrowLeft />} disabled={busy} onClick={() => setBringing(null)}>
            Back
          </Button>
          <Button size="sm" variant="primary" icon={<Plus />} disabled={busy} onClick={() => void add(bringing[0].id)}>
            Add {bringing.length} maps
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-96 max-w-full flex-col gap-2.5 p-2.5">
      <SearchBar value={query} onChange={setQuery} placeholder="Search maps" />
      <div className="flex max-h-96 flex-col gap-3 overflow-y-auto pr-0.5">
        {own.length > 0 && (
          <Section title="In this world">
            {own.map((o) => {
              const { map, template, instance } = o.use
              const from = nameOf(template)
              return (
                <MapTile
                  key={map}
                  name={instance.name}
                  note={from && from !== instance.name ? `from ${from}` : undefined}
                  current={map === value}
                  disabled={busy}
                  picture={<WorldMapThumb world={world!} outline={o} />}
                  onPick={() => onPick(map)}
                  menu={[{ label: 'Choose', icon: <MapIcon />, onSelect: () => onPick(map) }]}
                />
              )
            })}
          </Section>
        )}
        {made.length > 0 && (
          <Section title={world ? 'Add from Map Studio' : 'Map Studio'}>
            {made.map((m) => (
              <MapTile
                key={m.id}
                name={m.name}
                current={!world && m.id === value}
                disabled={busy}
                picture={<MapThumb id={m.id} />}
                onPick={() => choose(m.id)}
                menu={[
                  { label: world ? 'Add to this world' : 'Choose', icon: world ? <Plus /> : <MapIcon />, onSelect: () => choose(m.id) },
                  { label: 'Open in Map Studio', icon: <ExternalLink />, onSelect: () => openEntry('map', m.id) }
                ]}
              />
            ))}
          </Section>
        )}
        {studio && !own.length && !made.length && <p className="py-4 text-center font-ui text-[11.5px] text-faint">{query.trim() ? 'No map matches.' : 'No maps yet. Make one in Map Studio.'}</p>}
      </div>
    </div>
  )
}

/** A button that gives a world its own copy of a Map Studio map; `onAdded` gets the copy's id. */
export function AddMapPopover({ world, trigger, onAdded }: { world: string; trigger: ReactNode; onAdded: (map: string) => void }) {
  return (
    <Popover title="Add a map from Map Studio" trigger={trigger}>
      {(close) => (
        <MapChoices
          world={world}
          copies={false}
          onPick={(map) => {
            onAdded(map)
            close()
          }}
        />
      )}
    </Popover>
  )
}

/** One map: its picture and name; click to choose another. Knows the world it is used in (`world` overrides it; '' is a world not chosen yet). */
export function WorldMapPick({ world: named, value, onChange, placeholder = 'Choose map…', clearable = true, className }: { world?: string; value: string | null | undefined; onChange: (map: string) => void; placeholder?: string; clearable?: boolean; className?: string }) {
  const scoped = useWorldScope()
  const world = named ?? scoped
  const unchosen = world === ''
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const atlas = useWorldMapOutlines(world || null)
  const studio = useLive(() => engine('maps.list'), 'maps.changed', [])
  const own = useMemo(() => atlas?.outlines.find((o) => o.use.map === value), [atlas, value])
  const made = own ? undefined : studio?.find((m) => m.id === value)
  const loaded = studio !== null && (!world || atlas !== null)
  const name = own?.use.instance.name ?? made?.name
  return (
    <div ref={root} className={cn('flex min-w-0 items-center gap-1 border border-line/55 tone-panel-75 p-1', className)}>
      <button
        type="button"
        disabled={unchosen}
        onClick={() => setOpen(!open)}
        title={unchosen ? 'Choose a world first' : 'Choose a map'}
        className={cn('flex min-w-0 flex-1 items-center gap-2 text-left', unchosen ? 'opacity-50' : 'cursor-pointer')}
      >
        <span className="flex h-7 w-10 shrink-0 items-center justify-center overflow-hidden border border-line/45 bg-bg text-dim">
          {own ? <WorldMapThumb world={world!} outline={own} /> : made ? <MapThumb id={made.id} /> : <MapIcon className="h-3.5 w-3.5" />}
        </span>
        <span className={cn('min-w-0 flex-1 truncate font-ui text-[11.5px]', name ? 'font-semibold text-ink' : value && loaded ? 'text-alert' : 'text-faint')}>
          {name ?? (value ? (loaded ? `Missing map · ${value}` : value) : placeholder)}
        </span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-dim" />
      </button>
      {clearable && value && (
        <button type="button" title="Clear" onClick={() => onChange('')} className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center text-dim hover:text-alert">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
      {open && (
        <FloatLayer anchor={root} onClose={() => setOpen(false)} align="start">
          <MapChoices
            world={world || null}
            value={value ?? ''}
            onPick={(map) => {
              onChange(map)
              setOpen(false)
            }}
          />
        </FloatLayer>
      )}
    </div>
  )
}
