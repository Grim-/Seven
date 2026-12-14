import type { JsonSchema } from '../../engine/tools/schema'
import type { ModuleFactory } from '../../engine/modules/sdk'
import { ToolError, optBool, optInt, optStr, str, type ToolDef } from '../../engine/tools/types'
import { WorldError, worlds } from '../../engine/worlds/store'
import { secure } from '../../engine/util/secure'
import { bindingFor, bindingOrNull, createRecord, editEntries, postBoard, readBoard, recall, remember, search, writeField } from '../../engine/worlds/ops'
import { resolveIncludes } from '../../engine/library/includes'
import { factions } from '../../engine/factions/store'
import { grantKnowledge, knowledge } from '../../engine/worlds/knowledge'
import { campaignOf } from '../../engine/library/holds'
import { findSheet, getSheet } from '../../engine/library/sheets'
import { knowledgeRef, splitKnowledgeRef } from '@shared/worldKnowledge'
import { lootTablesStore } from '../../engine/lootTables/store'
import { almanacs } from '../../engine/almanac/store'
import { npcs } from '../../engine/worlds/npcs'
import { stampNpcs } from '../../engine/worlds/npcStamp'
import { worldEvents } from '../../engine/worlds/events'
import { saves } from '../../engine/worlds/saves'
import { backdrops } from '../../engine/backdrops'
import { getWorldBeat, queryWorldBeats, recordWorldBeat } from '../../engine/worlds/worldPulse'
import { isGameplayScene } from '@shared/almanac'
import { formatBeatOrigin, type WorldBeatCategory } from '@shared/game/worldPulse'
import { formatPlaceStageRef, parsePlaceStageRef, readPlaceStage } from '@shared/stageSet'
import { PLACE_TYPE_KEY } from '@shared/world'
import { advanceWorldTime, clockOf } from '../../engine/worlds/time'
import { sessionAccess } from '../../engine/sessions/access'
import { sessionWorld } from '../../engine/worlds/chatWorld'
import { formatAlmanacClock, formatAlmanacTime } from '@shared/almanac'
import { npcActorId } from '@shared/worldNpcs'
import { FACTION_STANCES, type FactionStance } from '@shared/game/factions'
import { toId } from '@shared/ids'
import { linkFor, worldLink } from '@shared/text'
import { STARTER_SCHEMA } from '@shared/world'
import type { JsonObjectSchema } from '../../engine/tools/schema'
import './cardVariation'
import './targets'

export const SCALARS = { type: ['string', 'number', 'boolean', 'null'] } as const satisfies JsonSchema
export const NUMBERS = { oneOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: { type: ['string', 'number', 'null'] } }] } as const satisfies JsonSchema

export function guard<T>(fn: () => T): T {
  try {
    return fn()
  } catch (err) {
    if (err instanceof WorldError) throw new ToolError(err.message)
    throw err
  }
}

const strings = (v: unknown): string[] | null => (Array.isArray(v) ? v.map(String) : typeof v === 'string' && v.trim() ? [v] : null)
const object = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null)

function worldTypeSchema(agentId: string | null, nullable: boolean, live: boolean): JsonSchema {
  if (live && secure.unlocked) {
    const binding = bindingOrNull(agentId)
    if (binding) {
      const types = Object.keys(worlds.schema(binding.worldId).types)
      if (types.length) {
        return {
          enum: nullable ? [...types, null] : types,
          description: `World record type in this world: ${types.join(', ')}`
        }
      }
    }
    const known = [...new Set([...Object.keys(STARTER_SCHEMA.types), ...worlds.allTypeKeys()])]
    return {
      type: nullable ? ['string', 'null'] : 'string',
      description: `World record type key from the bound world schema (check the World section of your instructions; known types: ${known.join(', ')})`
    }
  }
  const starter = Object.keys(STARTER_SCHEMA.types)
  return {
    type: nullable ? ['string', 'null'] : 'string',
    description: `World record type key from the bound world schema (check the World section of your instructions; default: ${starter.join(', ')})`
  }
}

function withWorldTypes(
  base: Omit<ToolDef, 'params' | 'forAgent'>,
  nullable: boolean,
  props: (typeSchema: JsonSchema) => Record<string, JsonSchema>,
  required?: readonly string[]
): ToolDef {
  const build = (agentId: string | null, live: boolean): JsonObjectSchema => ({
    type: 'object',
    properties: props(worldTypeSchema(agentId, nullable, live)),
    ...(required?.length ? { required } : {})
  })
  return {
    ...base,
    params: build(null, false),
    forAgent: (scope) => ({ params: build(scope.agentId, true) })
  }
}

function affordanceTool(name: string, description: string, executeVerb: boolean): ToolDef {
  return {
    name, description, group: 'world', needsWorkspace: false,
    params: {
      type: 'object',
      properties: {
        thing: { type: 'string', description: 'Visible map object ID or selected target ID.' },
        ...(executeVerb ? { verb: { type: 'string', description: 'An ID returned by list_affordances.' } } : {})
      },
      required: executeVerb ? ['thing', 'verb'] : ['thing']
    },
    async execute(p, ctx) {
      const world = sessionWorld(ctx.sessionId, ctx.agentId)
      if (!world) throw new ToolError('This session needs an active world.')
      const thing = str(p, 'thing')
      const response = await ctx.ui.ask('affordances', { world, thing, ...(executeVerb ? { verb: str(p, 'verb') } : {}) })
      return JSON.stringify(response ?? 'Cancelled')
    }
  }
}

const tools: ToolDef[] = [
  affordanceTool('list_affordances', 'List actions available on a visible thing in Play.', false),
  affordanceTool('do_verb', 'Perform an available action on a visible thing in Play.', true),
  // --- Participant / Player Tools ---
  withWorldTypes(
    {
      name: 'world_recall',
      group: 'world',
      needsWorkspace: false,
      description: 'Read a record: yours when type and id are null. field narrows it; query filters entries.',
      async execute(p, ctx) {
        return guard(() => resolveIncludes(recall(bindingFor(ctx.agentId), { type: optStr(p, 'type'), id: optStr(p, 'id'), field: optStr(p, 'field'), query: optStr(p, 'query'), sort: optStr(p, 'sort') }), { agentId: ctx.agentId }))
      }
    },
    true,
    (typeSchema) => ({
      type: typeSchema,
      id: { type: ['string', 'null'] },
      field: { type: ['string', 'null'] },
      query: { type: ['string', 'null'] },
      sort: { oneOf: [{ type: 'null' }, { enum: ['newest', 'oldest', 'weight'] }] }
    })
  ),
  {
    name: 'world_remember',
    group: 'world',
    needsWorkspace: false,
    description: 'Change your own record. Lists and logs: entries (and weight / link). Maps: target with values and/or shift. Other fields: value.',
    params: {
      type: 'object',
      properties: {
        field: { type: 'string' },
        entries: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }] },
        weight: { type: ['integer', 'null'] },
        link: { type: ['string', 'null'] },
        target: { type: ['string', 'null'] },
        values: NUMBERS,
        shift: NUMBERS,
        value: { oneOf: [SCALARS, { type: 'array', items: { type: 'string' } }] }
      }
    },
    async execute(p, ctx) {
      return guard(() =>
        remember(bindingFor(ctx.agentId), str(p, 'field'), {
          entries: strings(p.entries),
          weight: optInt(p, 'weight'),
          link: optStr(p, 'link'),
          target: optStr(p, 'target'),
          values: object(p.values),
          shift: object(p.shift),
          value: p.value ?? null
        })
      )
    }
  },
  withWorldTypes(
    {
      name: 'world_search',
      group: 'world',
      needsWorkspace: false,
      description: 'Find records by text in any field.',
      async execute(p, ctx) {
        return guard(() => search(bindingFor(ctx.agentId), str(p, 'query'), optStr(p, 'type'), optInt(p, 'limit')))
      }
    },
    true,
    (typeSchema) => ({ query: { type: 'string' }, type: typeSchema, limit: { type: ['integer', 'null'] } }),
    ['query']
  ),
  {
    name: 'world_post',
    group: 'world',
    needsWorkspace: false,
    description: 'Post to the shared board, signed as you. to is a record id, or null for everyone.',
    params: { type: 'object', properties: { message: { type: 'string' }, to: { type: ['string', 'null'] } } },
    async execute(p, ctx) {
      return guard(() => postBoard(bindingFor(ctx.agentId), str(p, 'message'), optStr(p, 'to')))
    }
  },
  {
    name: 'world_board',
    group: 'world',
    needsWorkspace: false,
    description: 'Read the latest board posts, optionally only those matching query.',
    params: { type: 'object', properties: { limit: { type: ['integer', 'null'] }, query: { type: ['string', 'null'] } } },
    async execute(p, ctx) {
      return guard(() => readBoard(bindingFor(ctx.agentId), optInt(p, 'limit'), optStr(p, 'query')))
    }
  },

  // --- Authoring / Builder Tools ---
  withWorldTypes(
    {
      name: 'world_create',
      group: 'world',
      needsWorkspace: false,
      description: 'Create a record. values maps field names to values (lists and logs take arrays of text).',
      async execute(p, ctx) {
        return guard(() => createRecord(bindingFor(ctx.agentId).worldId, str(p, 'type'), str(p, 'id'), (p.values && typeof p.values === 'object' ? p.values : {}) as Record<string, unknown>))
      }
    },
    false,
    (typeSchema) => ({
      type: typeSchema,
      id: { type: 'string' },
      values: { oneOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: { oneOf: [SCALARS, { type: 'array', items: { type: 'string' } }] } }] }
    }),
    ['type', 'id']
  ),
  withWorldTypes(
    {
      name: 'world_set_property',
      group: 'world',
      needsWorkspace: false,
      description: 'Set basic state attributes, descriptions, or values on any world record.',
      async execute(p, ctx) {
        return guard(() =>
          writeField(
            bindingFor(ctx.agentId).worldId,
            str(p, 'type'),
            str(p, 'id'),
            str(p, 'field'),
            { entries: null, weight: null, link: null, target: null, values: null, shift: null, value: p.value ?? null },
            null
          )
        )
      }
    },
    false,
    (typeSchema) => ({
      type: typeSchema,
      id: { type: 'string', description: 'Entity ID' },
      field: { type: 'string', description: 'Property field name (e.g., status, description, health)' },
      value: { oneOf: [SCALARS, { type: 'array', items: { type: 'string' } }] }
    }),
    ['type', 'id', 'field', 'value']
  ),
  withWorldTypes(
    {
      name: 'world_entries',
      group: 'world',
      needsWorkspace: false,
      description: "Add, edit, remove or clear entries in any record's list or log. Fixed entries are kept.",
      async execute(p, ctx) {
        const edit = p.edit && typeof p.edit === 'object' ? (p.edit as { index: number; text: string }) : null
        return guard(() =>
          editEntries(bindingFor(ctx.agentId).worldId, str(p, 'type'), str(p, 'id'), str(p, 'field'), {
            add: Array.isArray(p.add) ? p.add.map(String) : null,
            edit,
            remove: Array.isArray(p.remove) ? p.remove.map(Number) : null,
            clear: p.clear === true
          })
        )
      }
    },
    false,
    (typeSchema) => ({
      type: typeSchema,
      id: { type: 'string' },
      field: { type: 'string' },
      add: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }] },
      edit: { oneOf: [{ type: 'null' }, { type: 'object', properties: { index: { type: 'integer' }, text: { type: 'string' } } }] },
      remove: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'integer' } }] },
      clear: { type: ['boolean', 'null'] }
    }),
    ['type', 'id', 'field']
  ),
  withWorldTypes(
    {
      name: 'world_delete',
      group: 'world',
      needsWorkspace: false,
      permission: 'ask',
      description: 'Delete a record.',
      async execute(p, ctx) {
        const b = bindingFor(ctx.agentId)
        return guard(() => {
          if (!worlds.remove(b.worldId, str(p, 'type'), str(p, 'id'))) throw new ToolError(`There is no ${str(p, 'type')} "${str(p, 'id')}". Use world_search to find the right id.`)
          return 'Deleted.'
        })
      }
    },
    false,
    (typeSchema) => ({ type: typeSchema, id: { type: 'string' } }),
    ['type', 'id']
  ),
  {
    name: 'record_world_knowledge',
    group: 'world',
    needsWorkspace: false,
    description: 'Write a new piece of world knowledge (@knowledge): lore, a magic system, a belief, a custom or a secret that is true in this world. Global knowledge is known by every character in the world; local knowledge only by the characters that are given it. Link places, people and pages in the text with @ links. Existing knowledge is only changed by the user.',
    params: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Short name, e.g. "The Veil"' },
        text: { type: 'string', description: 'What is true, written to stand on its own' },
        scope: { enum: ['global', 'local'], description: "'global': every character in the world knows it; 'local': only characters given it" },
        tags: { type: ['array', 'null'], items: { type: 'string' }, description: 'Topic keywords that bring it to mind' },
        world: { type: ['string', 'null'], description: 'World id; defaults to the world this chat is in' }
      },
      required: ['name', 'text', 'scope']
    },
    async execute(p, ctx) {
      const world = optStr(p, 'world') ?? bindingOrNull(ctx.agentId)?.worldId
      if (!world) throw new ToolError('This chat is not in a world. Pass world with the world id.')
      const name = str(p, 'name').trim()
      if (knowledge.find(world, name)) throw new ToolError(`${name} is already known in ${world}. Only the user changes existing knowledge.`)
      const saved = guard(() => knowledge.save(world, { name, text: str(p, 'text'), scope: str(p, 'scope'), tags: strings(p.tags) ?? [] }))
      return `Recorded @world:${world}/knowledge/${saved.id} (${saved.scope}).`
    }
  },
  {
    name: 'grant_knowledge',
    group: 'world',
    needsWorkspace: false,
    description: "Give a character a piece of local world knowledge (@knowledge) they have just come to know, by being told, reading, or finding out for themselves. In a campaign it is kept with that campaign. Global knowledge is already known by everyone in the world.",
    params: {
      type: 'object',
      properties: {
        sheet: { type: 'string', description: 'The character who now knows it' },
        knowledge: { type: 'string', description: 'The knowledge: @knowledge:world/entry, or its name in this chat\'s world' },
        source: { type: ['string', 'null'], description: 'Who or what they learned it from, if anyone or anything (a person, a book); null when they found it out themselves' }
      },
      required: ['sheet', 'knowledge']
    },
    async execute(p, ctx) {
      const raw = str(p, 'knowledge')
      const parts = splitKnowledgeRef(raw)
      const world = parts?.world ?? bindingOrNull(ctx.agentId)?.worldId ?? sessionWorld(ctx.sessionId, ctx.agentId)
      const sheet = findSheet(str(p, 'sheet'), world)
      if (!sheet) throw new ToolError(`No character or world NPC "${str(p, 'sheet')}". find with kind sheet or world lists them.`)
      if (!world) throw new ToolError('Pass the knowledge as @knowledge:world/entry; this chat is not in a world.')
      const entry = guard(() => knowledge.find(world, parts?.id ?? raw))
      if (!entry) throw new ToolError(`No knowledge ${raw} in ${world}. find with kind knowledge lists it.`)
      if (entry.scope === 'global') return `${entry.name} is global: everyone in ${world} already knows it.`
      const ref = knowledgeRef(world, entry.id)
      const campaign = campaignOf(ctx.sessionId)
      const title = getSheet(sheet).title
      if (!grantKnowledge(sheet, campaign, ref, { source: optStr(p, 'source'), where: sessionAccess.get(ctx.sessionId)?.scene?.where ?? '' })) return `${title} already knows ${entry.name}.`
      return `${title} now knows @world:${world}/knowledge/${entry.id}${campaign ? ' in this campaign' : ''}.`
    }
  },
  {
    name: 'set_faction',
    group: 'world',
    needsWorkspace: false,
    description: 'Create or update a world faction (@faction:world/id), its default stance, inter-faction relations, and tags.',
    params: {
      type: 'object',
      properties: {
        world: { type: ['string', 'null'], description: 'Target world id (defaults to the current scene world)' },
        name: { type: 'string', description: 'Faction name' },
        id: { type: ['string', 'null'], description: 'Optional explicit faction id' },
        description: { type: ['string', 'null'], description: 'Faction goals, tenets, and behavior' },
        defaultStance: { enum: [...FACTION_STANCES], description: 'Default stance toward unknown factions' },
        relations: {
          oneOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: { enum: [...FACTION_STANCES] } }],
          description: 'Map of other faction ids to stance'
        },
        relationNotes: {
          oneOf: [{ type: 'null' }, { type: 'object', properties: {}, additionalProperties: { type: 'string' } }],
          description: 'Map of other faction ids to a short reason or history behind the stance; an empty string removes one'
        },
        tags: { type: ['array', 'null'], items: { type: 'string' } }
      },
      required: ['name']
    },
    async execute(p, ctx) {
      const world = optStr(p, 'world') ?? bindingOrNull(ctx.agentId)?.worldId ?? sessionWorld(ctx.sessionId, ctx.agentId) ?? worlds.list()[0]?.id ?? null
      if (!world) throw new ToolError('Pass a world id for this faction.')
      const name = str(p, 'name').trim()
      const ref = optStr(p, 'id') ?? name
      const prev = factions.find(ref, world)
      const rawStance = optStr(p, 'defaultStance')
      const defaultStance: FactionStance =
        rawStance && (FACTION_STANCES as readonly string[]).includes(rawStance) ? (rawStance as FactionStance) : (prev?.defaultStance ?? 'neutral')
      const relPatch = object(p.relations)
      const relations: Record<string, FactionStance> = { ...(prev?.relations ?? {}) }
      if (relPatch) {
        for (const [k, v] of Object.entries(relPatch)) {
          if (typeof v === 'string' && (FACTION_STANCES as readonly string[]).includes(v)) {
            relations[toId(k)] = v as FactionStance
          }
        }
      }
      const notePatch = object(p.relationNotes)
      const relationNotes: Record<string, string> = { ...(prev?.relationNotes ?? {}) }
      if (notePatch) {
        for (const [k, v] of Object.entries(notePatch)) {
          if (typeof v !== 'string') continue
          if (v.trim()) relationNotes[toId(k)] = v.trim()
          else delete relationNotes[toId(k)]
        }
      }
      const saved = factions.save(
        {
          ...prev,
          id: prev?.id ?? (optStr(p, 'id') ? toId(optStr(p, 'id')!) : toId(name)),
          name,
          description: optStr(p, 'description') ?? prev?.description ?? '',
          defaultStance,
          relations,
          relationNotes,
          tags: strings(p.tags) ?? prev?.tags ?? [],
          updatedAt: Date.now()
        },
        world,
        prev?.id ?? null
      )
      return `${prev ? 'Updated' : 'Created'} @world:${world}/faction/${saved.id} (default: ${saved.defaultStance}).`
    }
  },
  {
    name: 'set_loot_table',
    group: 'world',
    needsWorkspace: false,
    description: 'Create or update a weighted loot table (@loot_table:id) with dice roll count, item/gold/repo/nested-table entries, and optional guaranteed drops.',
    params: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Loot table name' },
        id: { type: ['string', 'null'], description: 'Optional explicit id' },
        description: { type: ['string', 'null'] },
        rolls: { type: ['string', 'null'], description: 'Number or dice formula for rolls, e.g. "1" or "1d3"' },
        unique: { type: ['boolean', 'null'], description: 'Prevent duplicate entry picks in the same roll' },
        tags: { type: ['array', 'null'], items: { type: 'string' } },
        entries: {
          oneOf: [
            { type: 'null' },
            {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { enum: ['item', 'gold', 'repo', 'table', 'nothing'] },
                  weight: { type: 'number', description: 'Relative weight (positive number)' },
                  itemId: { type: ['string', 'null'], description: 'Game item template id when type=item' },
                  quantity: { type: ['string', 'null'], description: 'Dice/count formula, e.g. "1" or "1d4"' },
                  gold: { type: ['string', 'null'], description: 'Gold dice formula when type=gold, e.g. "2d10"' },
                  repoId: { type: ['string', 'null'], description: 'Repo id when type=repo' },
                  tableId: { type: ['string', 'null'], description: 'Nested loot table id when type=table' },
                  label: { type: ['string', 'null'] }
                },
                required: ['type', 'weight']
              }
            }
          ]
        }
      },
      required: ['name']
    },
    async execute(p) {
      const name = str(p, 'name').trim()
      const ref = optStr(p, 'id') ?? name
      const prev = lootTablesStore.find(ref)
      const unique = optBool(p, 'unique')
      const saved = lootTablesStore.save(
        {
          id: prev?.id ?? (optStr(p, 'id') ? toId(optStr(p, 'id')!) : toId(name)),
          name,
          description: optStr(p, 'description') ?? prev?.description ?? '',
          rolls: optStr(p, 'rolls') ?? prev?.rolls ?? '1',
          unique: unique !== null ? unique : (prev?.unique ?? false),
          entries: Array.isArray(p.entries) ? p.entries : (prev?.entries ?? []),
          guaranteed: prev?.guaranteed,
          tags: strings(p.tags) ?? prev?.tags ?? [],
          updatedAt: Date.now()
        },
        prev?.id ?? null
      )
      return `${prev ? 'Updated' : 'Created'} ${linkFor('loot_table', saved.id)} (${saved.entries.length} entries, ${saved.rolls} rolls).`
    }
  },
  {
    name: 'almanac_log',
    group: 'world',
    needsWorkspace: false,
    description:
      'Record a chronicle event (combat, travel, milestone, world event) or update a story thread on the active Almanac (@almanac:id) and optionally advance the world clock.',
    params: {
      type: 'object',
      properties: {
        almanac: { type: ['string', 'null'], description: 'Almanac id or title (defaults to the current chat scene Almanac)' },
        title: { type: 'string', description: 'Event title' },
        tags: { type: ['array', 'null'], items: { type: 'string' }, description: 'Optional tags for this scene/event' },
        summary: { type: ['string', 'null'], description: 'Concise summary of what happened' },
        outcome: { type: ['string', 'null'], description: 'Mechanical or narrative outcome' },
        secret: { type: ['string', 'null'], description: 'Optional hidden/GM note (omitted from #public reads and newspapers)' },
        where: { type: ['string', 'null'], description: 'Location ref, e.g. @world:<world>/place/<key>' },
        who: { type: ['array', 'null'], items: { type: 'string' }, description: 'Participants, e.g. ["@sheet:kaelen"]' },
        advanceMinutes: { type: ['integer', 'number', 'null'], description: 'Minutes to advance the Almanac world clock before logging' }
      },
      required: ['title']
    },
    async execute(p, ctx) {
      const sessionScene = ctx.sessionId ? sessionAccess.get(ctx.sessionId)?.scene : null
      const ref = optStr(p, 'almanac') ?? sessionScene?.almanacId ?? almanacs.list()[0]?.id
      if (!ref) throw new ToolError('No Almanac specified and no Almanac is bound to this chat.')
      let alm = almanacs.find(ref)
      if (!alm) {
        alm = almanacs.save({ title: ref, currentTime: 8 * 3600 })
      }
      const advMins = optInt(p, 'advanceMinutes')
      if (advMins && advMins > 0) {
        alm = almanacs.advanceClock(alm.id, advMins * 60)
      }
      const tags = strings(p.tags) ?? []
      const where = optStr(p, 'where') ?? sessionScene?.where ?? ''
      const who = strings(p.who) ?? sessionScene?.characters ?? []
      const { almanac: saved, entry } = almanacs.recordEntry(alm.id, {
        kind: 'scene',
        ...(tags.length ? { tags } : {}),
        title: str(p, 'title'),
        summary: optStr(p, 'summary') ?? '',
        outcome: optStr(p, 'outcome') ?? '',
        ...(optStr(p, 'secret') ? { secret: optStr(p, 'secret')! } : {}),
        where,
        who
      })
      return `Logged "${entry.title}" on ${linkFor('almanac', saved.id)} at ${formatAlmanacTime(entry.when)} (#${entry.when.seq}, clock now ${formatAlmanacClock(saved.currentTime)}).`
    }
  },
  {
    name: 'resolve_world_event',
    group: 'world',
    needsWorkspace: false,
    description:
      'Resolves an active world event in the current save (either picking a specific outcomeId or letting its scored factors decide), executing its world-mutation pieces and logging to the Almanac.',
    params: {
      type: 'object',
      properties: {
        event: { type: 'string', description: 'World event id or @world:<world>/event/<id> link' },
        outcomeId: { type: ['string', 'null'], description: 'Optional specific outcome id; omit/null to score by current save flags and participant power' },
        summary: { type: ['string', 'null'], description: 'Optional secret aftermath summary recorded in the Almanac' },
        world: { type: ['string', 'null'], description: 'World id; defaults to the current scene world' }
      },
      required: ['event']
    },
    async execute(p, ctx) {
      const raw = str(p, 'event').trim()
      const world =
        optStr(p, 'world') ??
        (raw.includes('/') ? raw.replace(/^@?world:/i, '').split('/')[0] : null) ??
        bindingOrNull(ctx.agentId)?.worldId ??
        sessionWorld(ctx.sessionId, ctx.agentId) ??
        null
      const resolved = worldEvents.resolve(raw, {
        worldId: world,
        outcomeId: optStr(p, 'outcomeId') ?? null,
        transcriptSummary: optStr(p, 'summary') ?? null
      })
      return `Resolved "${resolved.title}" → ${resolved.resolution?.outcomeLabel ?? 'done'}.`
    }
  },
  {
    name: 'advance_world_time',
    group: 'world',
    needsWorkspace: false,
    description:
      'Advances the world clock forward in narrative leaps (rounds, minutes, hours, or days) for the active save and syncs bound Almanacs. Use only when meaningful story time passes (travel, waiting, nightfall, time skips)—do not call every turn.',
    params: {
      type: 'object',
      properties: {
        amount: { type: 'number', description: 'Positive amount of time to advance.' },
        unit: {
          type: 'string',
          enum: ['rounds', 'minutes', 'hours', 'days'],
          description: 'Time unit for the leap (defaults to minutes).'
        },
        reason: { type: ['string', 'null'], description: 'Optional short reason (e.g. "travel to harbor", "nightfall").' },
        world: { type: ['string', 'null'], description: 'World id; defaults to the current scene world.' }
      },
      required: ['amount']
    },
    async execute(p, ctx) {
      const amount = Number(p.amount)
      if (!Number.isFinite(amount) || amount <= 0) throw new ToolError('amount must be a positive number.')
      const unit = optStr(p, 'unit')?.toLowerCase() ?? 'minutes'
      const scene = sessionAccess.get(ctx.sessionId)?.scene
      const worldId =
        optStr(p, 'world') ??
        sessionWorld(ctx.sessionId, ctx.agentId) ??
        null
      const save =
        (scene?.saveId ? saves.read(scene.saveId) : null) ??
        (worldId ? saves.current(worldId) : null)
      if (!save) throw new ToolError('No active world save found to advance time on.')
      const def = clockOf(save)
      const unitSeconds: Record<string, number> = {
        rounds: def.roundSeconds,
        minutes: 60,
        hours: def.clock.hourSeconds,
        days: def.clock.hourSeconds * def.clock.hoursPerDay
      }
      const mult = unitSeconds[unit]
      if (!mult) throw new ToolError(`Unknown time unit "${unit}". Use rounds, minutes, hours, or days.`)
      const seconds = Math.max(1, Math.round(amount * mult))
      const reason = optStr(p, 'reason') ?? `narrative_${unit}`
      const activeNpcIds = npcs
        .list(save.world, 'play')
        .filter((n) => !n.archetype && Boolean(n.game))
        .map((n) => npcActorId(save.world, n.id))
      const saved = guard(() => advanceWorldTime(save.id, seconds, reason, [...Object.keys(save.characters), ...activeNpcIds]))
      return `Advanced world time by ${amount} ${unit}${optStr(p, 'reason') ? ` (${optStr(p, 'reason')})` : ''}. Clock is now ${formatAlmanacClock(saved.clock.time)}.`
    }
  },
  {
    name: 'world_upsert_npc',
    group: 'world',
    needsWorkspace: false,
    description:
      'Creates or updates a world-bound NPC or Archetype inside the world (`@world:<world>/npc/<id>`), keeping the user\'s global Characters library clean. Supports `@repo:...:roll` and `#random` tokens on Archetypes and `@repo:...:value` dynamic fields.',
    params: {
      type: 'object',
      properties: {
        world: { type: ['string', 'null'], description: 'World id; defaults to the bound or active scene world.' },
        id: { type: ['string', 'null'], description: 'Optional NPC id (slug) to update; omit/null to create.' },
        name: { type: 'string', description: 'NPC or Archetype name (may include @repo:...:roll on archetypes).' },
        archetype: { type: ['boolean', 'null'], description: 'True to store as a reusable Archetype template rather than a unique individual.' },
        place: { type: ['string', 'null'], description: 'Optional place key in this world where a unique NPC is stationed.' },
        faction: { type: ['string', 'null'], description: 'Optional faction id.' },
        disposition: { type: ['string', 'null'], enum: ['hostile', 'neutral', 'friendly', null] },
        values: { type: ['object', 'null'], additionalProperties: { type: 'string' }, description: 'Sheet card fields to set (e.g. Identity, Appearance, Speech, Demeanor).' },
        doing: { type: ['string', 'null'], description: 'What they are doing right now.' },
        goal: { type: ['string', 'null'], description: 'Immediate goal or motive.' },
        mood: { type: ['string', 'null'], description: 'Current mood or emotional state.' },
        howItThinks: { type: ['string', 'null'], description: 'Mindset and decision-making heuristics.' },
        voiceConstraints: { type: ['string', 'null'], description: 'Speech style and voice constraints.' }
      },
      required: ['name']
    },
    async execute(p, ctx) {
      const worldId =
        optStr(p, 'world') ??
        bindingOrNull(ctx.agentId)?.worldId ??
        sessionWorld(ctx.sessionId, ctx.agentId) ??
        null
      if (!worldId) throw new ToolError('Specify `world` or run inside a world-bound session.')
      const rawId = optStr(p, 'id')
      const existing = rawId ? npcs.find(rawId, worldId, 'template') : null
      const valuesPatch = object(p.values)
      const nextValues: Record<string, string> = { ...(existing?.values ?? {}) }
      const nextFields = [...(existing?.fields ?? [])]
      if (valuesPatch) {
        for (const [k, v] of Object.entries(valuesPatch)) {
          const key = k.trim()
          if (!key) continue
          nextValues[key] = String(v ?? '')
          if (!nextFields.includes(key)) nextFields.push(key)
        }
      }
      const placeKey = optStr(p, 'place')?.replace(/^@world:[^/]+\/place\//i, '').trim() || null
      const where =
        placeKey !== null
          ? worldLink(worldId, 'place', placeKey)
          : (existing?.story.where ?? '')
      const saved = guard(() =>
        npcs.saveTemplate(
          worldId,
          {
            ...(existing ?? {}),
            ...(rawId ? { id: rawId } : {}),
            title: str(p, 'name'),
            ...(optBool(p, 'archetype') !== null ? { archetype: optBool(p, 'archetype')! } : {}),
            ...(p.faction !== undefined ? { faction: optStr(p, 'faction') } : {}),
            ...(optStr(p, 'disposition') ? { disposition: optStr(p, 'disposition') } : {}),
            ...(nextFields.length ? { fields: nextFields } : {}),
            values: nextValues,
            story: {
              ...(existing?.story ?? { where: '', threads: [], sessions: [] }),
              where,
              ...(optStr(p, 'doing') !== null ? { doing: optStr(p, 'doing')! } : {}),
              ...(optStr(p, 'goal') !== null ? { goal: optStr(p, 'goal')! } : {}),
              ...(optStr(p, 'mood') !== null ? { mood: optStr(p, 'mood')! } : {})
            },
            mind: {
              ...(existing?.mind ?? {}),
              ...(optStr(p, 'howItThinks') !== null ? { howItThinks: optStr(p, 'howItThinks')! } : {}),
              ...(optStr(p, 'voiceConstraints') !== null ? { voiceConstraints: optStr(p, 'voiceConstraints')! } : {})
            }
          },
          existing?.id ?? null
        )
      )
      return `Saved ${saved.archetype ? 'World Archetype' : 'World NPC'} "${saved.title}" (@world:${worldId}/npc/${saved.id}).`
    }
  },
  {
    name: 'world_stamp_npc',
    group: 'world',
    needsWorkspace: false,
    description:
      'Stamps 1..N individual NPC instances from a World Archetype (`@world:<world>/npc/<id>`) or Bestiary creature into the active Save, rolling `:roll` and `#random` fields once per individual.',
    params: {
      type: 'object',
      properties: {
        world: { type: ['string', 'null'], description: 'World id; defaults to the active scene world.' },
        target: { type: 'string', description: 'Archetype id/link (`@world:<w>/npc/<id>`) or Bestiary creature id.' },
        count: { type: ['integer', 'null'], description: 'Number of individuals to stamp (1..25, default 1).' },
        name: { type: ['string', 'null'], description: 'Optional name override (supports `@repo:...:roll`).' },
        place: { type: ['string', 'null'], description: 'Optional place key in this world to station them at.' },
        map: { type: ['string', 'null'], description: 'Optional map id.' },
        faction: { type: ['string', 'null'], description: 'Optional faction id override.' },
        disposition: { type: ['string', 'null'], enum: ['hostile', 'neutral', 'friendly', null] }
      },
      required: ['target']
    },
    async execute(p, ctx) {
      const worldId =
        optStr(p, 'world') ??
        bindingOrNull(ctx.agentId)?.worldId ??
        sessionWorld(ctx.sessionId, ctx.agentId) ??
        null
      if (!worldId) throw new ToolError('Specify `world` or run inside a world-bound session.')
      const placeKey = optStr(p, 'place')?.replace(/^@world:[^/]+\/place\//i, '').trim() || null
      const disp = optStr(p, 'disposition')
      const res = guard(() =>
        stampNpcs({
          world: worldId,
          target: str(p, 'target'),
          count: optInt(p, 'count') ?? 1,
          name: optStr(p, 'name'),
          place: placeKey,
          map: optStr(p, 'map'),
          faction: p.faction !== undefined ? optStr(p, 'faction') : undefined,
          disposition: disp === 'hostile' || disp === 'neutral' || disp === 'friendly' ? disp : undefined
        })
      )
      return `Stamped ${res.actorIds.length} NPC(s): ${res.actorIds.map((id) => `@world:${id}`).join(', ')}.`
    }
  },
  {
    name: 'world_pulse',
    group: 'world',
    needsWorkspace: false,
    description:
      'Read from the World Pulse: inspect full details of a specific Beat by seq, or query recent Beats by place, actor, origin, or category.',
    params: {
      type: 'object',
      properties: {
        seq: { type: ['number', 'null'], description: 'Exact Beat sequence number (e.g. 42) to pull full details.' },
        place: { type: ['string', 'null'], description: 'Optional place key or @world:<world>/place/<key> filter.' },
        actor: { type: ['string', 'null'], description: 'Optional in-world actor sheet/faction id filter.' },
        origin: {
          type: ['string', 'null'],
          enum: ['user', 'agent', 'storyboard', 'world_sim', null],
          description: 'Optional metatextual origin filter.'
        },
        category: {
          type: ['string', 'null'],
          enum: ['prop', 'combat', 'travel', 'place', 'dialogue', 'faction', 'flag', 'world_event', null],
          description: 'Optional Beat category filter.'
        },
        since_seq: { type: ['number', 'null'], description: 'Return only Beats strictly after this seq.' },
        limit: { type: ['number', 'null'], description: 'Max Beats to return (1–50, default 15).' }
      }
    },
    async execute(p, ctx) {
      const worldId =
        bindingOrNull(ctx.agentId)?.worldId ??
        sessionWorld(ctx.sessionId, ctx.agentId) ??
        null
      if (!worldId) throw new ToolError('This session is not connected to an active World.')
      const meta = ctx.sessionId ? sessionAccess.get(ctx.sessionId) : undefined
      const save = (meta?.scene?.saveId ? saves.read(meta.scene.saveId) : null) ?? saves.current(worldId)
      if (!save) throw new ToolError('No active save in play for this World.')

      const seq = optInt(p, 'seq')
      if (seq !== null) {
        const beat = getWorldBeat(save.id, seq)
        if (!beat) throw new ToolError(`No World Pulse Beat #${seq} found in this save.`)
        return JSON.stringify(
          {
            seq: beat.seq,
            at: new Date(beat.at).toISOString(),
            worldTime: typeof beat.worldTime === 'number' ? formatAlmanacClock(beat.worldTime) : null,
            place: beat.placeKey ? `@place:${beat.placeKey}` : null,
            category: beat.category,
            actor: beat.actor,
            origin: beat.origin,
            attribution: formatBeatOrigin(beat, ctx.agentId),
            summary: beat.summary,
            details: beat.details ?? null
          },
          null,
          2
        )
      }

      const rawPlace = optStr(p, 'place')
      const placeKey = rawPlace ? (parsePlaceStageRef(rawPlace, worldId)?.placeKey ?? rawPlace) : undefined
      const originRaw = optStr(p, 'origin')
      const originKind =
        originRaw === 'user' || originRaw === 'agent' || originRaw === 'storyboard' || originRaw === 'world_sim'
          ? originRaw
          : undefined
      const catRaw = optStr(p, 'category') as WorldBeatCategory | null
      const beats = queryWorldBeats(save.id, {
        placeKey,
        actorId: optStr(p, 'actor') ?? undefined,
        originKind,
        category: catRaw ?? undefined,
        sinceSeq: optInt(p, 'since_seq') ?? undefined,
        limit: Math.max(1, Math.min(50, optInt(p, 'limit') ?? 15))
      })
      if (!beats.length) return 'No matching Beats on the World Pulse.'
      return JSON.stringify(
        beats.map((b) => ({
          seq: b.seq,
          worldTime: typeof b.worldTime === 'number' ? formatAlmanacClock(b.worldTime) : null,
          place: b.placeKey ? `@place:${b.placeKey}` : null,
          category: b.category,
          attribution: formatBeatOrigin(b, ctx.agentId),
          summary: b.summary,
          hasDetails: Boolean(b.details)
        })),
        null,
        2
      )
    }
  },
  {
    name: 'set_chat_stage',
    group: 'world',
    needsWorkspace: false,
    description:
      'Load a World Place Stage (backdrop, camera, VFX, audio, interactive props) onto the current chat, or clear it. Works both in live World sessions and as pure scene dressing in standalone chats.',
    params: {
      type: 'object',
      properties: {
        place: {
          type: ['string', 'null'],
          description: 'Place reference (`@world:<worldId>/place/<placeKey>` or bare `<placeKey>` when in a world). Pass null to clear the Place Stage.'
        },
        world: {
          type: ['string', 'null'],
          description: 'Optional world id if `place` is a bare place key.'
        }
      }
    },
    async execute(p, ctx) {
      if (!ctx.sessionId) throw new ToolError('No active chat session.')
      const meta = sessionAccess.get(ctx.sessionId)
      const currentScene = meta?.scene ?? null
      const rawPlace = optStr(p, 'place')

      if (!rawPlace) {
        sessionAccess.updateScene(
          ctx.sessionId,
          currentScene ? { ...currentScene, stagePlaceRef: null } : null
        )
        return 'Cleared the active Place Stage from this chat.'
      }

      const fallbackWorld =
        optStr(p, 'world') ??
        currentScene?.worldId ??
        parsePlaceStageRef(currentScene?.stagePlaceRef)?.worldId ??
        bindingOrNull(ctx.agentId)?.worldId ??
        sessionWorld(ctx.sessionId, ctx.agentId) ??
        null
      let parsed = parsePlaceStageRef(rawPlace, fallbackWorld)
      let placeEntity = parsed && worlds.exists(parsed.worldId)
        ? worlds.entities(parsed.worldId, PLACE_TYPE_KEY, false)[parsed.placeKey]
        : undefined
      if (!placeEntity) {
        const needle = rawPlace.replace(/^@place:/i, '').trim().toLowerCase()
        const candidateWorlds = parsed && worlds.exists(parsed.worldId)
          ? [{ id: parsed.worldId, name: worlds.meta(parsed.worldId).name }]
          : worlds.list()
        const matches: { worldId: string; worldName: string; placeKey: string; entity: ReturnType<typeof worlds.entities>[string] }[] = []
        for (const w of candidateWorlds) {
          const recs = worlds.entities(w.id, PLACE_TYPE_KEY, false)
          for (const [k, ent] of Object.entries(recs)) {
            if (k.toLowerCase() === needle || String(ent.Name || '').trim().toLowerCase() === needle) {
              matches.push({ worldId: w.id, worldName: w.name || w.id, placeKey: k, entity: ent })
            }
          }
        }
        if (matches.length > 1) {
          const list = matches
            .map((m) => `- ${formatPlaceStageRef(m.worldId, m.placeKey)} ("${String(m.entity.Name || m.placeKey)}" in ${m.worldName})`)
            .join('\n')
          throw new ToolError(`Multiple Places match "${rawPlace}". Specify the exact ref:\n${list}`)
        }
        if (matches.length === 1) {
          parsed = { worldId: matches[0].worldId, placeKey: matches[0].placeKey }
          placeEntity = matches[0].entity
        }
      }
      if (!parsed || !placeEntity) {
        throw new ToolError(`Could not resolve Place "${rawPlace}". Pass @world:<worldId>/place/<placeKey> or an existing Place name/key.`)
      }
      const canonical = formatPlaceStageRef(parsed.worldId, parsed.placeKey)
      const isLiveWorld = Boolean(currentScene && isGameplayScene(currentScene) && currentScene.saveId)
      // Entering a Place resets stale manual chat backdrop overrides so the Place Stage takes over cleanly;
      // subsequent ambience/weather/mood tweaks still layer on top.
      backdrops.set(ctx.sessionId, 'chat', null)
      const nextScene = {
        ...(currentScene ?? { almanacId: '', where: '', characters: [] }),
        stagePlaceRef: canonical,
        ...(isLiveWorld ? { placeKey: parsed.placeKey } : {})
      }
      sessionAccess.updateScene(ctx.sessionId, nextScene)
      const placeName = String(placeEntity.Name || parsed.placeKey)
      if (isLiveWorld && currentScene?.saveId && parsed.placeKey !== currentScene.placeKey) {
        const agentSheet = currentScene.agentSheet || null
        const agentId = ctx.agentId ?? 'agent'
        recordWorldBeat(currentScene.saveId, {
          placeKey: parsed.placeKey,
          mapId: currentScene.mapId ?? undefined,
          category: 'travel',
          actor: agentSheet
            ? { kind: 'sheet', id: agentSheet, name: agentSheet }
            : { kind: 'world', id: agentId, name: 'Agent' },
          origin: { kind: 'agent', agentId, ...(agentSheet ? { asSheet: agentSheet } : {}) },
          summary: `Scene moved to ${placeName} (@place:${parsed.placeKey})`,
          details: {
            source: 'set_chat_stage',
            fromPlace: currentScene.placeKey ?? null,
            toPlace: parsed.placeKey,
            stagePlaceRef: canonical
          }
        })
      }
      const hasStage = Boolean(readPlaceStage(placeEntity))
      const modeLabel = isLiveWorld ? 'live World session' : 'standalone scene dressing'
      return `Loaded Place Stage "${placeName}" (${canonical}) as ${modeLabel}${hasStage ? '' : ' (note: this Place has no custom Stage art yet)'}.`
    }
  }
]

const factory: ModuleFactory = (sdk) =>
  class extends sdk.ToolModule {
    define(add: { add(tool: ToolDef): void }): void {
      for (const t of tools) add.add(t)
    }
  }

export default factory
