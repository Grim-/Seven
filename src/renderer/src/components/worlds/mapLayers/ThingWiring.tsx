import { ArrowLeft, ArrowRight, Boxes, Cable, X } from 'lucide-react'
import type { ComponentDef } from '@shared/game/core'
import { outputs, wireLabel } from './WireCard'
import { ALL_SIGNALS, wireActKind } from '@shared/game/wireActs'
import type { Wire } from '@shared/maps'
import { Button } from '../../ui'
import { EntityPieces } from '../../game/EntityPieces'
import { LinkEventsProvider } from '../../game/linkEvents'
import type { InspectorTab } from '../../maps/InspectorShell'

interface Props {
  thing: string
  links: Wire[]
  name: (key: string) => string
  piecesOf: (key: string) => ComponentDef[]
  comps: ComponentDef[]
  onComps: (next: ComponentDef[]) => void
  onStartLink: () => void
  onEdit: (wire: Wire) => void
  onUnlink: (id: string) => void
}

function LinkRow({ dir, label, onEdit, onUnlink }: {
  dir: 'out' | 'in'
  label: string
  onEdit: () => void
  onUnlink: () => void
}) {
  const Arrow = dir === 'out' ? ArrowRight : ArrowLeft
  return (
    <div className="flex items-center gap-1.5 border border-line/40 tone-panel-40 px-2 py-1 text-[11.5px]">
      <Arrow className="h-3 w-3 shrink-0 text-accent" />
      <button type="button" title={label} className="min-w-0 flex-1 truncate text-left text-ink hover:text-accent" onClick={onEdit}>{label}</button>
      <button type="button" onClick={onUnlink} title="Remove link" className="p-0.5 text-faint hover:text-alert">
        <X className="h-3 w-3" />
      </button>
    </div>
  )
}

export interface ThingLinksProps {
  thing: string
  links: Wire[]
  name: (key: string) => string
  piecesOf: (key: string) => ComponentDef[]
  onStartLink: () => void
  onEdit: (wire: Wire) => void
  onUnlink: (id: string) => void
}

export function incomingWireEvents(thing: string, links: readonly Wire[], piecesOf: (key: string) => ComponentDef[]): string[] {
  const into = links.filter((l) => l.to === thing)
  return [
    ...new Set(
      into.flatMap((l) => {
        const source = l.signal === ALL_SIGNALS ? outputs(piecesOf(l.from)).map((s) => s.signal) : [l.signal]
        return wireActKind(l.act.type)?.accepts?.(l.act, source) ?? []
      })
    )
  ]
}

export function ThingLinksList({ thing, links, name, piecesOf, onStartLink, onEdit, onUnlink }: ThingLinksProps) {
  const out = links.filter((l) => l.from === thing)
  const into = links.filter((l) => l.to === thing)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-[10px] font-bold caps-10 text-dim">
          Signal links {out.length + into.length > 0 ? `(${out.length + into.length})` : ''}
        </span>
        <Button size="sm" variant="secondary" icon={<Cable className="h-3 w-3 text-accent" />} onClick={onStartLink}>
          Link to…
        </Button>
      </div>
      {out.map((l) => (
        <LinkRow key={l.id} dir="out" label={wireLabel(l, name, piecesOf)} onEdit={() => onEdit(l)} onUnlink={() => onUnlink(l.id)} />
      ))}
      {into.map((l) => (
        <LinkRow key={l.id} dir="in" label={wireLabel(l, name, piecesOf)} onEdit={() => onEdit(l)} onUnlink={() => onUnlink(l.id)} />
      ))}
      {!out.length && !into.length && <span className="text-[11px] text-faint">No signal wires connected.</span>}
    </div>
  )
}

export function wiringTabs({ thing, links, name, piecesOf, comps, onComps, onStartLink, onEdit, onUnlink }: Props): InspectorTab[] {
  const out = links.filter((l) => l.from === thing)
  const into = links.filter((l) => l.to === thing)
  const incoming = incomingWireEvents(thing, links, piecesOf)
  return [
    {
      id: 'links',
      label: 'Links',
      icon: <Cable />,
      count: out.length + into.length || undefined,
      body: <ThingLinksList thing={thing} links={links} name={name} piecesOf={piecesOf} onStartLink={onStartLink} onEdit={onEdit} onUnlink={onUnlink} />
    },
    {
      id: 'pieces',
      label: 'Pieces',
      icon: <Boxes />,
      count: comps.length || undefined,
      body: (
        <LinkEventsProvider events={incoming}>
          <EntityPieces value={comps} studioButton={false} onChange={onComps} />
        </LinkEventsProvider>
      )
    }
  ]
}
