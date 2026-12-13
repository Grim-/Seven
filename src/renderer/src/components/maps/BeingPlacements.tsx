import { InteractionPoints } from '../game/InteractionPoints'
import { useMemo, useState } from 'react'
import { Vessel } from '@shared/game/components'
import { createComponents, type ComponentDef } from '@shared/game/core'
import { BEING_TEMPLATES, CHARACTER_TEMPLATES } from '@shared/game/templateKinds'
import { placedBeings, type BeingPlacement, type MapData, type WorldMapUse } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { useGameDefs } from '../game/useGameDefs'
import { BrowsePick, Button, Modal, openMenu, type MenuItem } from '../ui'
import type { MapToken, TokenHandlers } from './TokenLayer'

type Patch = Pick<WorldMapUse, 'beingPlacements' | 'excludedBeings'>

export function useBeingPlacements(map: MapData, use: WorldMapUse | undefined, apply: (patch: Patch) => void) {
  const { list, failed } = useGameDefs(BEING_TEMPLATES)
  const characters = useGameDefs(CHARACTER_TEMPLATES)
  const [draft, edit] = useState<BeingPlacement | null>(null)
  const entries = placedBeings(map, use)
  const local = (use ?? map).beingPlacements ?? []
  const selected = list?.find(d => d.id === draft?.template)
  const roles = useMemo(() => {
    const defs = selected?.values.components
    if (!Array.isArray(defs)) return []
    return createComponents(defs as ComponentDef[]).find((c): c is Vessel => c instanceof Vessel)?.crew ?? []
  }, [selected])
  const crew = roles.map((role, index) => draft?.crew[index] ?? role.member)
  const commit = (entry: BeingPlacement) => {
    apply({ beingPlacements: [...local.filter(p => p.id !== entry.id), entry] })
    edit(null)
  }
  const menu = (at: Point): MenuItem => ({
    label: 'Place Being…',
    onSelect: () => edit({ id: crypto.randomUUID(), template: '', at, crew: [] })
  })
  const tokens = entries.map((p): MapToken => {
    const def = list?.find(d => d.id === p.template)
    return {
      at: p.at, being: p.id,
      visitor: {
        token: p.id, sheet: p.id, name: def?.name ?? p.template, source: 'being',
        image: String(def?.values.image || '') || null, line: def?.notes ?? '',
        agent: null, dnd: null, hp: null
      }
    }
  })
  const handlers = (other: TokenHandlers = {}): TokenHandlers => ({
    ...other,
    onPick(token, event) {
      const entry = entries.find(p => p.id === token.visitor.token)
      if (entry) edit(entry)
      else other.onPick?.(token, event)
    },
    onMove(id, at) {
      const entry = entries.find(p => p.id === id)
      if (entry) commit({ ...entry, at })
      else other.onMove?.(id, at)
    },
    onMenu(token, event) {
      const entry = entries.find(p => p.id === token.visitor.token)
      if (!entry) return other.onMenu?.(token, event)
      const inherited = use && map.beingPlacements?.some(p => p.id === entry.id)
      const rest = local.filter(p => p.id !== entry.id)
      openMenu(event, token.visitor.name, [
        { label: 'Edit placement…', onSelect: () => edit(entry) },
        ...(inherited && rest.length !== local.length ? [{
          label: 'Reset to blueprint', onSelect: () => apply({ beingPlacements: rest })
        }] : []),
        { label: inherited ? 'Exclude from this world' : 'Remove placement', danger: true, onSelect: () => apply({
          beingPlacements: rest,
          ...(inherited ? { excludedBeings: [...(use?.excludedBeings ?? []), entry.id] } : {})
        }) }
      ])
    }
  })
  const dialog = draft && <Modal open title="Being placement" onClose={() => edit(null)}
    footer={<>
      <Button variant="ghost" onClick={() => edit(null)}>Cancel</Button>
      <Button variant="primary" disabled={!selected || crew.some(key => !characters.list?.some(c => c.id === key))}
        onClick={() => commit({ ...draft, crew })}>Save placement</Button>
    </>}>
    <div className="flex flex-col gap-3">
      <p className="text-[12px] text-dim">{use ? 'This world only' : 'Reusable map blueprint'} · {map.name} · {Math.round(draft.at.x)}, {Math.round(draft.at.y)}</p>
      <BrowsePick
        value={draft.template || null}
        placeholder="Choose Being template…"
        options={(list ?? []).map((d) => ({ value: d.id, label: d.name, group: 'Being Templates' }))}
        onChange={(template) => edit({ ...draft, template: template ?? '', crew: [] })}
      />
      {failed && <p className="text-alert">Could not load Being templates.</p>}
      {!list?.length && <p className="text-dim">Create a Being template in Data first.</p>}
      {selected?.notes && <p className="text-dim">{selected.notes}</p>}
      <InteractionPoints value={draft.interactionPoints}
        sources={Array.isArray(selected?.values.components) ? selected.values.components : []}
        onChange={interactionPoints => edit({ ...draft, interactionPoints })} />
      {roles.map((role, index) => (
        <div className="flex items-center gap-2 text-ink" key={role.uid}>
          <span className="w-32 shrink-0 truncate">{role.duty || 'Crew ' + (index + 1)}</span>
          <div className="min-w-0 flex-1">
            <BrowsePick
              value={crew[index] || null}
              placeholder="Choose character…"
              options={(characters.list ?? []).map((c) => ({ value: c.id, label: c.name, group: 'Characters' }))}
              onChange={(member) => edit({ ...draft, crew: crew.map((key, i) => (i === index ? (member ?? '') : key)) })}
            />
          </div>
        </div>
      ))}
    </div>
  </Modal>
  const restore: MenuItem[] = (use?.excludedBeings ?? []).flatMap(id => {
    const entry = map.beingPlacements?.find(p => p.id === id)
    if (!entry) return []
    return [{ label: 'Restore ' + (list?.find(d => d.id === entry.template)?.name ?? entry.template),
      onSelect: () => apply({ excludedBeings: use?.excludedBeings?.filter(key => key !== id) }) }]
  })
  return { tokens, handlers, dialog, menu, restore }
}
