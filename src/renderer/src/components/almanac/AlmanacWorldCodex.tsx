import { useMemo, useState, type ReactNode } from 'react'
import type { Almanac, AlmanacWorldSnapshot } from '@shared/almanac'
import type { WorldMeta } from '@shared/world'
import {
  Archive,
  BookOpen,
  Calendar,
  Compass,
  Flag,
  MapPin,
  MessageSquare,
  RefreshCw,
  Shield,
  Users
} from 'lucide-react'
import { cn } from '../../lib/cn'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { Button, EmptyState, Eyebrow, ShellTabs, StatusBadge, type ShellTab } from '../ui'
import { AssetMedia } from '../pictures/AssetMedia'
import { WorldMapView } from '../maps/WorldMapView'
import { useAtlasMaps } from '../maps/useMap'
import type { AtlasTarget } from '../worlds/AtlasInspector'
import { WorldBoard } from '../worlds/Board'
import { WorldCastStage } from '../worlds/cast/WorldCastStage'
import { WorldFactions } from '../worlds/WorldFactions'
import { WorldKnowledgeList } from '../worlds/WorldKnowledgeList'
import { WorldPartyScreen } from '../worlds/WorldPartyScreen'
import { WorldEventsPlayView } from '../worldEvents/WorldEventsPlayView'

type CodexTabId = 'atlas' | 'cast' | 'party' | 'factions' | 'lore' | 'events' | 'board'

export interface AlmanacWorldCodexProps {
  almanac: Almanac
  world: WorldMeta | null
  onOpenWorldStudio?: () => void
  onRefreshSnapshot?: () => void
  snapshotting?: boolean
}

function ArchivedBanner({
  snapshot,
  worldDeleted,
  worldId
}: {
  snapshot?: AlmanacWorldSnapshot
  worldDeleted: boolean
  worldId: string | null
}) {
  const dateLabel = snapshot?.capturedAt ? new Date(snapshot.capturedAt).toLocaleDateString() : null
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/40 tone-well-50 px-4 py-2 text-xs text-dim">
      <div className="flex items-center gap-2">
        <Archive className="h-3.5 w-3.5 text-accent" />
        <span className="font-ui text-ink">
          {worldDeleted
            ? `Archived World${snapshot?.worldName ? `: ${snapshot.worldName}` : worldId ? `: ${worldId}` : ''}`
            : snapshot?.worldName
              ? `Saved World Snapshot: ${snapshot.worldName}`
              : 'No Live World Bound'}
        </span>
        {dateLabel && <span className="text-faint">· Frozen {dateLabel}</span>}
      </div>
      <StatusBadge tone="warn">Archived</StatusBadge>
    </div>
  )
}

function ArchivedCodexGrid({ children, emptyTitle, emptyBody, count }: { children: ReactNode; emptyTitle: string; emptyBody: string; count: number }) {
  if (!count) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <EmptyState title={emptyTitle}>{emptyBody}</EmptyState>
      </div>
    )
  }
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">{children}</div>
    </div>
  )
}

function LiveWorldAtlas({ world }: { world: WorldMeta }) {
  const atlas = useAtlasMaps(world.id)
  const mapUses = atlas?.uses ?? []
  const [shownMapId, setShownMapId] = useState<string | null>(null)
  const [route, setRoute] = useState<{ map: string; inside: string | null; target: AtlasTarget | null } | null>(null)

  const activeMapId = useMemo(() => {
    if (shownMapId && mapUses.some((u) => u.map === shownMapId)) return shownMapId
    const primary = world.launch?.startingMap
    if (primary && mapUses.some((u) => u.map === primary)) return primary
    return mapUses[0]?.map ?? null
  }, [shownMapId, mapUses, world.launch?.startingMap])

  if (!atlas) {
    return <div role="status" className="p-4 text-xs text-dim">Loading world atlas…</div>
  }
  if (!activeMapId) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <EmptyState title="No Maps Attached to This World">
          Attach a map in World Studio to browse locations, regions, and live NPC positions here.
        </EmptyState>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {mapUses.length > 1 && (
        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line/40 tone-panel-40 px-3 py-1.5">
          <Eyebrow className="mr-1">Maps</Eyebrow>
          {mapUses.map((u) => {
            const label = u.instance?.name ?? u.map
            const active = u.map === activeMapId
            return (
              <button
                key={u.map}
                type="button"
                onClick={() => {
                  setShownMapId(u.map)
                  setRoute(null)
                }}
                className={cn(
                  'cursor-pointer border px-2 py-0.5 font-ui text-[11px] transition-colors',
                  active ? 'border-accent/60 bg-accent/15 text-ink' : 'border-line/40 tone-well-50 text-dim hover:text-ink'
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      )}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <WorldMapView
          atlas={atlas}
          key={`${world.id}/${activeMapId}/player`}
          world={world.id}
          mapId={activeMapId}
          mode="player"
          initialTarget={route?.map === activeMapId ? route.target : null}
          inside={route?.map === activeMapId ? route.inside : null}
          onMap={(map, inside, target) => {
            setRoute({ map, inside, target })
            setShownMapId(map)
          }}
        />
      </div>
    </div>
  )
}

function LiveWorldCodex({
  world,
  onOpenWorldStudio,
  onRefreshSnapshot,
  snapshotting
}: {
  world: WorldMeta
  onOpenWorldStudio?: () => void
  onRefreshSnapshot?: () => void
  snapshotting?: boolean
}) {
  const [tab, setTab] = useState<CodexTabId>('atlas')
  const factions = useLive(() => engine('factions.list'), 'factions.changed') ?? []
  const worldFactions = useMemo(() => factions.filter((f) => f.worldId === world.id), [factions, world.id])

  const tabs: (ShellTab<CodexTabId> & { render: () => ReactNode })[] = [
    {
      value: 'atlas',
      label: 'Atlas',
      icon: <Compass />,
      render: () => <LiveWorldAtlas world={world} />
    },
    {
      value: 'cast',
      label: 'Cast',
      icon: <Users />,
      render: () => (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-bg">
          <WorldCastStage key={`${world.id}:codex`} world={world} mode="player" />
        </div>
      )
    },
    {
      value: 'party',
      label: 'Party',
      icon: <Shield />,
      render: () => <WorldPartyScreen key={world.id} world={world} />
    },
    {
      value: 'factions',
      label: 'Factions',
      icon: <Flag />,
      count: worldFactions.length || undefined,
      render: () => <WorldFactions key={`${world.id}:codex`} world={world} mode="player" />
    },
    {
      value: 'lore',
      label: 'Lore',
      icon: <BookOpen />,
      render: () => <WorldKnowledgeList key={`${world.id}:codex`} world={world} mode="player" />
    },
    {
      value: 'events',
      label: 'Events',
      icon: <Calendar />,
      render: () => (
        <WorldEventsPlayView
          key={world.id}
          world={world}
          onSwitchToEditor={onOpenWorldStudio}
        />
      )
    },
    {
      value: 'board',
      label: 'Board',
      icon: <MessageSquare />,
      count: world.posts || undefined,
      render: () => <WorldBoard key={world.id} worldId={world.id} mode="player" />
    }
  ]

  const current = tabs.find((t) => t.value === tab) ?? tabs[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 border-b border-line/40 tone-panel-30 px-4 pt-1.5">
        <ShellTabs<CodexTabId> value={tab} onChange={setTab} options={tabs}>
          {onRefreshSnapshot && (
            <Button
              size="sm"
              variant="ghost"
              icon={<RefreshCw className={cn(snapshotting && 'animate-spin')} />}
              disabled={snapshotting}
              title="Freeze a fresh World Codex snapshot into this Almanac"
              onClick={onRefreshSnapshot}
            >
              Snapshot
            </Button>
          )}
          {onOpenWorldStudio && (
            <Button size="sm" variant="ghost" onClick={onOpenWorldStudio}>
              World Studio
            </Button>
          )}
        </ShellTabs>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{current.render()}</div>
    </div>
  )
}

function ArchivedWorldCodex({ almanac }: { almanac: Almanac }) {
  const [tab, setTab] = useState<CodexTabId>('atlas')
  const snap = almanac.snapshot
  const worldDeleted = Boolean(almanac.worldId)

  if (!snap) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ArchivedBanner worldDeleted={worldDeleted} worldId={almanac.worldId} />
        <div className="flex min-h-0 flex-1 items-center justify-center p-6">
          <EmptyState title={worldDeleted ? 'World No Longer Exists' : 'Bind a World to Explore Its Codex'}>
            {worldDeleted
              ? 'This Almanac was recorded before World Codex snapshots were captured. Its Chronicle, Broadsheet, and Story Threads remain fully readable in the Chronicle tab.'
              : 'Bind a Game World from the Almanac header to explore its live Atlas, Cast, Party, Factions, Lore, and Events here.'}
          </EmptyState>
        </div>
      </div>
    )
  }

  const tabs: (ShellTab<CodexTabId> & { render: () => ReactNode })[] = [
    {
      value: 'atlas',
      label: 'Places',
      icon: <MapPin />,
      count: snap.places.length || undefined,
      render: () => (
        <ArchivedCodexGrid
          count={snap.places.length}
          emptyTitle="No Places in Snapshot"
          emptyBody="No places were recorded when this World snapshot was frozen."
        >
          {snap.places.map((p) => (
            <div key={p.key} className="flex flex-col gap-1 border border-line/50 tone-panel-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-ui text-xs font-semibold text-ink">{p.name}</span>
                {p.region && <span className="font-label text-[10px] text-accent">{p.region}</span>}
              </div>
              {p.summary && <p className="text-xs leading-relaxed text-dim">{p.summary}</p>}
            </div>
          ))}
        </ArchivedCodexGrid>
      )
    },
    {
      value: 'cast',
      label: 'Cast',
      icon: <Users />,
      count: snap.cast.length || undefined,
      render: () => (
        <ArchivedCodexGrid
          count={snap.cast.length}
          emptyTitle="No Cast in Snapshot"
          emptyBody="No NPCs were recorded when this World snapshot was frozen."
        >
          {snap.cast.map((c) => (
            <div key={c.id} className="flex gap-3 border border-line/50 tone-panel-50 p-3">
              {c.portrait && (
                <div className="h-12 w-12 shrink-0 overflow-hidden border border-line/40 tone-well-60">
                  <AssetMedia id={c.portrait} className="h-full w-full object-cover" />
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="truncate font-ui text-xs font-semibold text-ink">{c.name}</span>
                {c.role && <span className="truncate text-[11px] text-accent">{c.role}</span>}
                {c.lastWhere && (
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-faint">
                    <MapPin className="h-2.5 w-2.5" />
                    {c.lastWhere}
                  </span>
                )}
                {c.summary && <p className="mt-1 line-clamp-3 text-[11px] text-dim">{c.summary}</p>}
              </div>
            </div>
          ))}
        </ArchivedCodexGrid>
      )
    },
    {
      value: 'party',
      label: 'Party',
      icon: <Shield />,
      count: snap.party.length || undefined,
      render: () => (
        <ArchivedCodexGrid
          count={snap.party.length}
          emptyTitle="No Party in Snapshot"
          emptyBody="No party members were active when this snapshot was frozen."
        >
          {snap.party.map((m) => (
            <div key={m.id} className="flex items-center gap-3 border border-line/50 tone-panel-50 p-3">
              {m.portrait && (
                <div className="h-11 w-11 shrink-0 overflow-hidden border border-line/40 tone-well-60">
                  <AssetMedia id={m.portrait} className="h-full w-full object-cover" />
                </div>
              )}
              <div className="min-w-0">
                <div className="truncate font-ui text-xs font-semibold text-ink">{m.name}</div>
                {m.role && <div className="truncate text-[11px] text-dim">{m.role}</div>}
              </div>
            </div>
          ))}
        </ArchivedCodexGrid>
      )
    },
    {
      value: 'factions',
      label: 'Factions',
      icon: <Flag />,
      count: snap.factions.length || undefined,
      render: () => (
        <ArchivedCodexGrid
          count={snap.factions.length}
          emptyTitle="No Factions in Snapshot"
          emptyBody="No factions were recorded when this snapshot was frozen."
        >
          {snap.factions.map((f) => (
            <div key={f.id} className="flex flex-col gap-1 border border-line/50 tone-panel-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-ui text-xs font-semibold text-ink">{f.name}</span>
                <div className="flex items-center gap-1.5">
                  {f.stance && <StatusBadge tone="idle">{f.stance}</StatusBadge>}
                  {typeof f.power === 'number' && <span className="font-data text-[10px] text-dim">PWR {f.power}</span>}
                </div>
              </div>
              {f.summary && <p className="text-xs leading-relaxed text-dim">{f.summary}</p>}
            </div>
          ))}
        </ArchivedCodexGrid>
      )
    },
    {
      value: 'lore',
      label: 'Lore',
      icon: <BookOpen />,
      count: snap.lore.length || undefined,
      render: () => (
        <ArchivedCodexGrid
          count={snap.lore.length}
          emptyTitle="No Lore in Snapshot"
          emptyBody="No world knowledge entries were recorded when this snapshot was frozen."
        >
          {snap.lore.map((l) => (
            <div key={l.id} className="flex flex-col gap-1.5 border border-line/50 tone-panel-50 p-3">
              <span className="font-ui text-xs font-semibold text-ink">{l.title}</span>
              {l.summary && <p className="text-xs leading-relaxed text-dim">{l.summary}</p>}
              {l.tags && l.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {l.tags.map((t) => (
                    <span key={t} className="border border-line/40 tone-well-60 px-1.5 py-0.5 font-label text-[10px] text-faint">
                      #{t}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </ArchivedCodexGrid>
      )
    },
    {
      value: 'events',
      label: 'Events',
      icon: <Calendar />,
      count: snap.events.length || undefined,
      render: () => (
        <ArchivedCodexGrid
          count={snap.events.length}
          emptyTitle="No Events in Snapshot"
          emptyBody="No world events were recorded when this snapshot was frozen."
        >
          {snap.events.map((ev) => (
            <div key={ev.id} className="flex flex-col gap-1 border border-line/50 tone-panel-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-ui text-xs font-semibold text-ink">{ev.title}</span>
                <StatusBadge tone={ev.status === 'resolved' ? 'ok' : ev.status === 'active' ? 'warn' : 'idle'}>
                  {ev.status}
                </StatusBadge>
              </div>
              {ev.where && <span className="text-[11px] text-accent">{ev.where}</span>}
              {ev.summary && <p className="text-xs leading-relaxed text-dim">{ev.summary}</p>}
            </div>
          ))}
        </ArchivedCodexGrid>
      )
    }
  ]

  const current = tabs.find((t) => t.value === tab) ?? tabs[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <ArchivedBanner snapshot={snap} worldDeleted={worldDeleted} worldId={almanac.worldId} />
      <div className="shrink-0 border-b border-line/40 tone-panel-30 px-4 pt-1.5">
        <ShellTabs<CodexTabId> value={tab} onChange={setTab} options={tabs} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{current.render()}</div>
    </div>
  )
}

export function AlmanacWorldCodex({
  almanac,
  world,
  onOpenWorldStudio,
  onRefreshSnapshot,
  snapshotting
}: AlmanacWorldCodexProps) {
  if (world) {
    return (
      <LiveWorldCodex
        world={world}
        onOpenWorldStudio={onOpenWorldStudio}
        onRefreshSnapshot={onRefreshSnapshot}
        snapshotting={snapshotting}
      />
    )
  }
  return <ArchivedWorldCodex almanac={almanac} />
}
