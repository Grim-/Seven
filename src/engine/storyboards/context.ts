import { GameEntity, type ComponentDef, type EntityRecord } from '@shared/game/core'
import type { WorldMutation } from '@shared/game/mutations'
import type { GameSave } from '@shared/game/save'
import { buildActorStoryVars, foreignTexts, resolveDynamicActorTargets, type Storyboard, type StoryboardRunResult, type StoryNode } from '@shared/game/storyboards'
import type { RunValue, StoryboardRunState } from '@shared/game/storyboards/run'
import { referencesIn } from '@shared/text'
import { gameCatalog } from '../../modules/game/characters'
import { runEffects } from '../effects/run'
import { findSheet, getSheet } from '../library/sheets'
import { newId } from '../util/fs'
import { noteFailure, report } from '../util/report'
import { applyWorldMutations } from '../worlds/mutations'
import { saveInPlay } from '../worlds/playLayer'
import { saves } from '../worlds/saves'
import { actorScope } from '../worlds/scope'
import { evaluateWorldSimulation } from '../worlds/simulation'
import { worlds } from '../worlds/store'

/** Everything a node handler can read or change on the run it belongs to. */
export class RunContext {
  /** Set once the run finishes under this context, so the caller gets the result packet back with it. */
  result: StoryboardRunResult | null = null

  /** Something changed the world, so the world's reactive cascade still owes a pass. */
  private worldDirty = false

  constructor(readonly run: StoryboardRunState) {}

  get board(): Storyboard {
    return this.run.board
  }

  /** The world this board acts on: its own target world when it names one, otherwise the world the run started in. */
  get world(): string {
    const b = this.run.board
    if (b.targetWorldMode === 'specific' && b.targetWorldId?.trim()) return b.targetWorldId.trim()
    return this.run.world
  }

  get isStandalone(): boolean {
    return !this.world
  }

  save(): GameSave | null {
    const world = this.world
    if (!world || !worlds.exists(world)) return null
    const own = this.run.saveId ? saves.read(this.run.saveId) : null
    return own && own.world === world ? own : saveInPlay(world, true)
  }

  playerSheet(): string | null {
    const save = this.save()
    const world = this.world
    return this.run.caller.actorSheet || save?.party?.[0] || (world && worlds.exists(world) ? worlds.meta(world).player : null) || null
  }

  playerGame(): EntityRecord | null {
    const sheet = this.playerSheet()
    if (!sheet) return null
    try {
      return getSheet(findSheet(sheet, this.world || null) ?? sheet).game ?? null
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not load the player "${sheet}" for "${this.run.root.title}"`)
      return null
    }
  }

  playerEntity(): GameEntity | null {
    const game = this.playerGame()
    if (!game) return null
    const entity = GameEntity.fromRecord(game, gameCatalog())
    const save = this.save()
    const sheet = this.playerSheet()
    if (save && sheet) entity.scope = actorScope(save, findSheet(sheet, this.world || null) ?? sheet)
    return entity
  }

  /** Save flags, the run's own vars and the automatic `{{player.*}}` / `{{party.*}}` vars. */
  flags(): Record<string, RunValue> {
    const save = this.save()
    const raw = { ...(save?.flags ?? {}), ...this.run.vars }
    return { ...buildActorStoryVars({ playerSheet: this.playerSheet(), party: save?.party, flags: raw }), ...raw }
  }

  /** Sets a run var, and the matching world flag when the run acts on a world. */
  setFlag(key: string, value: RunValue | null): void {
    if (!key) return
    if (value === null) {
      const { [key]: _gone, ...rest } = this.run.vars
      this.run.vars = rest
    } else {
      this.run.vars = { ...this.run.vars, [key]: value }
    }
    if (this.isStandalone) return
    this.applyMutations([value === null ? { kind: 'clear_flag', flag: key } : { kind: 'set_flag', flag: key, value }])
  }

  /**
   * Applies world mutations to the run's world and lets the world react, whether or not Play is
   * open; returns their log lines.
   */
  applyMutations(mutations: WorldMutation[], actorSheet?: string | null): string[] {
    if (this.isStandalone || !mutations.length) return []
    if (!this.save()) {
      report(
        'warning',
        'storyboard',
        `"${this.run.root.title}" tried to change ${this.world}, which has no save in play`
      )
      return []
    }
    try {
      const log = applyWorldMutations(this.world, mutations, { actorSheet: actorSheet ?? this.playerSheet() }).log
      this.worldDirty = true
      return log
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not change the world for "${this.run.root.title}"`)
      return []
    }
  }

  /** Runs the world's reactive cascade once for everything this run changed. */
  settleWorld(): void {
    if (!this.worldDirty || this.isStandalone) return
    this.worldDirty = false
    try {
      evaluateWorldSimulation(this.world, `storyboard:${this.run.root.title}`)
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not settle ${this.world} after "${this.run.root.title}"`)
    }
  }

  /** Posts to the world's board. */
  post(author: string, message: string): void {
    if (this.isStandalone || !message.trim()) return
    try {
      worlds.post(this.world, author, 'ALL', message)
    } catch (err) {
      noteFailure(err, 'storyboard', `Could not post to the board of ${this.world}`)
    }
  }

  recordBeat(line: string): void {
    const clean = line.trim()
    if (!clean) return
    this.harvestText(clean)
    this.run.chronicle = [...this.run.chronicle, clean]
  }

  addRef(raw: string): void {
    const clean = raw.trim()
    if (!clean.startsWith('@') || this.run.refs.includes(clean)) return
    this.run.refs = [...this.run.refs, clean]
  }

  cue(kind: string, data: Record<string, unknown>): void {
    this.run.cues = [...this.run.cues, { id: newId('cue'), kind, data }]
  }

  /** Sheets an actor ref points at (`@player`, `@party:*`, or a sheet id). */
  targets(actorRef: string | undefined, seed: string): string[] {
    const save = this.save()
    return resolveDynamicActorTargets(actorRef, { playerSheet: this.playerSheet(), party: save?.party, flags: this.flags(), seed })
  }

  /** Runs game effects on each target of `actorRef`, recording what happened and cueing screens to show it. */
  runEffectDefs(title: string, defs: ComponentDef[], actorRef?: string, fromCaller = false): void {
    if (!defs.length) return
    const resolved = this.targets(actorRef || '@player', title)
    const sheets = resolved.length ? resolved : [this.playerSheet() || '']
    const summary: string[] = []
    for (const raw of sheets) {
      const sheet = raw.replace(/^@sheet:/, '').trim()
      if (sheet) this.addRef(`@sheet:${sheet}`)
      const ref = sheet ? { sheet } : null
      try {
        const done = runEffects({
          defs,
          actorSheet: this.run.caller.actorSheet ?? undefined,
          linkPath: this.run.caller.linkPath,
          user: fromCaller ? this.run.caller.caster ?? ref : ref,
          target: ref,
          world: this.isStandalone ? null : this.world
        })
        this.cue('outcome', { outcome: done, targets: [sheet ? `sheet:${sheet}` : null] })
        if (done.view.length && !this.isStandalone) this.cue('view', { events: done.view, title, world: this.world })
        summary.push(...done.results.map((r) => r.line), ...done.lines)
      } catch (err) {
        noteFailure(err, 'storyboard', `Could not run ${title}`)
      }
    }
    const lines = summary.filter(Boolean)
    if (!lines.length) return
    this.recordBeat(`**${title}:** ${lines.join(' · ')}`)
    this.cue('toast', { tone: 'info', title, text: lines.slice(0, 2).join(' · ') })
  }

  harvestText(text?: string | null): void {
    if (!text) return
    for (const r of referencesIn(text)) this.addRef(`@${r.kind}:${r.ref}`)
  }

  /** Every `@` entity a node names, so the result packet can link them for the agent. */
  harvestNode(node: StoryNode): void {
    const foreign = foreignTexts(node)
    if (foreign) {
      for (const text of foreign) this.harvestText(text)
      return
    }
    const d = node.data
    const typed = (kind: string, id?: string) => {
      const clean = id?.trim()
      if (!clean || clean.startsWith('{{')) return
      if (clean.startsWith('@')) {
        if (clean.includes(':')) this.addRef(clean)
        return
      }
      this.addRef(`@${kind}:${clean}`)
    }
    typed('sheet', d.speakerSheet)
    typed('sheet', d.speakerRef)
    typed('sheet', d.actorRef)
    typed('place', d.placeKey)
    typed('region', d.regionKey)
    typed('item', d.itemId)
    typed('faction', d.factionId)
    typed('monster', d.monsterId)
    typed('world', d.targetWorldId)
    for (const c of d.cast ?? []) typed('sheet', c.sheetId)
    for (const l of d.lines ?? []) {
      typed('sheet', l.speakerSheet)
      this.harvestText(l.text)
    }
    for (const m of d.mutations ?? []) {
      if ('npcId' in m && m.npcId) typed('sheet', m.npcId)
      if ('placeKey' in m && m.placeKey) typed('place', m.placeKey)
      if ('regionKey' in m && m.regionKey) typed('region', m.regionKey)
      if ('factionId' in m && m.factionId) typed('faction', m.factionId)
      if ('itemId' in m && m.itemId) typed('item', m.itemId)
    }
    this.harvestText(d.text)
    this.harvestText(d.caption)
    this.harvestText(d.openingPrompt)
    this.harvestText(d.directorNote)
    this.harvestText(d.boardMessage)
  }
}
