import { EventEmitter } from 'node:events'
import fs from 'node:fs'
import path from 'node:path'
import { matchingFactionAuthority } from '@shared/game/components'
import { cleanCouncilDecree, type CouncilDecree, type EnactedDecreeRecord } from '@shared/game/commandTable'
import { toId } from '@shared/ids'
import { gameCatalog } from '../../modules/game/characters'
import { almanacs } from '../almanac/store'
import { factions } from '../factions/store'
import { findSheet, getSheet } from '../library/sheets'
import { ToolError } from '../tools/types'
import { readJson, writeJson } from '../util/fs'
import { noteFailure } from '../util/report'
import { worldEvents } from './events'
import { applyWorldMutations } from './mutations'
import { saveInPlay } from './playLayer'
import { saves } from './saves'
import { WorldError, worlds } from './store'

class DecreeStore extends EventEmitter {
  private file(worldId: string): string {
    return path.join(worlds.folder(worldId), 'decrees.json')
  }

  list(worldId: string, factionId?: string | null): CouncilDecree[] {
    if (!worlds.exists(worldId)) return []
    const fp = this.file(worldId)
    if (!fs.existsSync(fp)) return []
    const raw = readJson<unknown[]>(fp, [])
    if (!Array.isArray(raw)) return []
    const all = raw
      .map((item) => cleanCouncilDecree(item, worldId))
      .filter((d): d is CouncilDecree => d !== null)
      .sort((a, b) => b.updatedAt - a.updatedAt)
    return factionId ? all.filter((d) => !d.factionId || d.factionId === factionId) : all
  }

  save(worldId: string, raw: unknown, previousId?: string | null): CouncilDecree {
    if (!worlds.exists(worldId)) throw new WorldError(`There is no world "${worldId}".`)
    const cleaned = cleanCouncilDecree(raw, worldId, previousId ?? undefined)
    if (!cleaned) throw new ToolError('Invalid decree data.')
    const all = this.list(worldId)
    const next = all.filter((d) => d.id !== cleaned.id && (!previousId || d.id !== previousId))
    const finalDecree: CouncilDecree = { ...cleaned, worldId, updatedAt: Date.now() }
    next.push(finalDecree)
    writeJson(this.file(worldId), next)
    this.emit('changed', worldId)
    return finalDecree
  }

  remove(worldId: string, id: string): boolean {
    if (!worlds.exists(worldId)) return false
    const all = this.list(worldId)
    const next = all.filter((d) => d.id !== id)
    if (next.length === all.length) return false
    writeJson(this.file(worldId), next)
    this.emit('changed', worldId)
    return true
  }
}

export const decrees = new DecreeStore()

/**
 * Signs and enacts a Command Table decree option, verifying earned `faction_authority`,
 * deducting optional faction power cost, executing atomic `WorldMutation[]`s, and
 * recording the decree in `save.enactedDecrees` + Almanac.
 */
export function enactCouncilDecree(req: {
  world: string
  decreeId: string
  optionId: string
  actorSheet: string
  factionId: string
}): { enacted: EnactedDecreeRecord; log: string[]; outcomeNote: string } {
  const { world, decreeId, optionId, actorSheet, factionId } = req
  if (!worlds.exists(world)) throw new WorldError(`There is no world "${world}".`)
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')

  const decree = decrees.list(world).find((d) => d.id === decreeId)
  if (!decree) throw new ToolError(`Decree "${decreeId}" not found.`)
  if (save.enactedDecrees?.[decree.id]) throw new ToolError(`"${decree.title}" has already been enacted.`)

  const option = decree.options.find((o) => o.id === optionId)
  if (!option) throw new ToolError('Selected decree option not found.')

  const resolved = findSheet(actorSheet, world) ?? actorSheet
  const sheet = getSheet(resolved)
  const commanded = factions.find(decree.factionId || factionId, world, 'play')
  if (!commanded) throw new ToolError(`There is no faction "${decree.factionId || factionId}" in this world.`)
  const auth = matchingFactionAuthority(sheet.game, gameCatalog(), commanded, decree.requiredPower ? { requiredPower: decree.requiredPower } : {})
  if (!auth) {
    throw new ToolError('You lack the earned faction authority required to sign this decree.')
  }

  // Optional faction power cost
  if (option.costPower && option.costPower > 0) {
    const fac = factions.find(auth.factionId, world, 'play')
    if (fac?.power === undefined) throw new ToolError(`${fac?.name ?? auth.factionId} has no Power set, so it cannot pay ${option.costPower} Power.`)
    if (fac.power < option.costPower) {
      throw new ToolError(`${fac.name} needs ${option.costPower} Power (currently ${fac.power}).`)
    }
    applyWorldMutations(world, [{ kind: 'shift_faction', factionId: auth.factionId, powerDelta: -option.costPower }], {
      actorSheet: sheet.id
    })
  }

  const mutRes = applyWorldMutations(world, option.mutations, { actorSheet: sheet.id })
  const enacted: EnactedDecreeRecord = {
    choiceId: option.id,
    choiceLabel: option.label,
    enactedAt: save.clock.time,
    enactedBy: sheet.title || sheet.id
  }

  saves.change(save.id, (s) => ({
    ...s,
    enactedDecrees: {
      ...(s.enactedDecrees ?? {}),
      [decree.id]: enacted
    }
  }))

  if (save.almanacId) {
    try {
      almanacs.recordEntry(save.almanacId, {
        kind: 'world',
        title: `Decree: ${decree.title}`,
        summary: `${[auth.title, sheet.title].filter(Boolean).join(' ')} enacted "${option.label}". ${option.outcomeNote || option.summary}`.trim(),
        outcome: option.outcomeNote || option.label,
        secret: mutRes.log.join('\n'),
        where: '',
        who: [`@sheet:${sheet.id}`]
      })
    } catch (err) {
      noteFailure(err, 'almanac', 'Could not record enacted decree to Almanac')
    }
  }

  decrees.emit('changed', world)
  return {
    enacted,
    log: mutRes.log,
    outcomeNote: option.outcomeNote || option.summary || `Enacted "${option.label}".`
  }
}

/**
 * Convenes a Diplomatic Summit Meta-Event between the player's governed Faction
 * (with the player standing as Figurehead!) and a target Faction.
 * Reuses any active diplomatic event between those two factions, or creates a fresh summit event cleanly.
 */
export function conveneDiplomaticSummit(req: {
  world: string
  actorSheet: string
  playerFactionId: string
  targetFactionId: string
  topic?: string
}): { eventId: string } {
  const { world, actorSheet, playerFactionId, targetFactionId } = req
  if (!worlds.exists(world)) throw new WorldError(`There is no world "${world}".`)
  const save = saveInPlay(world, true)
  if (!save) throw new WorldError('No active save in play.')

  const resolved = findSheet(actorSheet, world) ?? actorSheet
  const sheet = getSheet(resolved)
  const myFac = factions.find(playerFactionId, world, 'play')
  const otherFac = factions.find(targetFactionId, world, 'play')
  if (!myFac || !otherFac) throw new ToolError('Both factions must exist to convene a diplomatic summit.')
  const auth = matchingFactionAuthority(sheet.game, gameCatalog(), myFac, { requiredPower: 'diplomacy' })
  if (!auth) throw new ToolError('You lack diplomatic authority for this faction.')

  // Check if an active summit between these two factions already exists
  const existing = worldEvents.list(world).find((ev) => {
    if (ev.status !== 'active') return false
    const facs = new Set(ev.participants.map((p) => p.factionId || (p.kind === 'faction' ? p.refId : '')).filter(Boolean))
    return facs.has(myFac.id) && facs.has(otherFac.id)
  })
  if (existing) return { eventId: existing.id }

  const topic = req.topic?.trim() || `Diplomatic Summit: ${myFac.name} & ${otherFac.name}`
  const id = toId(`summit_${myFac.id}_${otherFac.id}_${Date.now().toString(36).slice(-4)}`)
  const created = worldEvents.save(
    {
      id,
      worldId: world,
      title: topic,
      premise: `${[auth.title, sheet.title].filter(Boolean).join(' ')}, speaking with full authority for ${myFac.name}, meets representatives of ${otherFac.name} to negotiate terms, borders, or alliances.`,
      stakes: `The outcome will directly reshape relations and regional standing between ${myFac.name} and ${otherFac.name}.`,
      direction: `Play ${otherFac.name}'s envoy sharply in character with their doctrine and temperament, reacting directly to ${auth.title} ${sheet.title}'s proposals.`,
      scope: { level: 'global', refId: '' },
      participants: [
        {
          id: 'p_player_faction',
          kind: 'faction',
          refId: myFac.id,
          factionId: myFac.id,
          name: myFac.name,
          characters: [sheet.id],
          role: auth.title ? `${auth.title} (${sheet.title})` : sheet.title,
          power: myFac.power ?? 0
        },
        {
          id: 'p_other_faction',
          kind: 'faction',
          refId: otherFac.id,
          factionId: otherFac.id,
          name: otherFac.name,
          characters: otherFac.leaderSheet ? [otherFac.leaderSheet] : [],
          role: 'Envoy / Leader',
          power: otherFac.power ?? 0
        }
      ],
      outcomes: [
        {
          id: 'accord',
          label: 'Forge Accord & Improve Relations',
          summary: `${myFac.name} and ${otherFac.name} strike a formal agreement.`,
          known: `Envoys of ${myFac.name} and ${otherFac.name} announced a new accord.`,
          factors: [],
          mutations: [
            { kind: 'shift_faction', factionId: myFac.id, targetFactionId: otherFac.id, stance: 'friendly' },
            { kind: 'shift_faction', factionId: otherFac.id, targetFactionId: myFac.id, stance: 'friendly' }
          ]
        },
        {
          id: 'alliance',
          label: 'Sign Full Alliance',
          summary: `${myFac.name} and ${otherFac.name} pledge mutual defense and shared trade.`,
          known: `${myFac.name} and ${otherFac.name} have sworn an alliance!`,
          factors: [],
          mutations: [
            { kind: 'shift_faction', factionId: myFac.id, targetFactionId: otherFac.id, stance: 'allied' },
            { kind: 'shift_faction', factionId: otherFac.id, targetFactionId: myFac.id, stance: 'allied' }
          ]
        },
        {
          id: 'breakdown',
          label: 'Talks Collapse into Hostility',
          summary: `Negotiations sour and both banners withdraw in anger.`,
          known: `Talks between ${myFac.name} and ${otherFac.name} broke down bitterly.`,
          factors: [],
          mutations: [
            { kind: 'shift_faction', factionId: myFac.id, targetFactionId: otherFac.id, stance: 'hostile' },
            { kind: 'shift_faction', factionId: otherFac.id, targetFactionId: myFac.id, stance: 'hostile' }
          ]
        }
      ],
      rumours: [],
      tags: ['diplomacy', 'command_table']
    },
    world
  )

  worldEvents.setStatus(created.id, 'active', world)
  return { eventId: created.id }
}
