import { BUFF_TEMPLATES, CHARACTER_TEMPLATES, ITEM_TEMPLATES, catalogFrom, defType, misfitsOf } from '@shared/game/defs'
import type { SignalDef } from '@shared/game/core'
import { OnBuffApplied } from '@shared/game/signals/buffs/OnBuffApplied'
import { OnTurnEnd } from '@shared/game/signals/combat/OnTurnEnd'
import { OnTurnStart } from '@shared/game/signals/combat/OnTurnStart'
import { OnMove } from '@shared/game/signals/movement/OnMove'
import { OnClassOffer } from '@shared/game/signals/progression/OnClassOffer'
import { OnStoryMoment } from '@shared/game/signals/story/OnStoryMoment'
import { OnDawn } from '@shared/game/signals/time/OnDawn'
import { OnTimePassed } from '@shared/game/signals/time/OnTimePassed'
import { MovePayload } from '@shared/game/signals/payloads/MovePayload'
import { RoundPayload } from '@shared/game/signals/payloads/RoundPayload'
import { StoryPayload } from '@shared/game/signals/payloads/StoryPayload'
import { TimePayload } from '@shared/game/signals/payloads/TimePayload'
import { Abilities, Buffs, CharacterClass, Equipment, Body, Inventory, Progression, Resource, Tags, Traits, allEntityTags, ensureCharacterDefaults, resourcesOf, usableAbilities, type ClassGrantCost, type PendingClassUnlock } from '@shared/game/components'
import { DND_POOL_STATS } from '@shared/dnd'
import type { Point } from '@shared/shapes'
import type { EffectTargetRef } from '@shared/effects'
import type { StoryMemory } from '@shared/story'
import { npcActorId, splitNpcRef } from '@shared/worldNpcs'
import { GameEntity, spawn, type Catalog, type Component, type ConditionScope, type EntityRecord } from '@shared/game/core'
import { isUpheld } from '@shared/game/interfaces'
import { pieceLines } from '@shared/game/whatYouAre'
import { campaignOfActor, findSheet, getSheet, registerSheetSection, setDnd, setGame, setMind } from '../../engine/library/sheets'
import { editHold } from '../../engine/library/holds'
import { ToolError } from '../../engine/tools/types'
import { noteFailure } from '../../engine/util/report'
import { gameDefs } from './store'
import { setEffectCatalog } from '../../engine/effects/catalog'
import { saves } from '../../engine/worlds/saves'
import { assertOutOfCombat } from '../../engine/worlds/battleGate'

function catalog(): Catalog {
  return catalogFrom(gameDefs.catalog())
}

setEffectCatalog(catalog)

interface ProgressionEventEntry {
  summary: string
  detail?: string
  tags: string[]
}

function appendStoryEntries(sheetId: string, events: ProgressionEventEntry[]): void {
  if (!events.length) return
  try {
    const s = getSheet(sheetId)
    const now = new Date()
    const when = now.toISOString().slice(0, 10)
    const createdAt = now.toISOString()
    const added: StoryMemory[] = events.map((ev, i) => ({
      id: `prog:${Date.now()}:${i}:${Math.random().toString(36).slice(2, 6)}`,
      category: 'recent',
      summary: ev.summary,
      ...(ev.detail ? { detail: ev.detail } : {}),
      when,
      ...(s.story?.where ? { where: s.story.where } : {}),
      tags: ['progression', ...ev.tags],
      createdAt,
      updatedAt: createdAt
    }))
    const campaign = campaignOfActor(s.id) ?? (s.save ? saves.read(s.save)?.almanacId || null : null)
    if (campaign) editHold(s.id, campaign, (h) => ({ ...h, memories: [...h.memories, ...added] }))
    else setMind(s.id, { ...(s.mind ?? {}), memories: [...(s.mind?.memories ?? []), ...added] })
  } catch (err) {
    noteFailure(err, 'game', 'Could not write progression event to Story Sheet')
  }
}

export function diffAndLogProgression(
  sheetId: string,
  beforeRecord: EntityRecord | null | undefined,
  afterRecord: EntityRecord | null | undefined,
  cat: Catalog,
  extra: ProgressionEventEntry[] = []
): ProgressionEventEntry[] {
  const events: ProgressionEventEntry[] = [...extra]
  if (beforeRecord && afterRecord) {
    const before = GameEntity.fromRecord(beforeRecord, cat)
    const after = GameEntity.fromRecord(afterRecord, cat)

    const bLevel = before.comp(Progression)?.level ?? 1
    const aLevel = after.comp(Progression)?.level ?? 1
    if (aLevel > bLevel) {
      events.push({ summary: `Reached character level ${aLevel}`, detail: `Advanced from level ${bLevel} to ${aLevel}.`, tags: ['level-up'] })
    }

    const bClasses = new Map((before.comp(Progression)?.held ?? []).map((c) => [c.id, c]))
    const aClasses = new Map((after.comp(Progression)?.held ?? []).map((c) => [c.id, c]))
    for (const [id, cls] of aClasses) {
      const prev = bClasses.get(id)
      if (!prev) {
        events.push({ summary: `Gained class: ${cls.title} (Lv ${cls.level})`, tags: ['class', 'class-gained'] })
      } else {
        if (cls.level > prev.level) {
          events.push({ summary: `${cls.title} reached level ${cls.level}`, tags: ['class', 'level-up'] })
        }
        const wasActive = prev.isActive()
        const nowActive = cls.isActive()
        if (wasActive && !nowActive) {
          const reasons = cls.restrictionReasons()
          events.push({
            summary: `${cls.title} became restricted`,
            detail: reasons.length ? `Unmet conditions: ${reasons.join('; ')}` : undefined,
            tags: ['class', 'class-restricted']
          })
        } else if (!wasActive && nowActive) {
          events.push({ summary: `${cls.title} restrictions cleared`, tags: ['class', 'class-restored'] })
        }
      }
    }
    for (const [id, prev] of bClasses) {
      if (!aClasses.has(id)) {
        events.push({ summary: `Lost class: ${prev.title}`, tags: ['class', 'class-lost'] })
      }
    }

    const bTraits = new Map((before.comp(Traits)?.held ?? []).map((t) => [t.id, t]))
    const aTraits = new Map((after.comp(Traits)?.held ?? []).map((t) => [t.id, t]))
    for (const [id, t] of aTraits) {
      if (!bTraits.has(id)) events.push({ summary: `Gained trait: ${t.title}`, tags: ['trait', 'trait-gained'] })
    }
    for (const [id, prev] of bTraits) {
      if (!aTraits.has(id)) events.push({ summary: `Lost trait: ${prev.title}`, tags: ['trait', 'trait-lost'] })
    }
  }
  appendStoryEntries(sheetId, events)
  return events
}

export function joinCharacter(sheet: string, template: string): EntityRecord {
  const s = getSheet(sheet)
  if (s.game) throw new ToolError(`${s.title} is already in the game.`)
  const cat = catalog()
  const made = cat.entity(CHARACTER_TEMPLATES, template)
  if (!made) throw new ToolError(`No character template "${template}".`)
  const entity = spawn({ ...made, name: s.title }, cat)
  ensureCharacterDefaults(entity)
  const record = entity.toRecord()
  entity.stop()
  setGame(s.id, record)
  return record
}

export function saveCharacter(sheet: string, record: EntityRecord): EntityRecord {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  assertOutOfCombat(saves.holding(s.id), 'overwrite a character sheet')
  if (record.uid !== s.game.uid) throw new ToolError(`That game record belongs to another character.`)
  const cat = catalog()
  const clean = GameEntity.fromRecord(record, cat).toRecord()
  setGame(s.id, clean)
  diffAndLogProgression(s.id, s.game, clean, cat)
  return clean
}

export function leaveCharacter(sheet: string): boolean {
  const s = getSheet(sheet)
  if (s.game) {
    try {
      const entity = GameEntity.fromRecord(s.game, catalog())
      entity.start()
      entity.destroy()
    } catch (err) {
      noteFailure(err, 'game', 'Could not clean up departing character entity')
    }
  }
  setGame(s.id, null)
  return true
}

registerSheetSection((sheet) => {
  if (!sheet.game) return null
  try {
    const entity = GameEntity.fromRecord(sheet.game, catalog())
    const prog = entity.comp(Progression)
    const classes = entity.comp(Progression)?.held ?? []
    const traits = entity.comp(Traits)?.held ?? []
    const skills = prog?.checkBonuses() ?? {}
    const tags = allEntityTags(entity)
    const lines: string[] = []
    if (prog) lines.push(`- Level ${prog.level} (${prog.xp}/${prog.xpNeeded()} XP)`)
    if (classes.length) {
      lines.push(
        `- Classes: ${classes.map((c) => `${c.title} Lv ${c.level}${c.isActive() ? '' : ' [restricted]'}`).join(', ')}`
      )
    }
    if (traits.length) {
      lines.push(`- Traits: ${traits.map((t) => `${t.title}${t.isActive() ? '' : ' [inactive]'}`).join(', ')}`)
    }
    if (Object.keys(skills).length) {
      lines.push(
        `- Skills: ${Object.entries(skills)
          .map(([k, v]) => `${k} ${v >= 0 ? `+${v}` : v}`)
          .join(', ')}`
      )
    }
    if (tags.length) lines.push(`- Tags: ${tags.join(', ')}`)
    for (const comp of entity.comps) {
      if (comp instanceof Progression || comp instanceof Traits || comp instanceof Tags) continue
      const rows = comp.tooltipRows()
      if (rows.length) lines.push(`- ${comp.type}: ${rows.map((r) => `${r.label} ${r.value}`).join(', ')}`)
    }
    return `## Game\n${lines.join('\n')}`
  } catch (err) {
    noteFailure(err, 'game', 'Could not render Game section on sheet')
    return null
  }
})

export interface TimeSpan {
  from: number
  seconds: number
  roundSeconds: number
  dawns: number
  source: string
  skipTurnSignals?: boolean
}

function runSpan(entity: GameEntity, span: TimeSpan): void {
  if (entity.at !== null && entity.at < span.from) entity.comp(Buffs)?.dropExpired(span.from - entity.at)
  const rounds = span.skipTurnSignals ? 0 : Math.floor(span.seconds / Math.max(1, span.roundSeconds))
  for (let round = 1; round <= rounds; round++) {
    entity.emit(OnTurnStart, RoundPayload.of({ round }))
    entity.tickSim(span.roundSeconds)
    entity.emit(OnTurnEnd, RoundPayload.of({ round }))
  }
  const rest = span.seconds - rounds * span.roundSeconds
  if (rest > 0) entity.tickSim(rest)
  for (let i = 0; i < span.dawns; i++) entity.emit(OnDawn, new OnDawn.payload())
  entity.emit(OnTimePassed, TimePayload.of({ seconds: span.seconds, source: span.source }))
  entity.at = span.from + span.seconds
}

export function signalCharacters(sheets: string[], signal: SignalDef): void {
  for (const id of sheets) {
    try {
      const s = getSheet(id)
      if (!s.game) continue
      const entity = GameEntity.fromRecord(s.game, catalog())
      entity.start()
      entity.emit(signal, new signal.payload())
      const record = entity.toRecord()
      entity.stop()
      setGame(s.id, record)
    } catch (err) {
      noteFailure(err, 'game', `Could not send ${signal} to character ${id}`)
    }
  }
}

/** Ends whatever a caster no longer concentrating keeps going, across the things loaded together. */
export function dropLostConcentration(live: GameEntity[]): void {
  const held = new Map(live.flatMap((e) => {
    const book = e.comp(Abilities)
    return book ? [[e.uid, book.concentratingOn] as const] : []
  }))
  const everyPiece = (list: Component[]): Component[] => list.flatMap((c) => [c, ...everyPiece(c.comps)])
  for (const e of live) {
    for (const piece of everyPiece(e.comps)) {
      const by = isUpheld(piece) ? piece.upheldBy() : null
      if (by && isUpheld(piece) && held.has(by.caster) && held.get(by.caster) !== by.cast) piece.release()
    }
  }
}

export function advanceCharacters(sheets: string[], span: TimeSpan, scopeOf?: (sheet: string) => ConditionScope | null): number {
  const live: { sheet: string; entity: GameEntity }[] = []
  for (const id of sheets) {
    try {
      const s = getSheet(id)
      if (!s.game) continue
      const entity = GameEntity.fromRecord(s.game, catalog())
      entity.scope = scopeOf?.(s.id) ?? null
      entity.start()
      runSpan(entity, span)
      live.push({ sheet: s.id, entity })
    } catch (err) {
      noteFailure(err, 'game', `Could not advance time for character ${id}`)
    }
  }
  dropLostConcentration(live.map((l) => l.entity))
  for (const { sheet, entity } of live) {
    const record = entity.toRecord()
    entity.stop()
    setGame(sheet, record)
  }
  return live.length
}

export function giveItem(sheet: string, item: string, count: number, gold: number): { given: number; gold: number } {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const entity = GameEntity.fromRecord(s.game, cat)
  const bag = entity.comp(Inventory)
  if (!bag) throw new ToolError(`${s.title} has no inventory.`)
  const def = item ? cat.template(ITEM_TEMPLATES, item) : null
  if (item && !def) throw new ToolError(`No item "${item}".`)
  const given = def ? bag.give(def, Math.max(1, Math.floor(count))) : 0
  if (gold > 0) bag.changeGold(gold)
  setGame(s.id, entity.toRecord())
  return { given, gold: gold > 0 ? gold : 0 }
}

export function changeHealth(sheet: string, delta: number): { from: number; to: number } {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const entity = GameEntity.fromRecord(s.game, catalog())
  const health = entity.comp(Body)
  if (!health) throw new ToolError(`${s.title} has no health.`)
  const from = health.get()
  health.set(from + delta)
  setGame(s.id, entity.toRecord())
  return { from, to: health.get() }
}

export function changeCreatureHealth(world: string, uid: string, delta: number): { from: number; to: number } {
  const candidate = splitNpcRef(uid) ? uid : npcActorId(world, uid)
  const resolved = findSheet(candidate, world)
  if (!resolved) throw new ToolError('That NPC is not in this save.')
  return changeHealth(resolved, delta)
}

export function takeItem(sheet: string, item: string, count: number): number {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const entity = GameEntity.fromRecord(s.game, catalog())
  const bag = entity.comp(Inventory)
  if (!bag) throw new ToolError(`${s.title} has no inventory.`)
  let left = Math.max(1, Math.floor(count))
  for (const stack of bag.items.filter((i) => i.id === item)) left -= bag.take(stack, left)
  setGame(s.id, entity.toRecord())
  return Math.max(1, Math.floor(count)) - left
}

export function characterMisfits(sheet: string): string[] {
  const s = getSheet(sheet)
  if (!s.game) return []
  const ids = new Map<string, Set<string>>()
  const has = (kind: string, id: string) => {
    if (!defType(kind)) return false
    if (!ids.has(kind)) ids.set(kind, new Set(gameDefs.list(kind).map((d) => d.id)))
    return ids.get(kind)?.has(id) ?? false
  }
  return misfitsOf(s.game, has).map((m) => `${defType(m.kind)?.label ?? m.kind} ${m.id}`)
}

export function gameCatalog(): Catalog {
  return catalog()
}

export interface AbilityTarget {
  entity: GameEntity
  title: string
  persist: () => void
}

export function sheetTarget(id: string, cat: Catalog): AbilityTarget {
  const t = getSheet(id)
  let before = t.game
  let entity: GameEntity
  if (before) {
    entity = GameEntity.fromRecord(before, cat)
  } else {
    const firstTpl = gameDefs.list(CHARACTER_TEMPLATES)[0]
    const starter = firstTpl ? cat.entity(CHARACTER_TEMPLATES, firstTpl.id) : null
    entity = starter ? spawn({ ...starter, name: t.title }, cat) : new GameEntity(t.id, { kind: CHARACTER_TEMPLATES, id: '' }, t.title, cat)
    ensureCharacterDefaults(entity)
    if (t.dnd && t.dnd.hp.max > 0) {
      const stats = entity.comp(Body)
      if (stats) {
        for (const [k, v] of Object.entries(t.dnd.stats)) stats.setBase(k, v)
        const healthStat = String(entity.comp(Body)?.params.stat || DND_POOL_STATS.hp)
        stats.setBase(healthStat, t.dnd.hp.max)
        if (cat.stat(DND_POOL_STATS.ac)) stats.setBase(DND_POOL_STATS.ac, t.dnd.ac)
        if (cat.stat(DND_POOL_STATS.speed)) stats.setBase(DND_POOL_STATS.speed, t.dnd.speed)
      }
      if (t.dnd.hp.cur > 0) entity.comp(Body)?.set(t.dnd.hp.cur)
    }
    before = entity.toRecord()
  }
  return {
    entity,
    title: t.title,
    persist: () => {
      const next = entity.toRecord()
      setGame(t.id, next)
      if (t.dnd) {
        const hp = entity.comp(Body)
        if (hp) setDnd(t.id, { ...t.dnd, hp: { ...t.dnd.hp, cur: Math.max(0, Math.round(hp.get())) } })
      }
      if (t.game) diffAndLogProgression(t.id, before, next, cat)
    }
  }
}

export function creatureTarget(uid: string, world: string | null, cat: Catalog): AbilityTarget {
  const candidate = splitNpcRef(uid) ? uid : world ? npcActorId(world, uid) : uid
  const resolved = findSheet(candidate, world)
  if (!resolved) throw new ToolError('That NPC is not in this save.')
  return sheetTarget(resolved, cat)
}

export function useAbility(
  sheet: string,
  ability: string,
  target: EffectTargetRef | null,
  world: string | null,
  at: Point | null,
  distance: number,
  targets?: EffectTargetRef[]
): string {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const user = GameEntity.fromRecord(s.game, cat)
  const rawList = targets?.length ? targets : target ? [target] : []
  const resolvedByKey = new Map<string, AbilityTarget>()
  const entityTargets: (GameEntity | null)[] = []
  const targetNames: string[] = []
  const resolveRef = (ref: EffectTargetRef): GameEntity | null => {
    if (ref.sheet === s.id) return user
    const key = ref.sheet ? `s:${ref.sheet}` : ref.creature ? `c:${ref.creature}` : ''
    if (!key) return null
    let hit = resolvedByKey.get(key)
    if (!hit) {
      hit = ref.sheet ? sheetTarget(ref.sheet, cat) : ref.creature ? creatureTarget(ref.creature, world, cat) : undefined
      if (hit) {
        resolvedByKey.set(key, hit)
        hit.entity.start()
      }
    }
    if (hit) targetNames.push(hit.title)
    return hit?.entity ?? null
  }
  user.start()
  try {
    for (const ref of rawList) entityTargets.push(resolveRef(ref))
    const found = usableAbilities(user).find((a) => a.uid === ability || a.id === ability || String(a.params.label ?? '').toLowerCase() === ability.toLowerCase())
    if (!found) throw new ToolError(`${s.title} can't use that now.`)
    const done =
      entityTargets.length > 1
        ? found.useMany(user, entityTargets, { at, distance })
        : found.use({ user, target: entityTargets[0] ?? (rawList.length ? null : user), at, distance })
    if (done !== true) throw new ToolError(done)
    const nextUser = user.toRecord()
    setGame(s.id, nextUser)
    diffAndLogProgression(s.id, s.game, nextUser, cat)
    for (const other of resolvedByKey.values()) other.persist()
    const uniqueNames = [...new Set(targetNames)]
    return `${s.title} used ${String(found.params.label || found.id)}${uniqueNames.length ? ` on ${uniqueNames.join(', ')}` : ''}.`
  } finally {
    user.stop()
    for (const other of resolvedByKey.values()) other.entity.stop()
  }
}

export function awardCharacterXp(
  sheet: string,
  opts: { amount: number; reason?: string }
): { gained: number; level: number; xp: number; unspent: number; offers: PendingClassUnlock[] } {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const before = s.game
  const entity = GameEntity.fromRecord(before, cat)
  const offers: PendingClassUnlock[] = []
  entity.start()
  try {
    entity.on(OnClassOffer, (p) => {
      offers.push({ classId: p.classId, label: p.label, signal: p.signal, prompt: p.prompt, triggeredAt: p.triggeredAt })
    })
    const prog = entity.ensure(Progression)
    const res = prog.grantXp(opts.amount, opts.reason ?? '')
    const after = entity.toRecord()
    setGame(s.id, after)
    diffAndLogProgression(s.id, before, after, cat)
    return { gained: res.gained, level: res.level, xp: res.xp, unspent: prog.unspent, offers }
  } finally {
    entity.stop()
  }
}

export function setCharacterClass(
  sheet: string,
  opts: {
    action: 'add' | 'remove' | 'level' | 'accept_offer' | 'dismiss_offer'
    classId: string
    level?: number
    cost?: ClassGrantCost
    bypassConditions?: boolean
    reason?: string
  }
): { message: string; cls: CharacterClass | null; offers: PendingClassUnlock[] } {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const before = s.game
  const entity = GameEntity.fromRecord(before, cat)
  entity.start()
  try {
    const classes = entity.ensure(Progression)
    let message = ''
    if (opts.action === 'add') {
      const res = classes.grantClass(opts.classId, {
        level: opts.level,
        cost: opts.cost,
        bypassConditions: opts.bypassConditions,
        reason: opts.reason
      })
      if (!res.ok) throw new ToolError((res.reasons ?? ['Cannot grant class.']).join('; '))
      message = `${s.title} gained class ${res.cls?.title ?? opts.classId} (Lv ${res.cls?.level ?? 1}).`
    } else if (opts.action === 'remove') {
      const removed = classes.loseClass(opts.classId, opts.reason || 'removed')
      if (!removed) throw new ToolError(`${s.title} does not have class "${opts.classId}".`)
      message = `${s.title} permanently lost class ${opts.classId}.`
    } else if (opts.action === 'level') {
      const cls = classes.byId(opts.classId)
      if (!cls) throw new ToolError(`${s.title} does not have class "${opts.classId}".`)
      const done = classes.levelClass(opts.classId, opts.level ?? cls.level + 1, { cost: opts.cost, reason: opts.reason })
      if (done !== true) throw new ToolError(done)
      message = `${s.title}'s ${cls.title} is now level ${cls.level} (character level ${classes.level}).`
    } else if (opts.action === 'accept_offer') {
      const res = classes.acceptUnlock(opts.classId, { level: opts.level, cost: opts.cost })
      if (!res.ok) throw new ToolError((res.reasons ?? ['Cannot accept offer.']).join('; '))
      message = `${s.title} unlocked class ${res.cls?.title ?? opts.classId}.`
    } else {
      const ok = classes.dismissUnlock(opts.classId)
      message = ok ? `Dismissed offer for ${opts.classId}.` : `No pending offer for ${opts.classId}.`
    }
    const after = entity.toRecord()
    setGame(s.id, after)
    diffAndLogProgression(s.id, before, after, cat)
    return {
      message,
      cls: classes.byId(opts.classId),
      offers: [...classes.pendingUnlocks]
    }
  } finally {
    entity.stop()
  }
}

export function setCharacterTrait(
  sheet: string,
  opts: { action: 'add' | 'remove' | 'reset'; traitId: string; sourceClass?: string; permanent?: boolean; reason?: string }
): { message: string } {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const before = s.game
  const entity = GameEntity.fromRecord(before, cat)
  entity.start()
  try {
    const traits = entity.ensure(Traits)
    let message = ''
    if (opts.action === 'add') {
      const tpl = cat.template('game_trait', opts.traitId)
      if (!tpl) throw new ToolError(`Unknown trait template "${opts.traitId}".`)
      const granted = traits.grant({ ...tpl, id: opts.traitId }, { sourceClass: opts.sourceClass, permanent: opts.permanent })
      if (!granted) throw new ToolError(`Could not add trait "${opts.traitId}".`)
      message = `${s.title} gained trait ${granted.title}.`
    } else if (opts.action === 'remove') {
      const removed = traits.removeById(opts.traitId, opts.reason || 'removed')
      if (!removed) throw new ToolError(`${s.title} does not have trait "${opts.traitId}".`)
      message = `${s.title} lost trait ${opts.traitId}.`
    } else {
      const trait = traits.byId(opts.traitId)
      if (!trait) throw new ToolError(`${s.title} does not have trait "${opts.traitId}".`)
      trait.resetUsage()
      message = `Reset cooldown/uses on trait ${trait.title}.`
    }
    const after = entity.toRecord()
    setGame(s.id, after)
    diffAndLogProgression(s.id, before, after, cat)
    return { message }
  } finally {
    entity.stop()
  }
}

export function triggerStoryMoment(
  sheet: string,
  opts: { tag?: string; summary: string; detail?: string; flags?: Record<string, unknown> }
): { offers: PendingClassUnlock[]; logged: number } {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const before = s.game
  const entity = GameEntity.fromRecord(before, cat)
  const offers: PendingClassUnlock[] = []
  entity.start()
  try {
    entity.on(OnClassOffer, (p) => {
      offers.push({ classId: p.classId, label: p.label, signal: p.signal, prompt: p.prompt, triggeredAt: p.triggeredAt })
    })
    entity.emit(OnStoryMoment, StoryPayload.of({
      tag: opts.tag ?? '',
      summary: opts.summary,
      detail: opts.detail ?? '',
      flags: opts.flags ?? (opts.tag ? { [opts.tag]: true } : {})
    }))
    const after = entity.toRecord()
    setGame(s.id, after)
    const logged = diffAndLogProgression(s.id, before, after, cat, [
      { summary: opts.summary, detail: opts.detail, tags: ['story-moment', ...(opts.tag ? [opts.tag] : [])] }
    ])
    return { offers, logged: logged.length }
  } finally {
    entity.stop()
  }
}

export function onEntityMoved(opts: { sheet?: string; world?: string; token?: string; distance?: number }): { triggered: string[] } {
  const cat = catalog()
  const distance = opts.distance ?? 5
  const triggered: string[] = []
  if (opts.sheet) {
    const s = getSheet(opts.sheet)
    if (!s.game) return { triggered }
    const before = s.game
    const entity = GameEntity.fromRecord(before, cat)
    entity.start()
    try {
      entity.on(OnBuffApplied, (p) => triggered.push(p.buff || 'buff'))
      entity.emit(OnMove, MovePayload.of({ distance }))
      const after = entity.toRecord()
      setGame(s.id, after)
      diffAndLogProgression(s.id, before, after, cat)
    } finally {
      entity.stop()
    }
    return { triggered }
  }
  if (opts.world && opts.token) {
    const candidate = splitNpcRef(opts.token) ? opts.token : (findSheet(opts.token, opts.world) ?? npcActorId(opts.world, opts.token))
    const resolved = findSheet(candidate, opts.world)
    if (!resolved) return { triggered }
    return onEntityMoved({ sheet: resolved, distance })
  }
  return { triggered }
}

export function inspectCharacterGame(sheet: string): string {
  const s = getSheet(sheet)
  if (!s.game) {
    return `${s.title} is not initialized in the game yet. Call character_game with action "join" to add them.`
  }
  return describeGameThing(GameEntity.fromRecord(s.game, catalog()), s.title)
}

/** A thing's live game state for agents (a character, a creature or a placed object): what its pieces hold, then every piece in its own words. */
export function describeGameThing(entity: GameEntity, title: string): string {
  const cat = entity.catalog
  entity.start()
  try {
    const prog = entity.comp(Progression)
    const classesComp = entity.comp(Progression)
    const classes = classesComp?.held ?? []
    const offers = classesComp?.pendingUnlocks ?? []
    const traits = entity.comp(Traits)?.held ?? []
    const stats = entity.comp(Body)
    const bag = entity.comp(Inventory)
    const equip = entity.comp(Equipment)
    const buffs = entity.comp(Buffs)?.held ?? []
    const abilities = usableAbilities(entity)
    const res = resourcesOf(entity)
    const lines: string[] = [`# ${title} (Game State)`]
    if (prog) lines.push(`Level ${prog.level} · ${prog.xp}/${prog.xpNeeded()} XP`)
    if (res.length) lines.push(`Resources: ${res.map((r) => `${r.label} (${r.stat}): ${Math.round(r.current)}/${Math.round(r.max)}`).join(', ')}`)
    if (stats) {
      const statList = cat.stats().map((st) => `${st.id}=${Math.round(stats.value(st.id) * 100) / 100}`)
      if (statList.length) lines.push(`Stats: ${statList.join(', ')}`)
    }
    if (classes.length) {
      lines.push(
        `Classes: ${classes
          .map((c) => `${c.title} [${c.id}] Lv ${c.level}${c.isActive() ? '' : ` (restricted: ${c.restrictionReasons().join('; ')})`}`)
          .join('; ')}`
      )
    }
    if (offers.length) lines.push(`Pending class offers: ${offers.map((o) => `${o.label} [${o.classId}]`).join(', ')}`)
    if (traits.length) {
      lines.push(
        `Traits: ${traits
          .map((t) => `${t.title} [${t.id}]${t.isActive() ? '' : ' [inactive]'}${t.exhausted ? ' [exhausted]' : t.cooldownLeft > 0 ? ` (${Math.ceil(t.cooldownLeft)}s cd)` : ''}`)
          .join('; ')}`
      )
    }
    if (bag) {
      const bagText = bag.items.map((i) => `${String(i.params.label || i.id)} [${i.id}]${i.count > 1 ? ` x${i.count}` : ''}${i.usable() ? ' (usable)' : ''}`).join(', ')
      lines.push(`Inventory (${bag.gold} gold): ${bagText || 'empty'}`)
    }
    if (equip) {
      const worn = equip
        .slotList()
        .map((sl) => {
          const item = equip.inSlot(sl.id)
          return item ? `${sl.id}: ${String(item.params.label || item.id)} [${item.id}]` : `${sl.id}: empty`
        })
        .join(', ')
      lines.push(`Equipment: ${worn}`)
    }
    if (buffs.length) {
      lines.push(
        `Buffs: ${buffs
          .map((b) => `${b.id}${b.stacks > 1 ? ` x${b.stacks}` : ''}${Number.isFinite(b.remaining) ? ` (${Math.round(b.remaining)}s)` : ''}`)
          .join(', ')}`
      )
    }
    if (abilities.length) {
      lines.push(
        `Abilities: ${abilities
          .map((a) => `${String(a.params.label || a.id)} [${a.id}]`)
          .join(', ')}`
      )
    }
    const pieces = pieceLines(entity)
    if (pieces.length) lines.push('Pieces:', ...pieces.map((l) => `  ${l}`))
    return lines.join('\n')
  } finally {
    entity.stop()
  }
}

export function changeResource(
  sheet: string,
  opts: { resourceId?: string; delta?: number; setValue?: number }
): { label: string; from: number; to: number; max: number } {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const entity = GameEntity.fromRecord(s.game, cat)
  const targetStat = (opts.resourceId || 'health').trim()
  const res = targetStat === 'health' ? (entity.comp(Body) ?? Resource.of(entity, 'health')) : Resource.of(entity, targetStat)
  if (!res) throw new ToolError(`${s.title} has no resource "${targetStat}".`)
  const from = res.get()
  const next = opts.setValue !== undefined ? opts.setValue : from + (opts.delta ?? 0)
  res.set(next)
  setGame(s.id, entity.toRecord())
  const label = cat.stat(targetStat)?.label ?? targetStat
  return { label, from, to: res.get(), max: res.max() }
}

export function equipCharacterItem(sheet: string, itemRef: string, slotId?: string): string {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const entity = GameEntity.fromRecord(s.game, cat)
  const bag = entity.comp(Inventory)
  const equip = entity.comp(Equipment)
  if (!bag || !equip) throw new ToolError(`${s.title} cannot equip items.`)
  const item = bag.items.find((i) => i.id === itemRef || i.uid === itemRef || String(i.params.label || '').toLowerCase() === itemRef.toLowerCase())
  if (!item) throw new ToolError(`No "${itemRef}" in ${s.title}'s inventory.`)
  const fitting = equip.fitting(item)
  const targetSlot = slotId?.trim() || fitting[0]
  if (!targetSlot) throw new ToolError(`"${String(item.params.label || item.id)}" does not fit any equipment slot on ${s.title}.`)
  entity.start()
  try {
    const res = equip.equip(item, targetSlot)
    if (res !== true) throw new ToolError(`Could not equip: ${res}.`)
    setGame(s.id, entity.toRecord())
    return `Equipped ${String(item.params.label || item.id)} into ${targetSlot} on ${s.title}.`
  } finally {
    entity.stop()
  }
}

export function unequipCharacterSlot(sheet: string, slotId: string): string {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const entity = GameEntity.fromRecord(s.game, cat)
  const equip = entity.comp(Equipment)
  if (!equip) throw new ToolError(`${s.title} has no equipment slots.`)
  entity.start()
  try {
    const res = equip.unequip(slotId)
    if (res !== true) throw new ToolError(`Could not unequip ${slotId}: ${res}.`)
    setGame(s.id, entity.toRecord())
    return `Unequipped ${slotId} on ${s.title}.`
  } finally {
    entity.stop()
  }
}

export function useCharacterItem(sheet: string, itemRef: string, targetSheet?: string): string {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const user = GameEntity.fromRecord(s.game, cat)
  const t = targetSheet && targetSheet !== s.id ? getSheet(targetSheet) : null
  if (t && !t.game) throw new ToolError(`${t.title} is not in the game.`)
  const targetEntity = t?.game ? GameEntity.fromRecord(t.game, cat) : null
  const bag = user.comp(Inventory)
  const equip = user.comp(Equipment)
  const candidates = [...(bag?.items ?? []), ...(equip ? equip.slotList().map((sl) => equip.inSlot(sl.id)).filter((x): x is NonNullable<typeof x> => Boolean(x)) : [])]
  const item = candidates.find((i) => i.id === itemRef || i.uid === itemRef || String(i.params.label || '').toLowerCase() === itemRef.toLowerCase())
  if (!item) throw new ToolError(`No "${itemRef}" found on ${s.title}.`)
  user.start()
  targetEntity?.start()
  try {
    const res = item.use({ user, target: targetSheet === s.id ? user : (targetEntity ?? user), at: null, distance: 0 })
    if (res !== true) throw new ToolError(`Could not use ${String(item.params.label || item.id)}: ${res}.`)
    setGame(s.id, user.toRecord())
    if (t && targetEntity) setGame(t.id, targetEntity.toRecord())
    return `${s.title} used ${String(item.params.label || item.id)}${t ? ` on ${t.title}` : ''}.`
  } finally {
    user.stop()
    targetEntity?.stop()
  }
}

export function applyCharacterBuff(sheet: string, buffId: string): string {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const def = cat.template(BUFF_TEMPLATES, buffId)
  if (!def) throw new ToolError(`Unknown buff template "${buffId}".`)
  const before = s.game
  const entity = GameEntity.fromRecord(before, cat)
  entity.start()
  try {
    const buffs = entity.ensure(Buffs)
    const applied = buffs.apply(def, entity)
    if (!applied) throw new ToolError(`Could not apply buff "${buffId}" to ${s.title}.`)
    const after = entity.toRecord()
    setGame(s.id, after)
    diffAndLogProgression(s.id, before, after, cat)
    return `Applied buff ${applied.id}${applied.stacks > 1 ? ` (x${applied.stacks})` : ''} to ${s.title}.`
  } finally {
    entity.stop()
  }
}

export function removeCharacterBuff(sheet: string, buffIdOrTag: string): string {
  const s = getSheet(sheet)
  if (!s.game) throw new ToolError(`${s.title} is not in the game.`)
  const cat = catalog()
  const before = s.game
  const entity = GameEntity.fromRecord(before, cat)
  entity.start()
  try {
    const buffs = entity.comp(Buffs)
    const matches = buffs ? buffs.matching(buffIdOrTag, '') : []
    const byTag = matches.length || !buffs ? [] : buffs.matching('', buffIdOrTag)
    const hits = matches.length ? matches : byTag
    if (!buffs || !hits.length) throw new ToolError(`${s.title} has no active buff matching "${buffIdOrTag}".`)
    for (const b of hits) buffs.removeBuff(b)
    const after = entity.toRecord()
    setGame(s.id, after)
    diffAndLogProgression(s.id, before, after, cat)
    return `Removed ${hits.length} buff${hits.length === 1 ? '' : 's'} matching "${buffIdOrTag}" from ${s.title}.`
  } finally {
    entity.stop()
  }
}
