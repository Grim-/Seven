import type { PlacedRef, VoicedThing } from '@shared/effects'
import { Mind } from '@shared/game/components'
import { SHEET_DEFAULT_FIELDS } from '@shared/worldNpcs'
import type { CharacterSheet } from '@shared/types'
import type { PerformTarget } from '@shared/game/lootView'
import { getFactionStance } from '@shared/game/factions'
import { whatYouAre, type ThingFacts } from '@shared/game/whatYouAre'
import { sideOf } from '../effects/run'
import { factions } from '../factions/store'
import { findSheet, getSheet, saveSheet } from '../library/sheets'
import { registerExtraTools } from '../tools/extra'
import { ToolError, type ToolDef } from '../tools/types'
import { actAsSelf } from './objects'
import { promoteNpcToSheet } from './npcLifecycle'
import { WorldError, worlds } from './store'

/** A chat speaking as a placed thing: which thing, and who it is talking to. */
interface Voiced {
  world: string
  at: PlacedRef
  speakerSheet: string | null
}

const voiced = new Map<string, Voiced>()

function ownerFacts(world: string, owner: string | null, speakerSheet: string | null): ThingFacts['owner'] {
  if (!owner) return undefined
  const faction = factions.find(owner, world, 'play')
  const sheet = speakerSheet ? findSheet(speakerSheet, world) : null
  const theirs = sheet ? getSheet(sheet).faction ?? null : null
  return { name: faction?.name ?? owner, towardSpeaker: faction && theirs ? getFactionStance(factions.list(world, 'play'), faction.id, theirs) : null }
}

/** "What you are" for a placed thing, as the one talking to it sees it. */
export function placedWhatYouAre(world: string, at: PlacedRef, speakerSheet: string | null): string {
  const entity = sideOf(world, { placed: at }).entity
  return whatYouAre(entity, {
    sort: 'a map object',
    place: worlds.mapUses(world).find((u) => u.map === at.map)?.instance.name,
    owner: ownerFacts(world, entity.ownedBy(), speakerSheet)
  })
}

/**
 * This chat now speaks as a placed thing (or, with no thing, as nobody in particular): the agent is handed the
 * thing's "What you are" and, while it lasts, the one tool that lets it do its own acts.
 */
export function voiceThing(req: { session: string; world: string; at: PlacedRef | null; speakerSheet: string | null }): VoicedThing {
  if (!req.at) {
    voiced.delete(req.session)
    return { whatYouAre: '', voice: null }
  }
  if (!worlds.exists(req.world)) throw new WorldError(`There is no world "${req.world}".`)
  const whatYouAre = placedWhatYouAre(req.world, req.at, req.speakerSheet)
  voiced.set(req.session, { world: req.world, at: req.at, speakerSheet: req.speakerSheet })
  return { whatYouAre, voice: sideOf(req.world, { placed: req.at }).entity.comp(Mind)?.persona || null }
}

function actTool(v: Voiced): ToolDef | null {
  const entity = sideOf(v.world, { placed: v.at }).entity
  const acts = entity.comps.flatMap((c) => c.acts()).filter((a) => a.available)
  if (!acts.length) return null
  return {
    name: 'act_as_self',
    group: 'game',
    needsWorkspace: false,
    activity: () => `acting as ${entity.name}`,
    description: `Do one of your own acts as ${entity.name}, in the world.`,
    params: {
      type: 'object',
      properties: { act: { enum: acts.map((a) => a.id), description: acts.map((a) => `${a.id}: ${a.label}`).join('; ') } },
      required: ['act'],
      additionalProperties: false
    },
    async execute(params, ctx) {
      const done = actAsSelf({ world: v.world, at: v.at, act: String(params.act ?? ''), context: { actorSheet: v.speakerSheet } })
      if (!done) throw new ToolError(`${entity.name} has no act "${String(params.act)}".`)
      const text = done.lines.join('\n')
      ctx.viewEvents?.([{ kind: 'narrate', data: { text }, target: null }, ...done.view], entity.name, v.world)
      return text
    }
  }
}

registerExtraTools((sessionId) => {
  const v = voiced.get(sessionId)
  const tool = v ? actTool(v) : null
  return tool ? [tool] : []
})

/** A placed thing with a Mind gets a character sheet of its own. The sheet holds only who it is, never this world's facts about the thing (place, owner, pieces): those stay on the thing and reach its voice through "What you are". */
export function upliftPlaced(world: string, at: PlacedRef): CharacterSheet {
  const side = sideOf(world, { placed: at })
  const mind = side.entity.comp(Mind)
  if (!mind) throw new WorldError(`${side.entity.name} has no mind to make a character of.`)
  if (mind.persona) throw new WorldError(`${side.entity.name} already speaks through a character sheet.`)
  const sheet = saveSheet({
    id: null,
    title: side.entity.name,
    fields: [...SHEET_DEFAULT_FIELDS],
    values: { [SHEET_DEFAULT_FIELDS[0]]: `${side.entity.name}, a thing that came to speak for itself.` }
  })
  mind.speakThrough(sheet.id)
  side.persist()
  return sheet
}

/** Anything that can talk gets its own character sheet: a world NPC moves onto one, a placed thing's mind speaks through one. */
export function promoteToSheet(world: string, target: PerformTarget): CharacterSheet {
  return 'placed' in target ? upliftPlaced(world, target.placed) : promoteNpcToSheet(world, target.npc)
}
