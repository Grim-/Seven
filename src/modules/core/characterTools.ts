import { characterAvatarOf, normalizeStateKey, PICTURE_RENDERER, type Avatar } from '@shared/avatars'
import { DND_COINS, DND_CONDITIONS, DND_SKILLS, DND_STATS, blankDnd, cleanDnd, type DndStat, type Proficiency } from '@shared/dnd'
import { toId } from '@shared/ids'
import { linkFor } from '@shared/text'
import { t } from '@shared/lang'
import {
  STORY_ENTRY_KINDS,
  STORY_THREAD_KINDS,
  STORY_THREAD_STATUSES,
  newMemory,
  newSession,
  newThread,
  searchStoryItems,
  storyHitById,
  type StoryEntryKind,
  type StoryRecallHit,
  type StoryThreadKind,
  type StoryThreadStatus
} from '@shared/story'
import { findSheet, getSheet, saveSheet, setDnd, setStory } from '../../engine/library/sheets'
import { campaignOf, editHold, holdIn, holdsOf, saveHold, sheetIn } from '../../engine/library/holds'
import { grantKnowledge, knowledge, knownBy, worldsOfSheet } from '../../engine/worlds/knowledge'
import { bindingOrNull } from '../../engine/worlds/ops'
import { sessionAccess } from '../../engine/sessions/access'
import { sessionWorld } from '../../engine/worlds/chatWorld'
import { knowledgeRef, splitKnowledgeRef } from '@shared/worldKnowledge'
import { optBool, optInt, optStr, str, type ToolContext, type ToolDef } from '../../engine/tools/types'
import { closestIds, matchById, toolEmpty, toolFail, toolOk } from '../../engine/tools/reply'
import { categoryMeta, searchRelationships, type RelationshipEntry } from '@shared/relationships'
import { applyRelationshipUpsert, extractRelationshipPatch, formatRelationshipChange, setRelationshipSchema } from '../../engine/relationships'

function activeWorldOf(ctx?: ToolContext): string | null {
  if (!ctx) return null
  return bindingOrNull(ctx.agentId)?.worldId ?? sessionWorld(ctx.sessionId, ctx.agentId)
}

function sheetOf(raw: string, ctx?: ToolContext) {
  const id = findSheet(raw, activeWorldOf(ctx))
  if (!id) {
    throw toolFail({
      error: t('tool.core.sheet.missing', { raw }),
      fix: t('tool.core.sheet.missing_fix')
    })
  }
  return getSheet(id)
}

const INT = (what: string) => ({ type: ['integer', 'null'], description: what }) as const
const TEXT = (what: string) => ({ type: ['string', 'null'], description: what }) as const

const updateStats: ToolDef = {
  name: 'update_stats',
  group: 'core',
  category: 'Characters & D&D',
  needsWorkspace: false,
  intent: 'Patch a character sheet\'s core D&D attributes, hit points, armor class, speed, class, level, race, background, or alignment.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or @world:<world>/npc/<id> link' },
      race: TEXT('Race or ancestry; null keeps current'),
      class: TEXT('Class name; null keeps current'),
      level: INT('Character level (1-20); null keeps current'),
      hp: INT('Current hit points; null keeps current'),
      max_hp: INT('Maximum hit points; null keeps current'),
      ac: INT('Armor class; null keeps current'),
      speed: INT('Movement speed in feet; null keeps current'),
      str: INT('Strength score; null keeps current'),
      dex: INT('Dexterity score; null keeps current'),
      con: INT('Constitution score; null keeps current'),
      int: INT('Intelligence score; null keeps current'),
      wis: INT('Wisdom score; null keeps current'),
      cha: INT('Charisma score; null keeps current'),
      background: TEXT('Character background; null keeps current'),
      alignment: TEXT('Character alignment; null keeps current')
    },
    required: ['sheet']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const current = s.dnd ?? blankDnd()
    const given = (key: string) => params[key] !== undefined && params[key] !== null && params[key] !== ''
    const pick = <T,>(key: string, fallback: T): unknown => (given(key) ? params[key] : fallback)
    const next = cleanDnd({
      ...current,
      race: pick('race', current.race),
      cls: pick('class', current.cls),
      level: pick('level', current.level),
      background: pick('background', current.background),
      alignment: pick('alignment', current.alignment),
      hp: { ...current.hp, cur: pick('hp', current.hp.cur), max: pick('max_hp', current.hp.max) },
      ac: pick('ac', current.ac),
      speed: pick('speed', current.speed),
      stats: Object.fromEntries(Object.entries(current.stats).map(([k, v]) => [k, pick(k, v)]))
    })
    setDnd(s.id, next)
    return toolOk({
      ok: t('tool.core.stats.ok', {
        title: s.title,
        link: linkFor('sheet', s.id),
        hp: next.hp.cur,
        maxHp: next.hp.max,
        ac: next.ac,
        level: next.level
      })
    })
  }
}

function strList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of raw) {
    const val = typeof item === 'string' ? item.trim() : ''
    if (!val) continue
    const key = val.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(val)
  }
  return out
}

function mergeTags(existing?: string[], added?: string[]): string[] | undefined {
  const merged = strList([...(existing ?? []), ...(added ?? [])])
  return merged.length ? merged : undefined
}

function formatTags(tags: string[], comma = false): string {
  const clean = tags.map((x) => `#${x.replace(/^#/, '').trim()}`).filter((x) => x.length > 1)
  return clean.join(comma ? ', ' : ' ')
}

const KNOWLEDGE_FORMATTERS = new Map<StoryRecallHit['kind'], (hit: StoryRecallHit) => string>([
  [
    'knowledge',
    (hit) => {
      const lines = ['[World Knowledge]', `Context: ${hit.detail || hit.summary}`]
      if (hit.tags.length) lines.push(formatTags(hit.tags))
      return lines.join('\n')
    }
  ],
  [
    'log',
    (hit) => {
      const lines = [hit.label.includes('backstory') ? '[Backstory]' : '[Event]']
      const title = hit.label.split(' · ')[1]
      if (title && !title.startsWith('Entry ')) lines.push(title)
      lines.push(`Context: ${hit.detail || hit.summary}`)
      if (hit.outcome) lines.push(`Outcome: ${hit.outcome}`)
      if (hit.tags.length) lines.push(formatTags(hit.tags))
      return lines.join('\n')
    }
  ]
])

function formatKnowledgeHit(hit: StoryRecallHit): string {
  const custom = KNOWLEDGE_FORMATTERS.get(hit.kind)
  if (custom) return custom(hit)
  const tagPrefix = hit.tags.length ? `${formatTags(hit.tags, true)} - ` : ''
  const header = hit.label === 'backstory' ? '[Backstory]' : '[Memory]'
  const body = `${tagPrefix}${hit.summary}`
  return hit.detail ? `${header}\n${body}\n${hit.detail}` : `${header}\n${body}`
}

function formatRelationHit(sheetTitle: string, r: RelationshipEntry): string {
  const lines = [
    `[Relation: ${categoryMeta(r.category).label}]`,
    `${sheetTitle} -> ${r.target} (${r.role || r.stance})`
  ]
  if (r.ref) lines.push(`link: ${r.ref}`)
  if (r.notes) lines.push(`notes: ${r.notes}`)
  return lines.join('\n')
}

const characterSearchKnowledge: ToolDef = {
  name: 'character_search_knowledge',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  lookup: true,
  intent: 'Search a character\'s personal memories, witnessed events, backstory, and learned world knowledge by keywords, or fetch one entry in full by id. Does not search relationships (use character_recall_relation) or Agent Mind.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      keywords: {
        oneOf: [{ type: 'array', items: { type: 'string' } }, { type: 'string' }, { type: 'null' }],
        description: 'Keywords or topic string to search; null lists recent/pinned entries'
      },
      id: TEXT('Entry id to read in full; null runs keyword search')
    },
    required: ['sheet']
  },
  async execute(params, ctx) {
    const sheetRef = str(params, 'sheet')
    const s = sheetIn(sheetOf(sheetRef, ctx).id, campaignOf(ctx.sessionId))
    const memories = s.mind?.memories ?? []
    const known = knownBy(s, worldsOfSheet(s.id))
    const id = optStr(params, 'id')?.trim()
    if (id) {
      const hit = storyHitById(s.story, id, memories, [], known)
      if (!hit) {
        throw toolFail({
          error: t('tool.core.knowledge.id_missing', { id, title: s.title }),
          fix: t('tool.core.knowledge.id_fix', { sheet: s.id })
        })
      }
      return toolOk({
        ok: t('tool.core.knowledge.ok', { title: s.title, count: 1 }),
        body: formatKnowledgeHit(hit)
      })
    }

    const rawKw = params.keywords
    const query = Array.isArray(rawKw) ? strList(rawKw).join(' ') : typeof rawKw === 'string' ? rawKw.trim() : ''
    const hits = searchStoryItems(s.story, query, { includePinned: true, memories, known })
      .filter((h) => h.kind !== 'relationship')
      .slice(0, 12)
    if (!hits.length) {
      const recent = query
        ? searchStoryItems(s.story, '', { includePinned: true, memories, known })
            .filter((h) => h.kind !== 'relationship')
            .slice(0, 5)
            .map((h) => `${h.id}: ${h.summary}`)
        : []
      return toolEmpty({
        empty: t('tool.core.knowledge.empty', { title: s.title, query: query ? `"${query}"` : '(any)' }),
        nearest: recent,
        fix: t('tool.core.knowledge.empty_fix', { sheet: s.id })
      })
    }
    return toolOk({
      ok: t('tool.core.knowledge.ok', { title: s.title, count: hits.length }),
      body: hits.map(formatKnowledgeHit).join('\n\n')
    })
  }
}

const characterRecallRelation: ToolDef = {
  name: 'character_recall_relation',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  lookup: true,
  intent: 'Look up a character\'s recorded relationships (people, places, things, factions, concepts, or events) by keywords, links, or relation ids.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      keywords_or_ids: {
        oneOf: [{ type: 'array', items: { type: 'string' } }, { type: 'string' }, { type: 'null' }],
        description: 'Keywords, names, @kind:<id> links, or relation ids; null lists top relationships'
      }
    },
    required: ['sheet']
  },
  async execute(params, ctx) {
    const s = sheetIn(sheetOf(str(params, 'sheet'), ctx).id, campaignOf(ctx.sessionId))
    const relationships = s.relationships ?? []
    if (!relationships.length) {
      return toolEmpty({
        empty: t('tool.core.relation.none', { title: s.title }),
        fix: t('tool.core.relation.none_fix')
      })
    }
    const raw = params.keywords_or_ids
    const terms = Array.isArray(raw) ? strList(raw) : typeof raw === 'string' && raw.trim() ? [raw.trim()] : []
    let matched: RelationshipEntry[]
    if (!terms.length) {
      matched = [...relationships].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt).slice(0, 12)
    } else {
      const byId = new Map<string, RelationshipEntry>()
      for (const term of terms) {
        const direct = relationships.find((r) => toId(r.id) === toId(term) || (r.ref && toId(r.ref) === toId(term)))
        if (direct) byId.set(direct.id, direct)
      }
      const query = terms.join(' ')
      for (const { entry } of searchRelationships(relationships, query, { includePinned: true })) {
        if (!byId.has(entry.id)) byId.set(entry.id, entry)
      }
      matched = [...byId.values()].slice(0, 12)
    }
    if (!matched.length) {
      const sample = [...relationships]
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt)
        .slice(0, 6)
        .map((r) => `${r.id}: ${r.target} (${categoryMeta(r.category).label}${r.role ? `, ${r.role}` : ''})`)
      return toolEmpty({
        empty: t('tool.core.relation.empty', { title: s.title, query: `"${terms.join(' ')}"` }),
        nearest: sample,
        fix: t('tool.core.relation.empty_fix', { sheet: s.id })
      })
    }
    return toolOk({
      ok: t('tool.core.relation.ok', { title: s.title, count: matched.length }),
      body: matched.map((r) => formatRelationHit(s.title, r)).join('\n\n')
    })
  }
}

const characterLearnMemory: ToolDef = {
  name: 'character_learn_memory',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  intent: 'Record a new additive personal memory on a character sheet.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      summary: { type: 'string', description: 'One-sentence summary of the memory' },
      tags: { type: ['array', 'null'], items: { type: 'string' }, description: 'Topic/trigger keywords; null leaves untagged' },
      where: TEXT('Location or @place:<id> link; null omits'),
      who: { type: ['array', 'null'], items: { type: 'string' }, description: 'Involved character names or links; null omits' },
      detail: TEXT('Optional fuller recollection; null omits')
    },
    required: ['sheet', 'summary']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const summary = str(params, 'summary').trim()
    const campaign = campaignOf(ctx.sessionId)
    const entry = newMemory({
      category: 'memory',
      summary,
      detail: optStr(params, 'detail')?.trim(),
      where: optStr(params, 'where')?.trim(),
      who: strList(params.who),
      tags: strList(params.tags),
      pinned: false
    })
    editHold(s.id, campaign, (h) => ({ ...h, memories: [...h.memories, entry] }))
    return toolOk({
      ok: t('tool.core.memory.ok', { id: entry.id, title: s.title, link: linkFor('sheet', s.id), summary: entry.summary })
    })
  }
}

const characterLearnEvent: ToolDef = {
  name: 'character_learn_event',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  intent: 'Append a witnessed or experienced event to a character\'s chronicle.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      title: { type: 'string', description: 'Short event title' },
      context: { type: 'string', description: 'Summary of what happened' },
      outcome: TEXT('Consequence or result; null omits'),
      where: TEXT('Location or @place:<id> link; null omits'),
      who: { type: ['array', 'null'], items: { type: 'string' }, description: 'Involved participants; null omits' },
      tags: { type: ['array', 'null'], items: { type: 'string' }, description: 'Topic/trigger keywords; null omits' },
      kind: { type: ['string', 'null'], enum: [...STORY_ENTRY_KINDS, null], description: `Event kind (${STORY_ENTRY_KINDS.join(' | ')}); null defaults to "scene"` }
    },
    required: ['sheet', 'title', 'context']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const title = str(params, 'title').trim()
    const context = str(params, 'context').trim()
    const rawKind = optStr(params, 'kind')?.trim()
    let kind: StoryEntryKind = 'scene'
    if (rawKind) {
      const matchedKind = matchById(rawKind, STORY_ENTRY_KINDS, (k) => [k])
      if (!matchedKind) {
        throw toolFail({
          error: t('tool.error.invalid_option', { param: 'kind', value: rawKind }),
          closest: closestIds(rawKind, STORY_ENTRY_KINDS),
          valid: STORY_ENTRY_KINDS,
          onNull: t('tool.core.event.kind_default'),
          fix: t('tool.core.event.kind_fix')
        })
      }
      kind = matchedKind
    }
    const campaign = campaignOf(ctx.sessionId)
    const outcome = optStr(params, 'outcome')?.trim()
    const where = optStr(params, 'where')?.trim()
    const who = strList(params.who)
    const tags = strList(params.tags)
    const entry = newSession(undefined, {
      title,
      summary: context,
      notes: context,
      phase: 'session',
      kind,
      ...(outcome ? { outcome } : {}),
      ...(where ? { where } : {}),
      ...(who.length ? { who } : {}),
      ...(tags.length ? { tags } : {})
    })
    editHold(s.id, campaign, (h) => ({ ...h, sessions: [...h.sessions, entry] }))
    return toolOk({
      ok: t('tool.core.event.ok', { id: entry.id, title: s.title, link: linkFor('sheet', s.id), eventTitle: title })
    })
  }
}

const characterLearnBackstory: ToolDef = {
  name: 'character_learn_backstory',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  intent: 'Append an additive backstory fact or personal history entry to a character sheet.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      text: { type: 'string', description: 'Backstory fact or recollection' },
      tags: { type: ['array', 'null'], items: { type: 'string' }, description: 'Topic/trigger keywords; null omits' }
    },
    required: ['sheet', 'text']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const text = str(params, 'text').trim()
    const entry = newMemory({
      category: 'backstory',
      summary: text,
      tags: strList(params.tags),
      pinned: false
    })
    editHold(s.id, campaignOf(ctx.sessionId), (h) => ({ ...h, memories: [...h.memories, entry] }))
    return toolOk({
      ok: t('tool.core.backstory.ok', { id: entry.id, title: s.title, link: linkFor('sheet', s.id), summary: entry.summary })
    })
  }
}

const characterLearnWorldKnowledge: ToolDef = {
  name: 'character_learn_world_knowledge',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  intent: 'Grant an existing local world knowledge entry to a character so they know it going forward.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      knowledge: { type: 'string', description: 'Knowledge link (@knowledge:<world>/<entry>) or entry id/name in the active world' },
      source: TEXT('How or from whom they learned it; null omits')
    },
    required: ['sheet', 'knowledge']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const raw = str(params, 'knowledge')
    const parts = splitKnowledgeRef(raw)
    const world = parts?.world ?? activeWorldOf(ctx)
    if (!world) {
      throw toolFail({
        error: t('tool.core.world_knowledge.no_world'),
        fix: t('tool.core.world_knowledge.no_world_fix')
      })
    }
    const query = parts?.id ?? raw
    const entry = knowledge.find(world, query)
    if (!entry) {
      const all = knowledge.list(world).map((k) => k.id)
      throw toolFail({
        error: t('tool.core.world_knowledge.missing', { raw, world }),
        closest: closestIds(query, all),
        valid: all,
        fix: t('tool.core.world_knowledge.missing_fix', { world })
      })
    }
    if (entry.scope === 'global') {
      return toolOk({
        ok: t('tool.core.world_knowledge.global', { name: entry.name, world })
      })
    }
    const ref = knowledgeRef(world, entry.id)
    const campaign = campaignOf(ctx.sessionId)
    if (!grantKnowledge(s.id, campaign, ref, { source: optStr(params, 'source'), where: sessionAccess.get(ctx.sessionId)?.scene?.where ?? '' })) {
      return toolOk({
        ok: t('tool.core.world_knowledge.already', { title: s.title, name: entry.name })
      })
    }
    return toolOk({
      ok: t('tool.core.world_knowledge.ok', { title: s.title, world, id: entry.id, campaign: campaign ? ' (in this campaign)' : '' })
    })
  }
}

const characterSetState: ToolDef = {
  name: 'character_set_state',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  intent: 'Update a character\'s live situational state (location, current action, immediate goal, mood) and open narrative threads.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      where: TEXT('Current location text or @place:<id> link; null keeps current'),
      doing: TEXT('Immediate active action; null keeps current'),
      goal: TEXT('Immediate objective; null keeps current'),
      mood: TEXT('Current situational posture or condition; null keeps current'),
      add_thread: TEXT('Open thread title to create or update in place; null skips'),
      thread_kind: { type: ['string', 'null'], enum: [...STORY_THREAD_KINDS, null], description: `Thread category (${STORY_THREAD_KINDS.join(' | ')}); null keeps current` },
      thread_status: { type: ['string', 'null'], enum: [...STORY_THREAD_STATUSES, null], description: `Thread status (${STORY_THREAD_STATUSES.join(' | ')}); null keeps current` },
      thread_detail: TEXT('Context notes or next beat for add_thread; null keeps current'),
      thread_who: { type: ['array', 'null'], items: { type: 'string' }, description: 'Participants involved in add_thread; null keeps current' },
      thread_where: TEXT('Location for add_thread; null keeps current'),
      resolve_thread: TEXT('Substring matching an open thread title to mark resolved; null skips')
    },
    required: ['sheet']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const where = optStr(params, 'where')
    const doing = optStr(params, 'doing')
    const goal = optStr(params, 'goal')
    const mood = optStr(params, 'mood')
    const addThread = optStr(params, 'add_thread')?.trim()
    const resolveThread = optStr(params, 'resolve_thread')?.trim()
    if (where === null && doing === null && goal === null && mood === null && !addThread && !resolveThread) {
      throw toolFail({
        error: t('tool.error.missing_any'),
        fix: t('tool.core.state.empty_fix')
      })
    }
    const rawKind = optStr(params, 'thread_kind')?.trim()
    let kind: StoryThreadKind | undefined
    if (rawKind) {
      const matched = matchById(rawKind, STORY_THREAD_KINDS, (k) => [k])
      if (!matched) {
        throw toolFail({
          error: t('tool.error.invalid_option', { param: 'thread_kind', value: rawKind }),
          closest: closestIds(rawKind, STORY_THREAD_KINDS),
          valid: STORY_THREAD_KINDS,
          onNull: t('tool.core.state.thread_kind_default'),
          fix: t('tool.core.state.thread_kind_fix')
        })
      }
      kind = matched
    }
    const rawStatus = optStr(params, 'thread_status')?.trim()
    let status: StoryThreadStatus | undefined
    if (rawStatus) {
      const matched = matchById(rawStatus, STORY_THREAD_STATUSES, (k) => [k])
      if (!matched) {
        throw toolFail({
          error: t('tool.error.invalid_option', { param: 'thread_status', value: rawStatus }),
          closest: closestIds(rawStatus, STORY_THREAD_STATUSES),
          valid: STORY_THREAD_STATUSES,
          onNull: t('tool.core.state.thread_status_default'),
          fix: t('tool.core.state.thread_status_fix')
        })
      }
      status = matched
    }

    const campaign = campaignOf(ctx.sessionId)
    const target = holdIn(s.id, campaign)
    let threads = target.threads
    if (resolveThread) {
      const needle = resolveThread.toLowerCase()
      const open = threads.filter((x) => !x.done)
      const matchedAny = open.some((x) => x.text.toLowerCase().includes(needle))
      if (!matchedAny) {
        const openTitles = open.map((x) => x.text)
        throw toolFail({
          error: t('tool.core.state.resolve_missing', { title: s.title, query: resolveThread }),
          closest: closestIds(resolveThread, openTitles),
          valid: openTitles,
          fix: t('tool.core.state.resolve_missing_fix', { id: s.id })
        })
      }
      threads = threads.map((x) => (x.text.toLowerCase().includes(needle) ? { ...x, done: true, status: 'resolved' as StoryThreadStatus } : x))
    }
    if (addThread) {
      const detail = optStr(params, 'thread_detail')?.trim()
      const threadWho = strList(params.thread_who)
      const threadWhere = optStr(params, 'thread_where')?.trim()
      const existing = threads.findIndex((x) => x.text.toLowerCase() === addThread.toLowerCase())
      if (existing >= 0) {
        const cur = threads[existing]
        const nextStatus = status ?? cur.status ?? (cur.done ? 'resolved' : 'active')
        threads = threads.map((x, i) =>
          i === existing
            ? {
                ...cur,
                ...(kind ? { kind } : {}),
                status: nextStatus,
                done: nextStatus === 'resolved' || nextStatus === 'dropped',
                ...(detail ? { detail } : {}),
                ...(threadWho.length ? { who: mergeTags(cur.who, threadWho) } : {}),
                ...(threadWhere ? { where: threadWhere } : {})
              }
            : x
        )
      } else {
        threads = [
          ...threads,
          newThread({
            text: addThread,
            ...(kind ? { kind } : {}),
            ...(status ? { status } : {}),
            ...(detail ? { detail } : {}),
            ...(threadWho.length ? { who: threadWho } : {}),
            ...(threadWhere ? { where: threadWhere } : {})
          })
        ]
      }
    }
    const nextStory = {
      ...getSheet(s.id).story,
      where: where !== null ? where.trim() : s.story.where,
      ...(doing !== null ? { doing: doing.trim() || undefined } : {}),
      ...(goal !== null ? { goal: goal.trim() || undefined } : {}),
      ...(mood !== null ? { mood: mood.trim() || undefined } : {})
    }
    setStory(s.id, nextStory)
    if (threads !== target.threads) saveHold(s.id, campaign, { ...target, threads })
    return toolOk({
      ok: t('tool.core.state.ok', {
        title: s.title,
        link: linkFor('sheet', s.id),
        where: nextStory.where || 'unset',
        doing: nextStory.doing ? `, doing=${nextStory.doing}` : '',
        threads: threads.filter((x) => !x.done).length
      })
    })
  }
}

const characterSetRelation: ToolDef = {
  name: 'character_set_relation',
  group: 'core',
  category: 'Character Memory & State',
  needsWorkspace: false,
  activity: (params) => `updating character relationship${typeof params.target === 'string' && params.target.trim() ? `: ${params.target.trim()}` : ''}`,
  intent: 'Create or update a structured relationship entry on a character sheet (person, place, thing, faction, concept, or event). Patches matching target or id in place.',
  params: setRelationshipSchema({ sheet: { type: 'string', description: 'Character sheet name, id, or @world:<world>/npc/<id> link' } }),
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const campaign = campaignOf(ctx.sessionId)
    const patch = extractRelationshipPatch(params, { agentId: ctx.agentId })
    const held = holdsOf(s.id, campaign)
    for (const at of held) {
      const tried = applyRelationshipUpsert(at.hold.relationships, patch)
      if (tried.created) continue
      saveHold(s.id, at.campaign, { ...at.hold, relationships: tried.list })
      return toolOk({ ok: formatRelationshipChange('Updated', `${s.title}'s`, tried.entry) })
    }
    const { list, entry } = applyRelationshipUpsert(held[0].hold.relationships, patch)
    saveHold(s.id, held[0].campaign, { ...held[0].hold, relationships: list })
    return toolOk({ ok: formatRelationshipChange('Added', `${s.title}'s`, entry) })
  }
}

const LEVELS: Record<string, Proficiency> = { none: 0, proficient: 1, expert: 2 }
const NAMES = (what: string) => ({ oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: what }) as const

const updateProficiencies: ToolDef = {
  name: 'update_proficiencies',
  group: 'core',
  category: 'Characters & D&D',
  needsWorkspace: false,
  activity: () => 'updating proficiencies',
  intent: 'Patch a character sheet\'s D&D skill proficiencies, saving throw proficiencies, and armor, weapon, tool, or language proficiencies.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      proficient: NAMES(`Skills to mark proficient (${DND_SKILLS.map((s) => s.name).join(', ')}); null skips`),
      expert: NAMES('Skills to mark with expertise (double proficiency); null skips'),
      untrained: NAMES('Skills to remove proficiency from; null skips'),
      saves: NAMES(`Full replacement list of proficient saving throws (${DND_STATS.join(', ')}); null keeps current`),
      armor: { type: ['string', 'null'], description: 'Armor proficiencies text; null keeps current' },
      weapons: { type: ['string', 'null'], description: 'Weapon proficiencies text; null keeps current' },
      tools: { type: ['string', 'null'], description: 'Tool proficiencies text; null keeps current' },
      languages: { type: ['string', 'null'], description: 'Known languages text; null keeps current' }
    },
    required: ['sheet']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const current = s.dnd ?? blankDnd()
    const listOf = (key: string) => (Array.isArray(params[key]) ? (params[key] as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim() !== '') : [])
    const skillNames = DND_SKILLS.map((k) => k.name)
    const skillId = (name: string) => {
      const found = matchById(name, DND_SKILLS, (k) => [k.id, k.name])
      if (!found) {
        throw toolFail({
          error: t('tool.error.not_found', { what: 'skill', query: name }),
          closest: closestIds(name, skillNames),
          valid: skillNames,
          fix: t('tool.core.prof.skill_fix')
        })
      }
      return found.id
    }
    const skills = { ...current.skills }
    for (const [key, level] of [['untrained', 'none'], ['proficient', 'proficient'], ['expert', 'expert']] as const) {
      for (const name of listOf(key)) skills[skillId(name)] = LEVELS[level]
    }
    const saveList = listOf('saves').map((x) => toId(x).slice(0, 3))
    const bad = saveList.filter((x) => !(DND_STATS as readonly string[]).includes(x))
    if (bad.length) {
      throw toolFail({
        error: t('tool.core.prof.saves_invalid', { bad: bad.join(', ') }),
        valid: DND_STATS,
        fix: t('tool.core.prof.saves_fix')
      })
    }
    const saves = Array.isArray(params.saves) ? (Object.fromEntries(DND_STATS.map((k) => [k, saveList.includes(k)])) as typeof current.saves) : current.saves
    const text = (key: keyof typeof current.proficiencies) => (typeof params[key] === 'string' ? (params[key] as string).trim() : current.proficiencies[key])
    const next = cleanDnd({ ...current, skills, saves, proficiencies: { armor: text('armor'), weapons: text('weapons'), tools: text('tools'), languages: text('languages') } })
    setDnd(s.id, next)
    const named = DND_SKILLS.filter((k) => next.skills[k.id]).map((k) => `${k.name}${next.skills[k.id] === 2 ? ' (expert)' : ''}`)
    return toolOk({
      ok: t('tool.core.prof.ok', {
        title: s.title,
        link: linkFor('sheet', s.id),
        skills: named.join(', ') || 'none',
        saves: DND_STATS.filter((k) => next.saves[k]).join(', ') || 'none'
      })
    })
  }
}

function upsertNamed<T extends { name: string }>(
  current: T[],
  incoming: unknown,
  build: (raw: Record<string, unknown>, prev?: T) => T | null,
  removeRaw: unknown
): T[] {
  const drops = new Set(strList(removeRaw).map((n) => toId(n)))
  let next = current.filter((item) => !drops.has(toId(item.name)))
  if (!Array.isArray(incoming)) return next
  for (const item of incoming) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const rec = item as Record<string, unknown>
    const idx = typeof rec.name === 'string' ? next.findIndex((x) => toId(x.name) === toId(String(rec.name))) : -1
    const built = build(rec, idx >= 0 ? next[idx] : undefined)
    if (!built) continue
    next = idx >= 0 ? [...next.slice(0, idx), built, ...next.slice(idx + 1)] : [...next, built]
  }
  return next
}

const updateDnd: ToolDef = {
  name: 'update_dnd',
  group: 'core',
  category: 'Characters & D&D',
  needsWorkspace: false,
  activity: () => 'updating D&D sheet details',
  intent: 'Patch a character sheet\'s D&D combat and spellcasting details: spells, spell slots, features, attacks, equipment, coins, conditions, exhaustion, inspiration, temp HP, hit dice, or death saves.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or link' },
      temp_hp: INT('Temporary hit points; null keeps current'),
      inspiration: { type: ['boolean', 'null'], description: 'Heroic inspiration flag; null keeps current' },
      exhaustion: INT('Exhaustion level (0-6); null keeps current'),
      add_conditions: NAMES(`Conditions to add (standard: ${DND_CONDITIONS.join(', ')}); null skips`),
      remove_conditions: NAMES('Conditions to remove; null skips'),
      hit_dice: { oneOf: [{ type: 'null' }, { type: 'object', properties: { total: TEXT('Dice expression (<count>d<sides>)'), used: INT('Hit dice spent') } }], description: 'Hit dice patch; null keeps current' },
      death_saves: { oneOf: [{ type: 'null' }, { type: 'object', properties: { ok: INT('Successes (0-3)'), fail: INT('Failures (0-3)') } }], description: 'Death save counts; null keeps current' },
      coins: { oneOf: [{ type: 'null' }, { type: 'object', properties: { cp: INT('Copper'), sp: INT('Silver'), ep: INT('Electrum'), gp: INT('Gold'), pp: INT('Platinum') } }], description: 'Coin pouch counts; null keeps current' },
      spell_ability: { type: ['string', 'null'], enum: [...DND_STATS, '', null], description: `Spellcasting ability (${DND_STATS.join(' | ')}); "" clears; null keeps current` },
      slots: {
        oneOf: [
          { type: 'null' },
          {
            type: 'array',
            items: {
              type: 'object',
              properties: { level: { type: 'integer', description: 'Spell level (1-9)' }, max: INT('Max slots'), used: INT('Used slots') },
              required: ['level']
            }
          }
        ],
        description: 'Spell slot patches by level (1-9); null keeps current'
      },
      add_attacks: {
        oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, bonus: TEXT('Attack bonus string'), damage: TEXT('Damage dice and type'), notes: TEXT('Notes') }, required: ['name'] } }],
        description: 'Attacks to add or update by name; null skips'
      },
      remove_attacks: NAMES('Attack names to remove; null skips'),
      add_equipment: {
        oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, qty: INT('Quantity'), equipped: { type: ['boolean', 'null'] }, note: TEXT('Notes') }, required: ['name'] } }],
        description: 'Equipment items to add or update by name; null skips'
      },
      remove_equipment: NAMES('Equipment item names to remove; null skips'),
      add_features: {
        oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, text: TEXT('Feature description') }, required: ['name'] } }],
        description: 'Features to add or update by name; null skips'
      },
      remove_features: NAMES('Feature names to remove; null skips'),
      add_spells: {
        oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, level: INT('0 for cantrip, 1-9 for leveled'), prepared: { type: ['boolean', 'null'] }, note: TEXT('Notes') }, required: ['name'] } }],
        description: 'Spells to add or update by name; null skips'
      },
      remove_spells: NAMES('Spell names to remove; null skips')
    },
    required: ['sheet']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const cur = s.dnd ?? blankDnd()
    const tempHp = optInt(params, 'temp_hp')
    const inspiration = optBool(params, 'inspiration')
    const exhaustion = optInt(params, 'exhaustion')

    const addCond = strList(params.add_conditions)
    const remCond = new Set(strList(params.remove_conditions).map((c) => toId(c)))
    const conditions = strList([...cur.conditions, ...addCond]).filter((c) => !remCond.has(toId(c)))

    const hd = params.hit_dice && typeof params.hit_dice === 'object' ? (params.hit_dice as Record<string, unknown>) : null
    const ds = params.death_saves && typeof params.death_saves === 'object' ? (params.death_saves as Record<string, unknown>) : null
    const coinPatch = params.coins && typeof params.coins === 'object' ? (params.coins as Record<string, unknown>) : null
    const coins = { ...cur.coins }
    if (coinPatch) {
      for (const c of DND_COINS) {
        if (typeof coinPatch[c] === 'number' && Number.isFinite(coinPatch[c])) coins[c] = Math.max(0, Math.round(coinPatch[c] as number))
      }
    }

    const slots = cur.slots.map((sl) => ({ ...sl }))
    if (Array.isArray(params.slots)) {
      for (const item of params.slots) {
        if (!item || typeof item !== 'object') continue
        const sl = item as Record<string, unknown>
        const lvl = typeof sl.level === 'number' && Number.isFinite(sl.level) ? Math.round(sl.level) : Number.NaN
        if (!Number.isFinite(lvl) || lvl < 1 || lvl > 9) {
          throw toolFail({
            error: t('tool.core.dnd.slot_level_invalid', { level: String(sl.level) }),
            valid: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
            fix: t('tool.core.dnd.slot_level_fix')
          })
        }
        const target = slots[lvl - 1]
        if (typeof sl.max === 'number' && Number.isFinite(sl.max)) target.max = Math.max(0, Math.round(sl.max))
        if (typeof sl.used === 'number' && Number.isFinite(sl.used)) target.used = Math.max(0, Math.round(sl.used))
      }
    }

    let spellAbilityPatch: DndStat | null = cur.spellAbility
    if (typeof params.spell_ability === 'string') {
      const trimmed = params.spell_ability.trim()
      if (!trimmed) spellAbilityPatch = null
      else {
        const matched = matchById(trimmed, DND_STATS, (k) => [k])
        if (!matched) {
          throw toolFail({
            error: t('tool.error.invalid_option', { param: 'spell_ability', value: trimmed }),
            closest: closestIds(trimmed, DND_STATS),
            valid: DND_STATS,
            onNull: t('tool.core.dnd.spell_ability_default'),
            fix: t('tool.core.dnd.spell_ability_fix')
          })
        }
        spellAbilityPatch = matched
      }
    }

    const attacks = upsertNamed(
      cur.attacks,
      params.add_attacks,
      (raw, prev) => {
        const name = typeof raw.name === 'string' ? raw.name.trim() : ''
        if (!name) return null
        return {
          name,
          bonus: typeof raw.bonus === 'string' ? raw.bonus.trim() : (prev?.bonus ?? ''),
          damage: typeof raw.damage === 'string' ? raw.damage.trim() : (prev?.damage ?? ''),
          notes: typeof raw.notes === 'string' ? raw.notes.trim() : (prev?.notes ?? '')
        }
      },
      params.remove_attacks
    )

    const equipment = upsertNamed(
      cur.equipment,
      params.add_equipment,
      (raw, prev) => {
        const name = typeof raw.name === 'string' ? raw.name.trim() : ''
        if (!name) return null
        return {
          name,
          qty: typeof raw.qty === 'number' && Number.isFinite(raw.qty) ? Math.max(0, Math.round(raw.qty)) : (prev?.qty ?? 1),
          equipped: typeof raw.equipped === 'boolean' ? raw.equipped : (prev?.equipped ?? false),
          note: typeof raw.note === 'string' ? raw.note.trim() : (prev?.note ?? '')
        }
      },
      params.remove_equipment
    )

    const features = upsertNamed(
      cur.features,
      params.add_features,
      (raw, prev) => {
        const name = typeof raw.name === 'string' ? raw.name.trim() : ''
        if (!name) return null
        return {
          name,
          text: typeof raw.text === 'string' ? raw.text.trim() : (prev?.text ?? '')
        }
      },
      params.remove_features
    )

    const spells = upsertNamed(
      cur.spells,
      params.add_spells,
      (raw, prev) => {
        const name = typeof raw.name === 'string' ? raw.name.trim() : ''
        if (!name) return null
        return {
          name,
          level: typeof raw.level === 'number' && Number.isFinite(raw.level) ? Math.max(0, Math.min(9, Math.round(raw.level))) : (prev?.level ?? 0),
          prepared: typeof raw.prepared === 'boolean' ? raw.prepared : (prev?.prepared ?? false),
          note: typeof raw.note === 'string' ? raw.note.trim() : (prev?.note ?? '')
        }
      },
      params.remove_spells
    )

    const next = cleanDnd({
      ...cur,
      ...(inspiration !== null ? { inspiration } : {}),
      ...(exhaustion !== null ? { exhaustion } : {}),
      conditions,
      hp: { ...cur.hp, ...(tempHp !== null ? { temp: tempHp } : {}) },
      hitDice: {
        total: hd && typeof hd.total === 'string' ? hd.total.trim() : cur.hitDice.total,
        used: hd && typeof hd.used === 'number' && Number.isFinite(hd.used) ? hd.used : cur.hitDice.used
      },
      deathSaves: {
        ok: ds && typeof ds.ok === 'number' && Number.isFinite(ds.ok) ? ds.ok : cur.deathSaves.ok,
        fail: ds && typeof ds.fail === 'number' && Number.isFinite(ds.fail) ? ds.fail : cur.deathSaves.fail
      },
      coins,
      spellAbility: spellAbilityPatch,
      slots,
      attacks,
      equipment,
      features,
      spells
    })
    setDnd(s.id, next)
    return toolOk({
      ok: t('tool.core.dnd.ok', {
        title: s.title,
        link: linkFor('sheet', s.id),
        attacks: next.attacks.length,
        features: next.features.length,
        spells: next.spells.length,
        equipment: next.equipment.length,
        gp: next.coins.gp
      })
    })
  }
}

const characterSetExpression: ToolDef = {
  name: 'character_set_expression',
  group: 'core',
  category: 'Characters & D&D',
  needsWorkspace: false,
  intent: 'Assign or clear an image, animated GIF, SVG, or video asset for a character expression/mood state (or base portrait) and optionally flip it.',
  params: {
    type: 'object',
    properties: {
      sheet: { type: 'string', description: 'Character sheet name, id, or @world:<world>/npc/<id> link' },
      state: {
        type: 'string',
        description: 'Expression/mood state key (e.g. happy, angry, sad, surprised, smirk, hooded, battle) or "base" for the default portrait.'
      },
      asset_id: {
        type: ['string', 'null'],
        description: 'Vault asset ID (e.g. returned by generate_image or an existing asset) to attach, or null to clear the state override.'
      },
      flip_x: { type: ['boolean', 'null'], description: 'Mirror horizontally; null keeps current.' },
      flip_y: { type: ['boolean', 'null'], description: 'Flip vertically; null keeps current.' }
    },
    required: ['sheet', 'state']
  },
  async execute(params, ctx) {
    const s = sheetOf(str(params, 'sheet'), ctx)
    const rawState = str(params, 'state')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
    if (!rawState) {
      throw toolFail({
        error: 'Provide a non-empty state name.',
        fix: 'Pass state as a mood/expression key like "happy", "angry", "smirk", or "base".'
      })
    }
    const assetId = optStr(params, 'asset_id')
    const flipX = optBool(params, 'flip_x')
    const flipY = optBool(params, 'flip_y')

    const baseAvatar: Avatar = characterAvatarOf(s) ?? {
      id: `sheet:${s.id}`,
      name: s.title,
      description: '',
      renderer: PICTURE_RENDERER,
      settings: { picture: s.image ?? '', motion: 0, lean: 0, tint: 0.5, scan: 0, focusX: 50, focusY: 50, cropZoom: 1, flipX: false, flipY: false },
      poses: {},
      createdAt: s.updatedAt,
      updatedAt: Date.now()
    }

    if (rawState === 'base' || rawState === 'default') {
      const nextSettings = {
        ...baseAvatar.settings,
        ...(params.asset_id !== undefined ? { picture: assetId || '' } : {}),
        ...(flipX !== null ? { flipX } : {}),
        ...(flipY !== null ? { flipY } : {})
      }
      saveSheet({
        id: s.id,
        title: s.title,
        fields: s.fields,
        values: s.values,
        avatar: { ...baseAvatar, settings: nextSettings, updatedAt: Date.now() }
      })
      return toolOk({
        ok: `Updated base avatar settings for ${s.title} (${linkFor('sheet', s.id)}).`
      })
    }

    const stateKey = normalizeStateKey(rawState)
    if (!stateKey) {
      throw toolFail({
        error: `Invalid state name "${rawState}".`,
        fix: 'Pass state as a mood/expression key like "happy", "angry", "smirk", or "base".'
      })
    }
    const nextPoses = { ...baseAvatar.poses }
    if (params.asset_id === null || assetId === '') {
      delete nextPoses[stateKey]
    } else {
      const prev = nextPoses[stateKey] ?? {}
      const finalAsset = assetId || (typeof prev.picture === 'string' ? prev.picture : '') || s.image || ''
      if (!finalAsset) {
        throw toolFail({
          error: `No asset_id provided for state "${stateKey}" and ${s.title} has no base portrait yet.`,
          fix: 'Generate an image first with generate_image and pass its returned asset_id.'
        })
      }
      nextPoses[stateKey] = {
        ...prev,
        picture: finalAsset,
        ...(flipX !== null ? { flipX } : {}),
        ...(flipY !== null ? { flipY } : {})
      }
    }

    saveSheet({
      id: s.id,
      title: s.title,
      fields: s.fields,
      values: s.values,
      avatar: { ...baseAvatar, poses: nextPoses, updatedAt: Date.now() }
    })

    return toolOk({
      ok:
        params.asset_id === null
          ? `Cleared "${stateKey}" avatar state on ${s.title} (${linkFor('sheet', s.id)}).`
          : `Set "${stateKey}" avatar state on ${s.title} (${linkFor('sheet', s.id)}) to ${nextPoses[stateKey]?.picture}.`
    })
  }
}

export const CHARACTER_TOOLS: ToolDef[] = [
  updateStats,
  updateProficiencies,
  updateDnd,
  characterSearchKnowledge,
  characterRecallRelation,
  characterLearnMemory,
  characterLearnEvent,
  characterLearnBackstory,
  characterLearnWorldKnowledge,
  characterSetState,
  characterSetExpression,
  characterSetRelation
].map((tool) => ({ ...tool, needsCharacter: true }))
