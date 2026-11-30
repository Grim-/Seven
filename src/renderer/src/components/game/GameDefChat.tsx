import { defType, splitDefRef } from '@shared/game/defs'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { EntryCard, Facts, Loading } from '../entries/EntryCard'
import type { EntrySurfaceProps } from '../../registries/kinds'

function shown(value: unknown): string {
  if (Array.isArray(value)) return value.length ? value.map((v) => (v && typeof v === 'object' && 'type' in v ? String((v as { type: unknown }).type) : shown(v))).join(', ') : 'none'
  if (value && typeof value === 'object') return Object.entries(value).map(([k, v]) => `${k} ${shown(v)}`).join(', ') || 'none'
  return String(value)
}

function DefCard({ kind, id, short }: { kind: string; id: string; short: boolean }) {
  const ref = splitDefRef(id).id
  const def = useLive(() => engine('game.get', { type: kind, id: ref }), 'game.changed')
  const type = defType(kind)
  if (!def || !type) return <Loading />
  const rows: [string, string][] = Object.entries(type.params)
    .filter(([key]) => def.values[key] !== '' && def.values[key] !== undefined)
    .map(([key, spec]) => [spec.label ?? key, shown(def.values[key])])
  return (
    <EntryCard title={def.name} tag={type.label} aside={<span className="font-ui text-[11px] text-faint">{def.id}</span>}>
      {def.notes && (
        <p className={short ? 'm-0 line-clamp-2 text-[12px] leading-relaxed text-dim' : 'm-0 whitespace-pre-wrap text-[12.5px] leading-relaxed text-ink/85'}>
          {def.notes}
        </p>
      )}
      <Facts rows={short ? rows.slice(0, 4) : rows} />
    </EntryCard>
  )
}

export function GameDefChat({ kind, id }: EntrySurfaceProps) {
  return <DefCard kind={kind} id={id} short={false} />
}

export function GameDefWidget({ kind, id }: EntrySurfaceProps) {
  return <DefCard kind={kind} id={id} short={false} />
}
