import { BUFF_TEMPLATES, CHARACTER_TEMPLATES, CLASS_TEMPLATES, ITEM_TEMPLATES, TRAIT_TEMPLATES, defTypes } from '@shared/game/defs'
import { FACTION_STANCES, type FactionStance } from '@shared/game/factions'
import { CLASS_GRANT_COSTS, classGrantCost } from '@shared/game/components'
import { knownIds } from '../../engine/tools/knownIds'
import type { JsonObjectSchema } from '../../engine/tools/schema'
import { toId } from '@shared/ids'
import { notFound } from '@shared/errors'
import { getSheet, sheetIds } from '../../engine/library/sheets'
import { ToolError, type ToolDef } from '../../engine/tools/types'
import { paramsSchema } from '../../engine/tools/effectSchema'
import { checkKeys, registerSchemaSource } from '../../engine/tools/schemaSources'
import { almanacs } from '../../engine/almanac/store'
import { factions } from '../../engine/factions/store'
import { startBattle } from '../../engine/worlds/battle'
import { worldEvents } from '../../engine/worlds/events'
import { evaluateWorldSimulation } from '../../engine/worlds/simulation'
import { worlds } from '../../engine/worlds/store'
import { MapAreaError, readMapArea } from '../../engine/maps/areaRead'
import { noteFailure } from '../../engine/util/report'
import {
  applyCharacterBuff,
  awardCharacterXp,
  changeResource,
  equipCharacterItem,
  giveItem,
  describeGameThing,
  inspectCharacterGame,
  joinCharacter,
  leaveCharacter,
  removeCharacterBuff,
  setCharacterClass,
  setCharacterTrait,
  takeItem,
  triggerStoryMoment,
  unequipCharacterSlot,
  useAbility,
  useCharacterItem
} from './characters'
import { gameDefs } from './store'
import { saves } from '../../engine/worlds/saves'
import { sideOf } from '../../engine/effects/run'
import { advanceWorldTime, performRest } from '../../engine/worlds/time'
import { enterByDoor, leavePlace, walkParty } from '../../engine/worlds/partyWalk'
import { takeBackCrossing } from '../../engine/worlds/crossing'
import { crossAsAsked } from '../../engine/worlds/crossing/request'
import { describeWorldLayers } from '../../engine/worlds/worldLayers'
import { paramSchema, type ParamJsonSchema } from '@shared/game/core/paramKinds'
import { destinationClasses } from '@shared/game/crossing'
import { addWorldLayer, changeWorldLayer, removeWorldLayer, withMapOnLayer } from '@shared/worldLayers'
import { restockShop, setShopDiscount } from '../../engine/worlds/shops'

const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')
const WAITING = 'Something there has them wait. They go on once it lets them.'

/** Every kind of destination and its fields, as one object an agent fills in. */
function destinationSchema(): ParamJsonSchema {
  const classes = destinationClasses()
  const fields: Record<string, ParamJsonSchema> = {}
  for (const Class of classes) {
    for (const [key, spec] of Object.entries(Class.PARAMS)) {
      const known = fields[key]?.description
      fields[key] = { ...paramSchema(spec), description: `${known ? `${String(known)} ` : ''}For ${Class.type}: ${spec.description}` }
    }
  }
  return {
    type: 'object',
    properties: { type: { type: 'string', enum: classes.map((c) => c.type), description: classes.map((c) => `${c.type}: ${c.DESCRIPTION}`).join(' ') }, ...fields },
    required: ['type']
  }
}
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** The world's game in play; a world with none is a missing thing. */
function currentSave(world: string) {
  const save = saves.current(world)
  if (!save) throw notFound(new ToolError(`There is no save of ${world}`))
  return save
}

function journalForSheet(sheetRef: string, text: string): void {
  try {
    const s = getSheet(sheetRef)
    const save = s.save ? saves.read(s.save) : null
    if (save && worlds.exists(save.world)) {
      worlds.addJourney(save.world, s.id, 'action', text)
    }
  } catch (err) {
    noteFailure(err, 'worlds', 'Could not journal character milestone')
  }
}

function almanacRecordForSheet(sheetRef: string, title: string, summary: string, detail?: string): void {
  try {
    const s = getSheet(sheetRef)
    const save = s.save ? saves.read(s.save) : null
    if (!save?.almanacId) return
    const where = save.characters[s.id]?.where || s.story.where || ''
    almanacs.recordEntry(save.almanacId, {
      kind: 'milestone',
      title,
      summary,
      outcome: detail || summary,
      who: [`@sheet:${s.id}`],
      where
    })
  } catch (err) {
    noteFailure(err, 'almanac', 'Could not record story trigger to Almanac')
  }
}

function resolveSpeaker(ref: string): { sheet: string; name: string } {
  const clean = ref.replace(/^@?sheet:/i, '').trim()
  if (!clean) return { sheet: '', name: 'Character' }
  try {
    const s = getSheet(clean)
    return { sheet: s.id, name: s.title || s.id }
  } catch {
    const lower = clean.toLowerCase()
    for (const { id } of sheetIds()) {
      try {
        const s = getSheet(id)
        if (s.id.toLowerCase() === lower || s.title.toLowerCase() === lower) {
          return { sheet: s.id, name: s.title || s.id }
        }
      } catch {
        // Ignore unreadable sheet
      }
    }
    return { sheet: toId(clean), name: clean }
  }
}

async function promptPendingOffers(
  sheet: string,
  offers: Array<{ classId: string; label: string; prompt: string }>,
  ctx: Parameters<ToolDef['execute']>[1]
): Promise<string[]> {
  const accepted: string[] = []
  for (const offer of offers) {
    const ok = await ctx.ui.ask('confirm', {
      message: `${offer.prompt} (${offer.label})`,
      confirmLabel: 'Unlock Class',
      cancelLabel: 'Save for Later'
    })
    if (ok === true) {
      setCharacterClass(sheet, { action: 'accept_offer', classId: offer.classId, reason: 'clutch_confirm' })
      accepted.push(offer.label)
    }
  }
  return accepted
}

function setClassParams(classId: Record<string, unknown>): JsonObjectSchema {
  return {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet id or name' },
      action: { enum: ['add', 'remove', 'level', 'accept_offer', 'dismiss_offer'], description: 'Operation to perform' },
      classId,
      level: { type: ['number', 'null'], description: 'Class level to grant at (add, accept_offer; default 1) or set to (level; default +1)' },
      cost: { enum: [...CLASS_GRANT_COSTS.map((c) => c.id), null], description: `${CLASS_GRANT_COSTS.map((c) => `${c.id}: ${c.hint}`).join('. ')}. Default free for add, spend for level` },
      bypassConditions: { type: ['boolean', 'null'], description: 'Bypass unlock conditions (DM/override)' },
      reason: { type: ['string', 'null'], description: 'Optional reason logged to the Story Sheet' }
    },
    required: ['sheet', 'action', 'classId']
  }
}

const GAME_DEF_SCOPE = 'game_def'

registerSchemaSource({
  id: GAME_DEF_SCOPE,
  entries: (on) =>
    on('game')
      ? defTypes().map((t) => ({ name: t.kind ?? t.type, summary: t.description, params: { type: 'object' as const, properties: { notes: { type: ['string', 'null'] }, values: paramsSchema(t.params) } } }))
      : []
})

export const gameTools: ToolDef[] = [
  {
    name: 'award_xp',
    group: 'game',
    needsWorkspace: false,
    description:
      'Award XP to a character. XP raises the character level; with one class the level goes to it, with several it waits as an unspent level (spend with set_character_class action level). Prompts the user if a clutch class unlock triggers.',
    params: {
      type: 'object',
      properties: {
        sheet: { type: 'string', description: 'Character sheet id or name' },
        amount: { type: 'number', description: 'Positive XP amount to award' },
        reason: { type: ['string', 'null'], description: 'Reason logged to the character Story Sheet' }
      },
      required: ['sheet', 'amount']
    },
    async execute(params, ctx) {
      const sheet = str(params.sheet)
      const amount = Math.round(num(params.amount, 0))
      const reason = str(params.reason) || undefined
      const res = awardCharacterXp(sheet, { amount, reason })
      journalForSheet(sheet, `Gained ${res.gained} XP${reason ? ` (${reason})` : ''}`)
      const accepted = await promptPendingOffers(sheet, res.offers, ctx)
      const extra = accepted.length ? ` Unlocked classes: ${accepted.join(', ')}.` : ''
      const pending = res.offers.length - accepted.length
      const pendingNote = pending > 0 ? ` ${pending} clutch class offer(s) waiting in the Classes panel.` : ''
      const unspentNote = res.unspent > 0 ? ` ${res.unspent} unspent level(s) to put into a class.` : ''
      return `Awarded ${res.gained} XP (Level ${res.level}, ${res.xp} XP toward next).${unspentNote}${extra}${pendingNote}`
    }
  },
  {
    name: 'set_character_class',
    group: 'game',
    needsWorkspace: false,
    description:
      'Grant (at any level), permanently remove, set the level of, or accept/dismiss a clutch unlock offer for a character class or specialization.',
    params: setClassParams({ type: 'string', description: 'Class template id' }),
    forAgent: () => ({ params: setClassParams(knownIds('Class template id', gameDefs.list(CLASS_TEMPLATES).map((d) => d.id))) }),
    async execute(params) {
      const sheet = str(params.sheet)
      const cost = classGrantCost(params.cost)
      const res = setCharacterClass(sheet, {
        action: str(params.action) as 'add' | 'remove' | 'level' | 'accept_offer' | 'dismiss_offer',
        classId: str(params.classId),
        level: typeof params.level === 'number' ? params.level : undefined,
        cost,
        bypassConditions: params.bypassConditions === true,
        reason: str(params.reason) || undefined
      })
      journalForSheet(sheet, res.message)
      return res.message
    }
  },
  {
    name: 'set_character_trait',
    group: 'game',
    needsWorkspace: false,
    description: 'Grant, remove, or reset cooldown/uses on an innate passive trait for a character.',
    params: {
      type: 'object',
      properties: {
        sheet: { type: 'string', description: 'Character sheet id or name' },
        action: { enum: ['add', 'remove', 'reset'], description: 'Operation to perform' },
        traitId: { type: 'string', description: 'Trait template id' },
        permanent: { type: ['boolean', 'null'], description: 'Keep this trait even if a granting class is lost' },
        reason: { type: ['string', 'null'], description: 'Optional reason logged to the Story Sheet' }
      },
      required: ['sheet', 'action', 'traitId']
    },
    forAgent: () => {
      const ids = gameDefs.list(TRAIT_TEMPLATES).map((d) => d.id)
      return {
        params: {
          type: 'object',
          properties: {
            sheet: { type: 'string', description: 'Character sheet id or name' },
            action: { enum: ['add', 'remove', 'reset'], description: 'Operation to perform' },
            traitId: knownIds('Trait template id', ids),
            permanent: { type: ['boolean', 'null'], description: 'Keep this trait even if a granting class is lost' },
            reason: { type: ['string', 'null'], description: 'Optional reason logged to the Story Sheet' }
          },
          required: ['sheet', 'action', 'traitId']
        }
      }
    },
    async execute(params) {
      const sheet = str(params.sheet)
      const res = setCharacterTrait(sheet, {
        action: str(params.action) as 'add' | 'remove' | 'reset',
        traitId: str(params.traitId),
        permanent: params.permanent === true,
        reason: str(params.reason) || undefined
      })
      journalForSheet(sheet, res.message)
      return res.message
    }
  },
  {
    name: 'story_trigger',
    group: 'game',
    needsWorkspace: false,
    description:
      'Trigger a story moment signal on a character, log it to their Story Sheet, re-check class restrictions, and prompt any clutch class unlocks.',
    params: {
      type: 'object',
      properties: {
        sheet: { type: 'string', description: 'Character sheet id or name' },
        tag: { type: ['string', 'null'], description: 'Story flag/tag key for condition checks' },
        summary: { type: 'string', description: 'Short headline recorded to the character Story Sheet' },
        detail: { type: ['string', 'null'], description: 'Optional detailed description of the story moment' },
        flags: { type: ['object', 'null'], description: 'Optional story flag key-value map evaluated against conditions' }
      },
      required: ['sheet', 'summary']
    },
    async execute(params, ctx) {
      const sheet = str(params.sheet)
      const summary = str(params.summary)
      const detail = str(params.detail) || undefined
      const res = triggerStoryMoment(sheet, {
        tag: str(params.tag) || undefined,
        summary,
        detail,
        flags: params.flags && typeof params.flags === 'object' ? (params.flags as Record<string, unknown>) : undefined
      })
      almanacRecordForSheet(sheet, summary, summary, detail)
      const accepted = await promptPendingOffers(sheet, res.offers, ctx)
      const offerNote = res.offers.length
        ? ` Triggered ${res.offers.length} clutch unlock offer(s)${accepted.length ? ` (unlocked: ${accepted.join(', ')})` : ''}.`
        : ''
      return `Logged story moment (${res.logged} Story Sheet entry).${offerNote}`
    }
  },
  {
    name: 'character_speak',
    group: 'game',
    needsWorkspace: false,
    description: 'Have a character speak dialogue aloud in the current scene.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        character: { type: 'string', description: 'Character sheet id or name' },
        dialogue: { type: 'string', description: 'Exact words the character speaks aloud' }
      },
      required: ['world', 'character', 'dialogue']
    },
    async execute(params, ctx) {
      const world = str(params.world)
      const dialogue = str(params.dialogue)
      if (!world) throw new ToolError('world is required')
      if (!dialogue) throw new ToolError('dialogue cannot be empty')
      const speaker = resolveSpeaker(str(params.character))
      ctx.viewEvents?.([{ kind: 'speak', data: { sheet: speaker.sheet, name: speaker.name, dialogue } }], speaker.name, world)
      return `${speaker.name}: "${dialogue}"`
    }
  },
  {
    name: 'offer_choices',
    group: 'game',
    needsWorkspace: false,
    description: 'Push contextual clickable decision choices or skill checks into the active Play View Conversation Window. Clears automatically after the player responds.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        choices: {
          type: 'array',
          description: 'Situational choices to present to the player',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              label: { type: 'string', description: 'Choice text shown on the button' },
              check: {
                type: ['object', 'null'],
                properties: {
                  stat: { type: 'string', description: 'Optional skill or attribute check (e.g. persuasion, intimidation, insight, STR)' },
                  dc: { type: 'number', description: 'Difficulty Class' }
                }
              }
            },
            required: ['label']
          }
        }
      },
      required: ['world', 'choices']
    },
    async execute(params, ctx) {
      const world = str(params.world)
      const choices = Array.isArray(params.choices) ? params.choices : []
      if (!world) throw new ToolError('world is required')
      ctx.viewEvents?.([{ kind: 'offer_choices', data: { choices } }], 'Choices', world)
      return choices.length ? `Offered ${choices.length} contextual choice(s) in Play View.` : 'Cleared offered choices.'
    }
  },
  {
    name: 'world_shop',
    group: 'game',
    needsWorkspace: false,
    description: 'Open a merchant shop inside Play View, force a restock, or adjust a merchant\'s discount/markup.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        action: { enum: ['open', 'restock', 'set_discount'], description: 'Shop operation' },
        shopKey: { type: 'string', description: 'Unique shop identifier (e.g. npc:blacksmith or dock_market)' },
        title: { type: ['string', 'null'], description: 'Shop display title for open' },
        merchantSheet: { type: ['string', 'null'], description: 'Optional merchant character sheet/NPC id' },
        tableId: { type: ['string', 'null'], description: 'Loot table id for stock rolling' },
        buyRate: { type: ['number', 'null'], description: 'Buy price multiplier (default 1)' },
        sellRate: { type: ['number', 'null'], description: 'Sell price multiplier (default 0.5)' },
        discountBonus: { type: ['number', 'null'], description: 'Price adjustment for set_discount (-0.5 to 0.5; positive is cheaper for player)' }
      },
      required: ['world', 'action', 'shopKey']
    },
    async execute(params, ctx) {
      const world = str(params.world)
      const action = str(params.action)
      const shopKey = str(params.shopKey)
      if (!world || !shopKey) throw new ToolError('world and shopKey are required')
      if (action === 'restock') {
        const res = restockShop({ world, shopKey, tableId: str(params.tableId) || undefined })
        return `Restocked shop "${shopKey}" (${res.stock.length} item lines).`
      }
      if (action === 'set_discount') {
        const bonus = typeof params.discountBonus === 'number' ? params.discountBonus : 0.1
        const res = setShopDiscount({ world, shopKey, discountBonus: bonus })
        return `Updated shop "${shopKey}" discount to ${Math.round(res.discountBonus * 100)}%.`
      }
      ctx.viewEvents?.(
        [
          {
            kind: 'open_shop',
            data: {
              shopKey,
              title: str(params.title) || shopKey,
              merchantSheet: str(params.merchantSheet) || null,
              table: str(params.tableId),
              buyRate: typeof params.buyRate === 'number' ? params.buyRate : 1,
              sellRate: typeof params.sellRate === 'number' ? params.sellRate : 0.5
            }
          }
        ],
        str(params.title) || 'Shop',
        world
      )
      return `Opened shop "${str(params.title) || shopKey}" in Play View.`
    }
  },
  {
    name: 'world_flag',
    group: 'game',
    needsWorkspace: false,
    description: 'Read, set, or clear a world flag (save.flags) or map-object flag (save.thingFlags). Automatically evaluates dependent World Events, map layers, and spawners.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        action: { enum: ['get', 'set', 'clear'], description: 'Operation to perform' },
        flag: { type: 'string', description: 'Flag key (e.g. quest_bandits_cleared, harbor_blockade)' },
        value: { type: ['string', 'number', 'boolean', 'null'], description: 'Flag value for set (defaults to true)' },
        thingKey: { type: ['string', 'null'], description: 'Optional placed object key for per-object thingFlags' }
      },
      required: ['world', 'action', 'flag']
    },
    async execute(params) {
      const world = str(params.world)
      const action = str(params.action)
      const flag = str(params.flag)
      const thingKey = str(params.thingKey)
      if (!world || !flag) throw new ToolError('world and flag are required')
      const save = currentSave(world)

      if (action === 'get') {
        const val = thingKey ? save.thingFlags[thingKey]?.[flag] : save.flags[flag]
        return val === undefined ? `Flag "${flag}" is unset.` : `Flag "${flag}" = ${JSON.stringify(val)}.`
      }

      if (thingKey) {
        const prev = { ...(save.thingFlags[thingKey] ?? {}) }
        if (action === 'clear') delete prev[flag]
        else prev[flag] = params.value === undefined || params.value === null ? true : (params.value as string | number | boolean)
        saves.write({ ...save, thingFlags: { ...save.thingFlags, [thingKey]: prev } })
      } else {
        const prev = { ...save.flags }
        if (action === 'clear') delete prev[flag]
        else prev[flag] = params.value === undefined || params.value === null ? true : (params.value as string | number | boolean)
        saves.write({ ...save, flags: prev })
      }
      const sim = evaluateWorldSimulation(world, `dm_flag:${flag}`)
      const extra = sim.activatedEvents.length ? ` Activated world event(s): ${sim.activatedEvents.join(', ')}.` : ''
      return action === 'clear'
        ? `Cleared flag "${flag}".${extra}`
        : `Set flag "${flag}" = ${JSON.stringify(params.value ?? true)}.${extra}`
    }
  },
  {
    name: 'world_event',
    group: 'game',
    needsWorkspace: false,
    description: 'List, create an emergent World Event mid-play, activate a dormant event, or resolve an active event with concrete world impact.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        action: { enum: ['list', 'create', 'start', 'resolve'], description: 'Operation' },
        eventId: { type: ['string', 'null'], description: 'Event id for start or resolve' },
        outcomeId: { type: ['string', 'null'], description: 'Optional specific outcome id for resolve (omit for scored fate roll)' },
        transcriptSummary: { type: ['string', 'null'], description: 'Optional summary of how the event unfolded' },
        title: { type: ['string', 'null'], description: 'Title for create' },
        premise: { type: ['string', 'null'], description: 'Premise/stakes for create' },
        tags: { type: ['array', 'null'], items: { type: 'string' }, description: 'Optional tags (e.g. ["camp_ambush"])' },
        startsActive: { type: ['boolean', 'null'], description: 'Activate immediately on create (default true)' }
      },
      required: ['world', 'action']
    },
    async execute(params) {
      const world = str(params.world)
      const action = str(params.action)
      if (!world) throw new ToolError('world is required')
      if (action === 'list') {
        const list = worldEvents.list(world)
        if (!list.length) return `No world events in "${world}".`
        return list.map((e) => `- ${e.id}: ${e.title} [${e.status}${e.resolution ? ` · ${e.resolution.outcomeLabel}` : ''}]`).join('\n')
      }
      if (action === 'create') {
        const title = str(params.title)
        if (!title) throw new ToolError('title is required for create')
        const tags = Array.isArray(params.tags) ? params.tags.map(String).filter(Boolean) : []
        const saved = worldEvents.save({
          worldId: world,
          title,
          premise: str(params.premise),
          tags,
          startsActive: params.startsActive !== false
        })
        if (params.startsActive !== false && saves.current(world)) {
          worldEvents.setStatus(saved.id, 'active', world)
        }
        return `Created world event "${saved.title}" (${saved.id}).`
      }
      const eventId = str(params.eventId)
      if (!eventId) throw new ToolError('eventId is required')
      if (action === 'start') {
        const ev = worldEvents.setStatus(eventId, 'active', world)
        return `Activated world event "${ev.title}" (${ev.id}).`
      }
      const resolved = worldEvents.resolve(eventId, {
        worldId: world,
        outcomeId: str(params.outcomeId) || null,
        transcriptSummary: str(params.transcriptSummary) || null
      })
      evaluateWorldSimulation(world, `dm_event_resolved:${eventId}`)
      return `Resolved world event "${resolved.title}" with outcome "${resolved.resolution?.outcomeLabel ?? 'Complete'}".`
    }
  },
  {
    name: 'world_faction',
    group: 'game',
    needsWorkspace: false,
    description: 'Update a faction\'s stance or power in the active save (affects shop prices, combat hostility, and World Event odds).',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        factionId: { type: 'string', description: 'Faction id or name' },
        action: { enum: ['set_stance', 'update_power'], description: 'Operation' },
        stance: { type: ['string', 'null'], enum: [...FACTION_STANCES, null], description: 'New stance for set_stance' },
        delta: { type: ['number', 'null'], description: 'Power delta (e.g. +10 or -15) for update_power' },
        setPower: { type: ['number', 'null'], description: 'Exact power value for update_power' }
      },
      required: ['world', 'factionId', 'action']
    },
    async execute(params) {
      const world = str(params.world)
      const factionId = str(params.factionId)
      const action = str(params.action)
      if (!world || !factionId) throw new ToolError('world and factionId are required')
      const current = factions.get(factionId, world, 'play')
      if (action === 'set_stance') {
        const stance = str(params.stance)
        if (!(FACTION_STANCES as readonly string[]).includes(stance)) {
          throw new ToolError(`Invalid stance "${stance}".`)
        }
        factions.updateInSave(world, current.id, { defaultStance: stance as FactionStance })
        evaluateWorldSimulation(world, `dm_faction_stance:${current.id}`, { skipSpawners: true })
        return `Set faction "${current.name}" stance to ${stance}.`
      }
      const nextPower =
        typeof params.setPower === 'number' && Number.isFinite(params.setPower)
          ? params.setPower
          : (current.power ?? 0) + (typeof params.delta === 'number' && Number.isFinite(params.delta) ? params.delta : 0)
      factions.updateInSave(world, current.id, { power: nextPower })
      evaluateWorldSimulation(world, `dm_faction_power:${current.id}`, { skipSpawners: true })
      return `Updated faction "${current.name}" power to ${nextPower}.`
    }
  },
  {
    name: 'world_map_layer',
    group: 'game',
    needsWorkspace: false,
    description: 'Show, hide, open (passable), or block (solid) one layer of a map (tiles, picture or group, in any map layer) live in the active save (e.g. secret doors, lowered bridges, barricades).',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        mapId: { type: ['string', 'null'], description: 'Optional map id (defaults to the World’s main map)' },
        layerId: { type: 'string', description: 'Layer id' },
        mode: { enum: ['show', 'hide', 'open', 'block'], description: 'Layer state change' }
      },
      required: ['world', 'layerId', 'mode']
    },
    async execute(params) {
      const world = str(params.world)
      const layerId = str(params.layerId)
      const mode = str(params.mode)
      const save = currentSave(world)
      const targetMap = str(params.mapId) || worlds.mainMap(world) || ''
      if (!targetMap || !layerId) throw new ToolError('mapId and layerId are required')

      const prevMap = save.mapLayers?.[targetMap] ?? {}
      const prevLayer = prevMap[layerId] ?? {}
      const patch =
        mode === 'show'
          ? { visible: true }
          : mode === 'hide'
            ? { visible: false }
            : mode === 'open'
              ? { solid: false }
              : { solid: true }
      saves.write({
        ...save,
        mapLayers: {
          ...(save.mapLayers ?? {}),
          [targetMap]: {
            ...prevMap,
            [layerId]: { ...prevLayer, ...patch }
          }
        }
      })
      return `Updated layer "${layerId}" on map "${targetMap}" (${mode}).`
    }
  },
  {
    name: 'read_map_area',
    group: 'game',
    needsWorkspace: false,
    description: 'Read an area of one map layer of a map, in its tiles: its terrain shares and objects, and its tiles one by one when the area is at most 32×32.',
    params: {
      type: 'object',
      properties: {
        map: { type: 'string', description: 'Map id' },
        world: { type: ['string', 'null'], description: "World id, to read that world's copy of the map" },
        layer: { type: ['string', 'null'], description: 'Map layer id; leave out when the map has one map layer' },
        column: { type: 'integer', minimum: 0 },
        row: { type: 'integer', minimum: 0 },
        columns: { type: 'integer', minimum: 1 },
        rows: { type: 'integer', minimum: 1 }
      },
      required: ['map', 'column', 'row', 'columns', 'rows']
    },
    async execute(params) {
      const map = str(params.map)
      const layer = str(params.layer) || null
      if (!map) throw new ToolError('map is required')
      const whole = (v: unknown, least: number) => Math.max(least, Math.floor(num(v, least)))
      try {
        return readMapArea(map, str(params.world) || null, layer, { column: whole(params.column, 0), row: whole(params.row, 0), columns: whole(params.columns, 1), rows: whole(params.rows, 1) })
      } catch (err) {
        if (err instanceof MapAreaError) throw new ToolError(err.message)
        throw err
      }
    }
  },
  {
    name: 'world_battle',
    group: 'game',
    needsWorkspace: false,
    description: 'Start a turn-based combat encounter in Play View when roleplay escalates to violence.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        mapId: { type: ['string', 'null'], description: 'Optional map id (defaults to map where the party stands)' },
        initiatorId: { type: ['string', 'null'], description: 'Initiating party character sheet id (defaults to party leader)' },
        targetIds: { type: 'array', items: { type: 'string' }, description: 'Hostile NPC/creature actor ids to engage' }
      },
      required: ['world', 'targetIds']
    },
    async execute(params) {
      const world = str(params.world)
      const targetIds = Array.isArray(params.targetIds) ? params.targetIds.map(String).filter(Boolean) : []
      if (!world || !targetIds.length) throw new ToolError('world and non-empty targetIds are required')
      const save = currentSave(world)
      const initiatorId = str(params.initiatorId) || save.party?.[0] || Object.keys(save.characters)[0] || ''
      if (!initiatorId) throw new ToolError('No party character found to enter battle.')
      const mapId =
        str(params.mapId) ||
        Object.keys(save.stand).find((m) => Boolean(save.stand[m]?.[initiatorId])) ||
        worlds.mainMap(world) ||
        ''
      if (!mapId) throw new ToolError('No map found for battle.')
      const updated = startBattle({ world, map: mapId, initiatorId, targetIds })
      return `Started battle (${updated.battle?.queue.length ?? 0} combatants) on map "${mapId}".`
    }
  },
  {
    name: 'advance_time',
    group: 'game',
    needsWorkspace: false,
    description: 'Move a world\'s game clock on when in-world time passes (travel, searching, waiting, sleeping).',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        minutes: { type: 'number', description: 'Minutes that pass' }
      },
      required: ['world', 'minutes']
    },
    async execute(params) {
      const minutes = Number(params.minutes)
      if (!(minutes > 0)) throw new ToolError('minutes must be more than 0')
      const save = currentSave(str(params.world))
      advanceWorldTime(save.id, minutes * 60, 'agent', Object.keys(save.characters))
      return `${minutes} min passed.`
    }
  },
  {
    name: 'walk_party',
    group: 'game',
    needsWorkspace: false,
    description: 'Walk the party in a world to a spot in the map layer they are in. Time passes for the walk. Fails when no route reaches it.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        x: { type: 'number', description: 'Spot x, in map layer pixels' },
        y: { type: 'number', description: 'Spot y, in map layer pixels' }
      },
      required: ['world', 'x', 'y']
    },
    async execute(params) {
      const x = Number(params.x)
      const y = Number(params.y)
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ToolError('x and y must be numbers')
      const walked = walkParty(str(params.world), { x, y })
      return `The party walked to (${Math.round(walked.at.x)}, ${Math.round(walked.at.y)}) on ${walked.map} (map layer ${walked.layer}) in ${Math.round(walked.seconds / 60)} min.`
    }
  },
  {
    name: 'enter_place',
    group: 'game',
    needsWorkspace: false,
    description: 'Walk the party in a world to a place\'s door and go in. Then walk_party moves them to a spot inside. Fails when no route reaches the door.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        place: { type: 'string', description: 'Place key' },
        door: { type: ['string', 'null'], description: 'Door id (defaults to the place\'s first door)' }
      },
      required: ['world', 'place']
    },
    async execute(params) {
      const res = enterByDoor(str(params.world), str(params.place), str(params.door) || undefined)
      return res.mode === 'held' ? WAITING : (res.message ?? `Entered ${res.placeName}.`)
    }
  },
  {
    name: 'leave_place',
    group: 'game',
    needsWorkspace: false,
    description: 'Take the party in a world back out of the place they are inside, the way they came in.',
    params: {
      type: 'object',
      properties: { world: { type: 'string', description: 'World id' } },
      required: ['world']
    },
    async execute(params) {
      const res = leavePlace(str(params.world))
      return res.mode === 'held' ? WAITING : (res.message ?? `Left ${res.placeName}.`)
    }
  },
  {
    name: 'send_to',
    group: 'game',
    needsWorkspace: false,
    description: 'Send people in a world somewhere without walking there. What is there may refuse, redirect or hold them; when refused, nobody moves.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        who: { type: ['array', 'null'], items: { type: 'string' }, description: 'Character or NPC ids (defaults to the party)' },
        destination: destinationSchema()
      },
      required: ['world', 'destination']
    },
    async execute(params) {
      const went = crossAsAsked({ world: str(params.world), who: Array.isArray(params.who) ? params.who.map(String) : undefined, to: params.destination }, { show: true })
      if (went.state === 'held') return WAITING
      return [`${went.people.map((p) => p.who).join(', ')} went to ${went.to}. Crossing id: ${went.id}`, ...went.outcome.lines].join('\n')
    }
  },
  {
    name: 'take_back_send',
    group: 'game',
    needsWorkspace: false,
    description: 'Undo a send_to: everyone it moved stands where they were. Time that passed stays spent.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        crossing: { type: 'string', description: 'Crossing id send_to gave' }
      },
      required: ['world', 'crossing']
    },
    async execute(params) {
      const back = takeBackCrossing(str(params.world), str(params.crossing))
      return `${back.people.map((p) => p.who).join(', ')} went back.`
    }
  },
  {
    name: 'list_world_layers',
    group: 'game',
    needsWorkspace: false,
    description: 'List a world\'s world layers (whole sets of maps stacked above and below each other, not map editor layers): each layer\'s maps, the place doors joining layers, and which layer the party is on. Cross layers with enter_place and leave_place.',
    params: {
      type: 'object',
      properties: { world: { type: 'string', description: 'World id' } },
      required: ['world']
    },
    async execute(params) {
      return describeWorldLayers(str(params.world))
    }
  },
  {
    name: 'set_main_map',
    group: 'game',
    needsWorkspace: false,
    description: 'Make one of a world\'s maps its main map: the one used wherever no map is named.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        map: { type: 'string', description: 'Map id' }
      },
      required: ['world', 'map']
    },
    async execute(params) {
      const { name, mainMap } = worlds.setMainMap(str(params.world), str(params.map))
      return `The main map of ${name} is ${mainMap}.`
    }
  },
  {
    name: 'save_world_layer',
    group: 'game',
    needsWorkspace: false,
    description: 'Make a world layer, or rename it or change its depth. Depth: 0 ground, negative below, positive above; equal depths sit beside each other.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        layer: { type: ['string', 'null'], description: 'World layer id to change; leave out to make one' },
        name: { type: ['string', 'null'], description: 'Name (needed to make one)' },
        depth: { type: ['integer', 'null'], description: 'Depth (defaults to 0 when making one)' }
      },
      required: ['world']
    },
    async execute(params) {
      const world = str(params.world)
      const layers = worlds.worldLayers(world)
      const id = str(params.layer)
      const depth = typeof params.depth === 'number' ? params.depth : undefined
      const name = str(params.name)
      const next = id ? changeWorldLayer(layers, id, { ...(name ? { name } : {}), ...(depth !== undefined ? { depth } : {}) }) : addWorldLayer(layers, name, depth ?? 0)
      worlds.saveWorldLayers(world, next)
      return describeWorldLayers(world)
    }
  },
  {
    name: 'delete_world_layer',
    group: 'game',
    needsWorkspace: false,
    description: 'Delete a world layer. Its maps stay in the world, on no layer.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        layer: { type: 'string', description: 'World layer id' }
      },
      required: ['world', 'layer']
    },
    async execute(params) {
      const world = str(params.world)
      const layers = worlds.worldLayers(world)
      const id = str(params.layer)
      if (!layers.some((l) => l.id === id)) throw new ToolError(`There is no world layer "${id}". list_world_layers lists them.`)
      worlds.saveWorldLayers(world, removeWorldLayer(layers, id))
      return describeWorldLayers(world)
    }
  },
  {
    name: 'move_map_to_world_layer',
    group: 'game',
    needsWorkspace: false,
    description: 'Put one of a world\'s maps on a world layer, or on none.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        map: { type: 'string', description: 'Map id' },
        layer: { type: ['string', 'null'], description: 'World layer id; null for none' }
      },
      required: ['world', 'map']
    },
    async execute(params) {
      const world = str(params.world)
      worlds.saveWorldLayers(world, withMapOnLayer(worlds.worldLayers(world), str(params.map), str(params.layer) || null))
      return describeWorldLayers(world)
    }
  },
  {
    name: 'short_rest',
    group: 'game',
    needsWorkspace: false,
    description: 'The party in a world takes a short rest (1 h). Characters may spend hit dice to heal. Pass safe=false for camping in unsafe wilderness (rolls ambush check).',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        hitDice: { type: 'object', additionalProperties: { type: 'number' }, description: 'Character sheet id to hit dice spent' },
        safe: { type: ['boolean', 'null'], description: 'True when resting in a safe location (skips ambush roll). Defaults to true for DM calls.' },
        ambushChance: { type: ['number', 'null'], description: 'Optional ambush chance (0-1) when safe=false' }
      },
      required: ['world']
    },
    async execute(params) {
      const save = currentSave(str(params.world))
      const raw = params.hitDice && typeof params.hitDice === 'object' ? (params.hitDice as Record<string, unknown>) : {}
      const party = save.party?.length ? save.party : Object.keys(save.characters)
      const res = performRest(save.id, {
        kind: 'short',
        sheets: party,
        hitDice: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Number(v) || 0])),
        safe: params.safe !== false,
        ambushChance: typeof params.ambushChance === 'number' ? params.ambushChance : undefined
      })
      for (const sheet of party) journalForSheet(sheet, res.ambushed ? 'Short rest interrupted by ambush' : 'Took a short rest')
      return res.message
    }
  },
  {
    name: 'long_rest',
    group: 'game',
    needsWorkspace: false,
    description: 'The party in a world takes a long rest (8 h). Set safe=true and setRespawn=true when sleeping at an inn, sanctuary, or safe camp to grant Well Rested and update the party respawn point.',
    params: {
      type: 'object',
      properties: {
        world: { type: 'string', description: 'World id' },
        safe: { type: ['boolean', 'null'], description: 'True for safe rest points (avoids camp ambushes, grants Well Rested). Defaults to true.' },
        setRespawn: { type: ['boolean', 'null'], description: 'Update the party respawn point to this location (defaults to true when safe=true).' },
        label: { type: ['string', 'null'], description: 'Name of the rest location (e.g. "The Rusty Anchor Inn")' },
        map: { type: ['string', 'null'], description: 'Optional map id for the respawn point' },
        place: { type: ['string', 'null'], description: 'Optional place key for the respawn point' },
        ambushChance: { type: ['number', 'null'], description: 'Optional ambush probability (0-1) when safe=false' }
      },
      required: ['world']
    },
    async execute(params) {
      const save = currentSave(str(params.world))
      const party = save.party?.length ? save.party : Object.keys(save.characters)
      const safe = params.safe !== false
      const setRespawn = params.setRespawn !== undefined && params.setRespawn !== null ? params.setRespawn === true : safe
      const res = performRest(save.id, {
        kind: 'long',
        sheets: party,
        safe,
        setRespawn,
        label: str(params.label) || undefined,
        map: str(params.map) || undefined,
        placeKey: str(params.place) || undefined,
        ambushChance: typeof params.ambushChance === 'number' ? params.ambushChance : undefined
      })
      for (const sheet of party) journalForSheet(sheet, res.ambushed ? 'Long rest interrupted by ambush' : `Took a long rest${str(params.label) ? ` at ${str(params.label)}` : ''}`)
      return res.message
    }
  },
  {
    name: 'thing_game_state',
    group: 'game',
    needsWorkspace: false,
    description: 'Inspect the live game state of a character (sheet) or a placed map object (world, map, object): resources, stats, classes, traits, items, buffs, abilities, and every piece it has.',
    params: {
      type: 'object',
      properties: {
        sheet: { type: ['string', 'null'], description: 'Character sheet id or name' },
        world: { type: ['string', 'null'], description: 'World id, for a placed object' },
        map: { type: ['string', 'null'], description: 'Map id the object is placed on' },
        object: { type: ['string', 'null'], description: 'Placed object id' }
      }
    },
    async execute(params) {
      const [world, map, object] = [str(params.world), str(params.map), str(params.object)]
      if (world && map && object) {
        const { entity } = sideOf(world, { placed: { map, id: object } })
        return describeGameThing(entity, entity.name)
      }
      if (!str(params.sheet)) throw new ToolError('Give sheet, or world, map and object.')
      return inspectCharacterGame(str(params.sheet))
    }
  },
  {
    name: 'character_game',
    group: 'game',
    needsWorkspace: false,
    description: 'Operate a character\'s live Game RPG components: join/leave the game, adjust Health/Mana/Stamina/resources, give/take/equip/unequip/use items, apply/remove buffs, or use abilities.',
    params: {
      type: 'object',
      properties: {
        sheet: { type: 'string', description: 'Character sheet id or name' },
        action: {
          enum: ['join', 'leave', 'resource', 'give_item', 'take_item', 'equip_item', 'unequip_slot', 'use_item', 'apply_buff', 'remove_buff', 'use_ability'],
          description: 'Runtime operation'
        },
        templateId: { type: ['string', 'null'], description: 'Character template id for join (defaults to first template)' },
        resourceId: { type: ['string', 'null'], description: 'Stat/resource id (e.g. health, mana, stamina)' },
        amount: { type: ['number', 'null'], description: 'Delta (e.g. -10 or +15) for resource, or stack count for items/buffs' },
        setValue: { type: ['number', 'null'], description: 'Exact target value for resource' },
        itemId: { type: ['string', 'null'], description: 'Game item template id or name' },
        gold: { type: ['number', 'null'], description: 'Gold delta for give_item' },
        slot: { type: ['string', 'null'], description: 'Equipment slot id (e.g. mainHand, chest, bag)' },
        buffId: { type: ['string', 'null'], description: 'Game buff template id for apply_buff/remove_buff' },
        abilityId: { type: ['string', 'null'], description: 'Ability id, uid, or name for use_ability' },
        target: { type: ['string', 'null'], description: 'Optional target character sheet id or name for use_item/use_ability' }
      },
      required: ['sheet', 'action']
    },
    forAgent: () => {
      const tpls = gameDefs.list(CHARACTER_TEMPLATES).map((d) => d.id)
      const items = gameDefs.list(ITEM_TEMPLATES).map((d) => d.id)
      const buffs = gameDefs.list(BUFF_TEMPLATES).map((d) => d.id)
      const resources = gameDefs.list('stat').filter((s) => (s as { group?: string }).group === 'resource').map((s) => s.id)
      return {
        params: {
          type: 'object',
          properties: {
            sheet: { type: 'string', description: 'Character sheet id or name' },
            action: {
              enum: ['join', 'leave', 'resource', 'give_item', 'take_item', 'equip_item', 'unequip_slot', 'use_item', 'apply_buff', 'remove_buff', 'use_ability'],
              description: 'Runtime operation'
            },
            templateId: knownIds('Character template id for join', tpls, true),
            resourceId: knownIds('Resource stat id', resources, true),
            amount: { type: ['number', 'null'], description: 'Delta for resource, or count for items' },
            setValue: { type: ['number', 'null'], description: 'Exact target value for resource' },
            itemId: knownIds('Game item template id or name', items, true),
            gold: { type: ['number', 'null'], description: 'Gold delta for give_item' },
            slot: { type: ['string', 'null'], description: 'Equipment slot id' },
            buffId: knownIds('Game buff template id', buffs, true),
            abilityId: { type: ['string', 'null'], description: 'Ability id, uid, or name for use_ability' },
            target: { type: ['string', 'null'], description: 'Optional target character sheet id or name' }
          },
          required: ['sheet', 'action']
        }
      }
    },
    async execute(params) {
      const sheet = str(params.sheet)
      const action = str(params.action)
      const amount = typeof params.amount === 'number' && Number.isFinite(params.amount) ? params.amount : undefined
      const handlers: Record<string, () => string> = {
        join: () => {
          const tpl = str(params.templateId) || gameDefs.list(CHARACTER_TEMPLATES)[0]?.id || 'adventurer'
          joinCharacter(sheet, tpl)
          return `${sheet} joined the game using template "${tpl}".`
        },
        leave: () => {
          leaveCharacter(sheet)
          return `${sheet} left the game.`
        },
        resource: () => {
          const setVal = typeof params.setValue === 'number' && Number.isFinite(params.setValue) ? params.setValue : undefined
          if (amount === undefined && setVal === undefined) throw new ToolError('Give amount or setValue for resource.')
          const r = changeResource(sheet, { resourceId: str(params.resourceId) || 'health', delta: amount, setValue: setVal })
          return `${sheet} ${r.label}: ${Math.round(r.from)} -> ${Math.round(r.to)}/${Math.round(r.max)}.`
        },
        give_item: () => {
          const item = str(params.itemId)
          const gold = typeof params.gold === 'number' && Number.isFinite(params.gold) ? Math.round(params.gold) : 0
          if (!item && gold <= 0) throw new ToolError('Give itemId or positive gold for give_item.')
          const res = giveItem(sheet, item, Math.max(1, Math.round(amount ?? 1)), gold)
          return `Gave ${sheet}${res.given ? ` ${res.given}x ${item}` : ''}${res.gold ? ` ${res.gold} gold` : ''}.`
        },
        take_item: () => {
          const item = str(params.itemId)
          if (!item) throw new ToolError('Give itemId for take_item.')
          const taken = takeItem(sheet, item, Math.max(1, Math.round(amount ?? 1)))
          return `Took ${taken}x ${item} from ${sheet}.`
        },
        equip_item: () => {
          const item = str(params.itemId)
          if (!item) throw new ToolError('Give itemId for equip_item.')
          return equipCharacterItem(sheet, item, str(params.slot) || undefined)
        },
        unequip_slot: () => {
          const slot = str(params.slot)
          if (!slot) throw new ToolError('Give slot for unequip_slot.')
          return unequipCharacterSlot(sheet, slot)
        },
        use_item: () => {
          const item = str(params.itemId)
          if (!item) throw new ToolError('Give itemId for use_item.')
          const targetSheet = str(params.target) ? getSheet(str(params.target)).id : undefined
          return useCharacterItem(sheet, item, targetSheet)
        },
        apply_buff: () => {
          const buff = str(params.buffId)
          if (!buff) throw new ToolError('Give buffId for apply_buff.')
          return applyCharacterBuff(sheet, buff)
        },
        remove_buff: () => {
          const buff = str(params.buffId)
          if (!buff) throw new ToolError('Give buffId for remove_buff.')
          return removeCharacterBuff(sheet, buff)
        },
        use_ability: () => {
          const ability = str(params.abilityId)
          if (!ability) throw new ToolError('Give abilityId for use_ability.')
          const targetId = str(params.target) ? getSheet(str(params.target)).id : null
          return useAbility(sheet, ability, targetId ? { sheet: targetId } : null, null, null, 0)
        }
      }
      const fn = handlers[action]
      if (!fn) throw new ToolError(`Unknown action "${action}".`)
      return fn()
    }
  },
  {
    name: 'save_game_def',
    group: 'game',
    needsWorkspace: false,
    description: 'Create or update any shared Game definition: class, trait, buff, item, stat, damage_type, check, slot, formula, clock, or character/creature template.',
    params: {
      type: 'object',
      properties: {
        type: { enum: defTypes().map((d) => d.kind ?? d.type), description: 'Game definition kind' },
        id: { type: ['string', 'null'], description: 'Existing id or omitted to create from name' },
        name: { type: 'string', description: 'Display name' },
        data: { type: 'object', description: `fields: inspect_schema(${GAME_DEF_SCOPE}, <type>)` }
      },
      required: ['type', 'name']
    },
    async execute(params) {
      const defType = gameDefs.typeOf(str(params.type))
      const defKind = defType.type
      const shown = defType.kind ?? defType.type
      const name = str(params.name)
      const existing = str(params.id) ? gameDefs.find(defKind, str(params.id)) : gameDefs.find(defKind, name)
      const extra = params.data && typeof params.data === 'object' && !Array.isArray(params.data) ? (params.data as Record<string, unknown>) : {}
      checkKeys(GAME_DEF_SCOPE, shown, extra)
      if (extra.values && typeof extra.values === 'object' && !Array.isArray(extra.values)) checkKeys(GAME_DEF_SCOPE, shown, extra.values as Record<string, unknown>, [], ['values'])
      const payload = {
        ...(existing ?? {}),
        ...extra,
        id: existing?.id ?? (str(params.id) || toId(name)),
        name
      }
      const saved = gameDefs.save(defKind, payload, existing?.id ?? null)
      return `${existing ? 'Updated' : 'Created'} ${shown} "${saved.name}" (${saved.id}).`
    }
  }
]
