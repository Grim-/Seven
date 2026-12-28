import { componentClass, pieceName, verbLabel, type Component, type GameEntity } from './core'
import { isProvidesViews } from './interfaces/ProvidesViews'
import { allEntityTags } from './components/Tags'

/** What the world knows about a thing beyond its own pieces: what sort of thing it is, where it is, who owns it. */
export interface ThingFacts {
  /** What sort of thing, such as "map object" or "held item". */
  sort: string
  description?: string
  place?: string
  /** The owning faction's name, and how it stands toward whoever is talking to the thing. */
  owner?: { name: string; towardSpeaker: string | null }
}

/** One line per piece: its name, its live state, what it is for, its diegetic views, and the acts it can do right now. */
export function pieceLines(entity: GameEntity): string[] {
  return entity.comps.map((c: Component) => {
    const rows = c.tooltipRows().map((r) => `${r.label}: ${r.value}`)
    const acts = c.acts().filter((a) => a.available).map((a) => a.id)
    const views = isProvidesViews(c) ? c.views().map((v) => `${verbLabel({ id: v.id, label: v.label, rank: v.rank }, entity.name)} (${v.description})`) : []
    const about = componentClass(c.type)?.DESCRIPTION ?? ''
    return `${pieceName(c.type)}${rows.length ? ` (${rows.join('; ')})` : ''}${about ? ` — ${about}` : ''}${views.length ? ` Views: ${views.join('; ')}.` : ''}${acts.length ? ` Acts: ${acts.join(', ')}.` : ''}`
  })
}

/** "What you are": everything an agent voicing this thing is told about it, built from the thing alone. */
export function whatYouAre(entity: GameEntity, facts: ThingFacts): string {
  const tags = allEntityTags(entity)
  const desc = facts.description || entity.description
  const ownViews = entity.ownViews().map((v) => `${verbLabel({ id: v.id, label: v.label, rank: v.rank }, entity.name)} (${v.description})`)
  const owner = facts.owner ? `${facts.owner.name}${facts.owner.towardSpeaker ? ` (${facts.owner.towardSpeaker} to whoever is talking to you)` : ''}` : ''
  return [
    `You are ${facts.sort} "${entity.name}"${desc ? ` — ${desc}` : ''}`,
    ...(facts.place ? [`Where: ${facts.place}`] : []),
    ...(owner ? [`Owned by: ${owner}`] : []),
    ...(tags.length ? [`Tags: ${tags.join(', ')}`] : []),
    ...(ownViews.length ? [`Views: ${ownViews.join('; ')}`] : []),
    'Pieces:',
    ...pieceLines(entity).map((l) => `  ${l}`)
  ].join('\n')
}
