import { ABILITY_TEMPLATES } from '../templateKinds'
import type { UpholdingCast } from '../interfaces/Upheld'
import type { AbilityUser } from '../interfaces/AbilityUser'
import { Component, createComponent, evaluate, registerComponent, rollInt, type ComponentDef, type GameEntity, type TooltipRow } from '../core'
import { contest, rollCheck } from '../rules/check'
import { OnHurt } from '../signals/body/OnHurt'
import { OnCast } from '../signals/abilities/OnCast'
import { OnUse } from '../signals/actions/OnUse'
import { UsePayload } from '../signals/payloads/UsePayload'
import { isClassHolder } from '../interfaces/ClassHolder'
import { HARM, HELP } from '../effectGroups'
import { Resource } from './Resource'
import { Action, ActionPiece, actionHasGroup, chainScore, contextOf, type EffectLane, type UseContext } from './Action'
import { Equipment, Inventory, Item, Wearable } from './Inventory'
import { ItemResource } from './item/ItemResource'
import { Weapon } from './item/Weapon'

export { ActionPiece as AbilityPiece, type ActionEvent as AbilityEvent } from './Action'

export type AbilityTargetMode = 'single' | 'self' | 'multi' | 'cleave' | 'group'
export type AbilityTargetSide = 'auto' | 'enemy' | 'ally' | 'any'

export interface AbilityTargeting {
  mode: AbilityTargetMode
  side: 'enemy' | 'ally' | 'any'
  count: number
  allowRepeat: boolean
  areaRadius: number
}

/** Picks up to `count` adjacent indices centered on `centerIndex` in a linear formation list. */
export function cleaveIndices(length: number, centerIndex: number, count: number): number[] {
  if (length <= 0 || centerIndex < 0 || centerIndex >= length) return []
  const max = Math.max(1, Math.min(length, Math.round(count)))
  const out = [centerIndex]
  for (let offset = 1; out.length < max; offset++) {
    const left = centerIndex - offset
    const right = centerIndex + offset
    if (left < 0 && right >= length) break
    if (left >= 0 && out.length < max) out.push(left)
    if (right < length && out.length < max) out.push(right)
  }
  return out.sort((a, b) => a - b)
}


function isClassActiveOnEntity(entity: GameEntity | null, classId: string): boolean {
  if (!entity || !classId) return false
  const classes = entity.comps.find(isClassHolder)
  return Boolean(classes?.isClassActive(classId))
}

function parentActiveHost(comp: Component): { isActive: () => boolean } | null {
  const p = comp.parent
  if (p instanceof Component && 'isActive' in p && typeof (p as { isActive?: unknown }).isActive === 'function') {
    return p as Component & { isActive: () => boolean }
  }
  return null
}

export function hasWieldedWeapon(entity: GameEntity | null | undefined): boolean {
  const equip = entity?.comp(Equipment)
  if (!equip) return false
  return equip.comps.some((c) => c instanceof Item && c.comps.some((p) => p instanceof Weapon))
}

export class Ability extends Action {
  static readonly type: string = 'ability'
  static readonly LABEL: string = 'Ability'
  static readonly ICON: string = 'Wand2'
  static readonly DESCRIPTION: string = 'An ability or spell. Using it pays its cost and sends OnUse to its pieces, which chain by sending further events.'
  static readonly PARAMS = {
    id: { kind: 'template' as const, templateKind: ABILITY_TEMPLATES, default: '', description: 'Which ability this is.' },
    label: { kind: 'text' as const, default: '', description: 'Its name.' },
    image: { kind: 'image' as const, default: '', description: 'Picture or icon artwork for this ability or spell.', section: 'Appearance' },
    description: { kind: 'text' as const, default: '', description: 'Short description or rules summary.' },
    cost: { kind: 'values' as const, templateKind: 'stat', default: {}, description: 'Resource stat id to amount spent on use.', section: 'Costs' },
    range: { kind: 'number' as const, default: 5, min: 0, description: 'Reach in feet. 0 is self only.', section: 'Timing and reach' },
    concentration: { kind: 'flag' as const, default: false, description: 'Lasts only while its caster keeps concentrating: one at a time, casting another ends it, and a failed save after taking damage ends everything it keeps going.', section: 'Timing and reach' },
    concentrationCheck: { kind: 'template' as const, templateKind: 'check', default: 'con', description: 'The check the caster rolls to keep concentrating after taking damage.', section: 'Timing and reach' },
    concentrationDc: { kind: 'formula' as const, default: 'max(10, floor(damage / 2))', description: 'DC of that save; damage is the damage taken.', section: 'Timing and reach' },
    weaponRange: { kind: 'flag' as const, default: false, description: 'Use the reach of the weapon it is inside instead of Range.', section: 'Timing and reach' },
    unarmedOnly: { kind: 'flag' as const, default: false, description: 'Only available when no weapon is equipped (e.g. fists). Natural weapons like claws leave this off.', section: 'Timing and reach' },
    itemCost: { kind: 'values' as const, default: {}, description: 'Item resource id (charges, a magazine) to amount spent, from the item it is inside.', section: 'Costs' },
    uses: { kind: 'values' as const, templateKind: 'game_item', default: {}, description: 'Items used up from the inventory on each use, e.g. an arrow.', section: 'Costs' },
    action: { kind: 'choice' as const, default: 'action', choices: ['action', 'bonus', 'free'], description: 'What it takes in a battle turn.', section: 'Timing and reach' },
    targetMode: { kind: 'choice' as const, default: 'single', choices: ['single', 'self', 'multi', 'cleave', 'group'], description: 'How targets are picked: single, self, multi (pick up to Count), cleave (target + neighbours), or group (whole side).', section: 'Targeting' },
    targetSide: { kind: 'choice' as const, default: 'auto', choices: ['auto', 'enemy', 'ally', 'any'], description: 'Which side can be targeted (auto infers from harm/help pieces).', section: 'Targeting' },
    targetCount: { kind: 'number' as const, default: 1, min: 1, description: 'Max targets for multi-pick or cleave abilities.', section: 'Targeting' },
    allowRepeat: { kind: 'flag' as const, default: false, description: 'For multi-pick abilities (like Magic Missile), allow picking the same target more than once.', section: 'Targeting' },
    areaRadius: { kind: 'number' as const, default: 10, min: 0, description: 'Splash radius in feet around the primary target in Explore view for cleave/splash abilities.', section: 'Targeting' },
    tags: { kind: 'list' as const, default: [], of: { kind: 'text' as const, default: '', description: 'A tag, such as spell or fire.' }, description: 'Tags that boards and effects can check it by, such as spell or melee.', section: 'Tags' },
    sourceClass: { kind: 'template' as const, templateKind: 'game_class', default: '', description: 'Class id that granted this ability, if any.' },
    permanent: { kind: 'flag' as const, default: false, description: 'Keep this ability even if its granting class is lost.' },
    grantedBy: { kind: 'text' as const, default: '', description: 'Id of the item, ability or trait that granted this.', more: true },
    grantedByLabel: { kind: 'text' as const, default: '', description: 'Name of what granted this, shown on the sheet.', more: true }
  }
  static readonly LANES: EffectLane[] = [{ event: 'OnUse', label: 'When used' }]

  canApply(host: Component | GameEntity): true | string {
    if (host instanceof Abilities || host instanceof Item) return true
    if (host instanceof Component && 'isActive' in host) return true
    return 'an ability belongs in abilities, inside an item, or inside a trait'
  }

  get cost(): Record<string, number> {
    return this.params.cost as Record<string, number>
  }

  get itemCost(): Record<string, number> {
    return this.params.itemCost as Record<string, number>
  }

  get usesItems(): Record<string, number> {
    return this.params.uses as Record<string, number>
  }

  get item(): Item | null {
    return this.parent instanceof Item ? this.parent : null
  }

  available(): boolean {
    const item = this.item
    if (item) return item.grantsAbilities()
    const host = parentActiveHost(this)
    if (host) {
      if (!host.isActive()) return false
      if (this.params.unarmedOnly && hasWieldedWeapon(this.entity)) return false
      return true
    }
    if (!(this.parent instanceof Abilities)) return false
    const sourceClass = String(this.params.sourceClass || '')
    if (sourceClass && !this.params.permanent && !isClassActiveOnEntity(this.entity, sourceClass)) return false
    if (this.params.unarmedOnly && hasWieldedWeapon(this.entity)) return false
    return true
  }

  reach(): number {
    const weapon = this.params.weaponRange ? this.item?.comps.find((c): c is Wearable => c instanceof Wearable && c.reach() !== null) : undefined
    return weapon ? (weapon.reach() ?? 0) : Number(this.params.range)
  }

  targeting(): AbilityTargeting {
    const rawMode = String(this.params.targetMode || 'single')
    const validModes = new Set<AbilityTargetMode>(['single', 'self', 'multi', 'cleave', 'group'])
    let mode: AbilityTargetMode = validModes.has(rawMode as AbilityTargetMode) ? (rawMode as AbilityTargetMode) : 'single'
    if (mode === 'single' && this.reach() === 0) mode = 'self'

    const rawSide = String(this.params.targetSide || 'auto')
    const side: 'enemy' | 'ally' | 'any' =
      rawSide === 'enemy' || rawSide === 'ally' || rawSide === 'any'
        ? rawSide
        : mode === 'self'
          ? 'ally'
          : actionHasGroup(this, HARM)
            ? 'enemy'
            : actionHasGroup(this, HELP)
              ? 'ally'
              : 'any'

    const rawCount = Math.max(1, Math.round(Number(this.params.targetCount ?? 1) || 1))
    const count = mode === 'cleave' && rawCount === 1 ? 3 : mode === 'multi' && rawCount === 1 ? 2 : rawCount
    const allowRepeat = Boolean(this.params.allowRepeat)
    const areaRadius = Math.max(0, Number(this.params.areaRadius ?? 10) || 0)
    return { mode, side, count, allowRepeat, areaRadius }
  }

  private spendCosts(user: GameEntity): void {
    for (const [stat, amount] of Object.entries(this.cost)) Resource.of(user, stat)?.spend(amount)
    for (const [id, amount] of Object.entries(this.itemCost)) if (this.item) ItemResource.of(this.item, id)?.spend(amount)
    const bag = user.comp(Inventory)
    for (const [id, count] of Object.entries(this.usesItems)) {
      let left = count
      for (const stack of [...(bag?.items ?? [])]) if (left > 0 && stack.id === id) left -= bag!.take(stack, left)
    }
  }

  private carried(user: GameEntity, id: string): number {
    return user.comp(Inventory)?.items.reduce((sum, i) => sum + (i.id === id ? i.count : 0), 0) ?? 0
  }

  canUse(ctx: UseContext): true | string {
    if (!this.available()) {
      if (this.item) return `${String(this.item.params.label || this.item.id)} has to be worn`
      return this.params.unarmedOnly && hasWieldedWeapon(this.entity) ? 'unavailable while wielding a weapon' : 'it is not known'
    }
    if (ctx.distance > this.reach() && ctx.target !== ctx.user) return 'out of range'
    if (this.params.concentration && !ctx.user.catalog.check(String(this.params.concentrationCheck))) return `its concentration check "${String(this.params.concentrationCheck)}" is not defined`
    for (const [stat, amount] of Object.entries(this.cost)) if ((Resource.of(ctx.user, stat)?.get() ?? 0) < amount) return `not enough ${ctx.user.catalog.stat(stat)?.label ?? stat}`
    for (const [id, amount] of Object.entries(this.itemCost)) {
      const pool = this.item ? ItemResource.of(this.item, id) : null
      if ((pool?.get() ?? 0) < amount) return `not enough ${pool ? String(pool.params.label || id) : id}`
    }
    for (const [id, count] of Object.entries(this.usesItems)) if (this.carried(ctx.user, id) < count) return `needs ${count} ${String(ctx.user.catalog.template(Ability.PARAMS.uses.templateKind, id)?.label || id)}`
    for (const c of this.comps) {
      const check = c instanceof ActionPiece ? c.canUse(ctx) : true
      if (check !== true) return check
    }
    return true
  }

  /** A concentration spell's cast: its caster's spell book now holds it, and whatever this use leaves behind is kept going by it. */
  private startConcentration(user: GameEntity): UpholdingCast | null {
    const book = user.comp(Abilities)
    if (!this.params.concentration || !book) return null
    const cast = crypto.randomUUID()
    book.concentrate(cast, String(this.params.concentrationCheck), String(this.params.concentrationDc))
    return { caster: user.uid, cast }
  }

  use(ctx: UseContext): true | string {
    const check = this.canUse(ctx)
    if (check !== true) return check
    this.spendCosts(ctx.user)
    const upheld = this.startConcentration(ctx.user)
    const used = { action: this.id, target: ctx.target?.uid ?? null }
    ctx.user.emit(OnCast, UsePayload.of(used), contextOf(ctx))
    ctx.user.emit(OnUse, UsePayload.of(used), contextOf(ctx))
    this.fire('OnUse', { ...ctx, upheld })
    return true
  }

  useMany(
    user: GameEntity,
    targets: (GameEntity | null)[],
    base: Omit<UseContext, 'user' | 'target'> & {
      onTarget?: (target: GameEntity | null, index: number, results: import('../../effects').EffectResult[]) => void
    }
  ): true | string {
    const list = targets.length ? targets : [user]
    const check = this.canUse({ ...base, user, target: list[0] })
    if (check !== true) return check
    this.spendCosts(user)
    const upheld = this.startConcentration(user)
    const used = { action: this.id, target: list[0]?.uid ?? null }
    const context = contextOf({ ...base, user, target: list[0] })
    user.emit(OnCast, UsePayload.of(used), context)
    user.emit(OnUse, UsePayload.of(used), context)
    for (let i = 0; i < list.length; i++) {
      const target = list[i]
      const targetResults: import('../../effects').EffectResult[] = []
      this.fire('OnUse', {
        ...base,
        user,
        target,
        upheld,
        collect: (r) => {
          targetResults.push(r)
          base.collect?.(r)
        }
      })
      base.onTarget?.(target, i, targetResults)
    }
    return true
  }

  score(ctx: UseContext): number {
    if (this.canUse(ctx) !== true) return 0
    return chainScore(this, 'OnUse', ctx)
  }

}

export class Abilities extends Component implements AbilityUser {
  static readonly type: string = 'abilities'
  static readonly LABEL: string = 'Abilities'
  static readonly ICON: string = 'BookOpen'
  static readonly DESCRIPTION: string = 'The abilities and spells an entity knows: its spell book.'
  static readonly PARAMS = {}
  /** The cast it is concentrating on, with the check and DC formula of its save; one at a time. */
  private concentration: { cast: string; check: string; dc: string } | null = null
  private rolls = 0

  canApply(host: Component | GameEntity): true | string {
    return 'catalog' in host ? true : 'abilities belong on an entity'
  }

  get known(): Ability[] {
    return this.comps.filter((c): c is Ability => c instanceof Ability)
  }

  find(id: string): Ability | null {
    return this.known.find((a) => a.id === id) ?? null
  }

  /** The cast it is concentrating on ('' when none). */
  get concentratingOn(): string {
    return this.concentration?.cast ?? ''
  }

  /** Starts concentrating on a new cast, dropping the one it held before. */
  concentrate(cast: string, check: string, dc: string): void {
    this.concentration = { cast, check, dc }
  }

  onApplied(): void {
    super.onApplied()
    const entity = this.entity
    if (entity) this.listen(entity, OnHurt, (payload) => this.keepConcentration(entity, payload.amount))
  }

  /** After a hit: the spell's check against its DC formula, or the concentration ends. A check no longer defined can't be passed. */
  private keepConcentration(entity: GameEntity, amount: number): void {
    if (!this.concentration) return
    const check = entity.catalog.check(this.concentration.check)
    if (!check) {
      this.concentration = null
      return
    }
    const roll = rollCheck(entity, check, (sides) => rollInt(entity.uid, `${this.uid}:${entity.at ?? 0}:${this.rolls++}`, 1, sides))
    const dc = evaluate(this.concentration.dc, {
      value: (name) => {
        if (name === 'damage') return amount
        const [who, stat] = name.split('.')
        return who === 'user' && stat ? (entity.stat(stat) ?? undefined) : undefined
      }
    })
    if (!contest(roll, { dc }).passed) this.concentration = null
  }

  protected saveState(): Record<string, unknown> {
    return { ...super.saveState(), concentration: this.concentration }
  }

  protected loadState(state: Record<string, unknown>): void {
    super.loadState(state)
    const held = state.concentration as { cast?: unknown; check?: unknown; dc?: unknown } | null | undefined
    this.concentration =
      held && typeof held.cast === 'string' && held.cast && typeof held.check === 'string' && typeof held.dc === 'string' ? { cast: held.cast, check: held.check, dc: held.dc } : null
  }

  grant(def: ComponentDef, grantedBy: { id: string; label: string }): Ability | null {
    const id = String(def.id ?? '')
    const existing = id ? this.find(id) : null
    if (existing) return existing
    const made = createComponent({ ...def, type: Ability.type, grantedBy: grantedBy.id, grantedByLabel: grantedBy.label })
    return made instanceof Ability && this.add(made) ? made : null
  }

  revokeFrom(grantedBy: string): Ability[] {
    const gone = this.known.filter((a) => String(a.params.grantedBy || '') === grantedBy)
    return gone.filter((a) => this.remove(a))
  }

  stripClassAbilities(classId: string): number {
    let removed = 0
    for (const ability of [...this.known]) {
      if (String(ability.params.sourceClass || '') === classId && !ability.params.permanent) {
        if (this.remove(ability)) removed += 1
      }
    }
    return removed
  }

  tooltipRows(): TooltipRow[] {
    return this.known.map((a) => {
      const cost = Object.entries(a.cost).map(([s, n]) => `${n} ${this.entity?.catalog.stat(s)?.label ?? s}`).join(', ') || 'free'
      const by = String(a.params.grantedByLabel || a.params.grantedBy || '')
      return { label: String(a.params.label || a.id), value: by ? `${cost} · granted by ${by}` : cost }
    })
  }
}

export function usableAbilities(entity: GameEntity): Ability[] {
  const out: Ability[] = []
  const walk = (c: Component) => {
    if (c instanceof Ability) {
      if (c.available()) out.push(c)
      return
    }
    for (const child of c.comps) walk(child)
  }
  for (const c of entity.comps) walk(c)
  return out
}

registerComponent(Ability)
registerComponent(Abilities)
