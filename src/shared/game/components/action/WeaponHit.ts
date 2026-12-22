import { HARM, type EffectGroup } from '../../effectGroups'
import { entryLink, registerComponent, type Component, type GameEntity, type TooltipRow } from '../../core'
import { ITEM_KIND } from '../../templateKinds'
import { Ability } from '../Abilities'
import { ActionPiece, actionValue, contextOf, expectedActionValue, type ActionEvent, type UseContext } from '../Action'
import { OnHit } from '../../signals/combat/OnHit'
import { DamageDealtPayload } from '../../signals/payloads/DamageDealtPayload'
import { Item } from '../Inventory'
import { Body } from '../Body'
import { Weapon } from '../item/Weapon'

export class WeaponHit extends ActionPiece {
  static readonly type: string = 'action.weaponHit'
  static readonly DESCRIPTION: string = 'Hits the target with the weapon this ability is inside: its damage and damage type, any number of times. Each hit sends OnHit to the item.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    times: { kind: 'number' as const, default: 1, min: 1, description: 'How many hits, e.g. 3 for a burst.' },
    bonus: { kind: 'formula' as const, default: '0', description: 'Added to each hit\'s damage, e.g. user.str.' }
  }
  static readonly SENTENCE: string = 'Hit the {who} with this weapon {times}×[, adding {bonus} each hit]'
  static readonly GROUP: EffectGroup | null = HARM
  static readonly ICON: string = 'Swords'

  private weapon(): Weapon | null {
    const item = this.action?.parent
    return item instanceof Item ? (item.comps.find((c): c is Weapon => c instanceof Weapon) ?? null) : null
  }

  canApply(host: Component | GameEntity): true | string {
    return host instanceof Ability ? true : 'only in an ability inside a weapon'
  }

  canUse(ctx: UseContext): true | string {
    if (!this.weapon()) return 'it is not inside a weapon'
    if (!ctx.target?.comp(Body) || ctx.target.comp(Body)?.isDead) return 'nothing to hit'
    return true
  }

  handle(event: ActionEvent): void {
    const weapon = this.weapon()
    const item = weapon?.item
    const health = event.target?.comp(Body)
    if (!weapon || !item || !health || !event.target) return
    const from = health.get()
    let hits = 0
    for (let i = 0; i < Number(this.params.times); i++) {
      if (health.isDead) break
      const amount = actionValue(`(${String(weapon.params.damage)}) + (${String(this.params.bonus)})`, { ...event, hit: i }, `${this.seed(event)}:${i}`)
      health.damage(amount, { type: String(weapon.params.damageType), cause: item.id, source: event.user }, contextOf(event, 1))
      item.fire('OnHit', event, DamageDealtPayload.of({ amount, type: String(weapon.params.damageType), cause: item.id, source: event.user.uid, target: event.target.uid }))
      hits++
    }
    const to = health.get()
    const dealt = from - to
    if (!event.nonTriggering && dealt > 0) {
      event.user.emit(OnHit, DamageDealtPayload.of({ amount: dealt, type: String(weapon.params.damageType), cause: item.id, source: event.user.uid, target: event.target.uid }), contextOf(event, 1))
    }
    this.report(event, { hits, from, to }, `${entryLink(ITEM_KIND, item.id)} hit ${event.target.named} ${hits === 1 ? 'once' : `${hits} times`} for ${dealt} (${from} → ${to} HP)${health.isDead ? `; ${event.target.named} is down` : ''}.`)
    this.next(event)
  }

  tooltipRows(): TooltipRow[] {
    const weapon = this.weapon()
    const times = Number(this.params.times)
    const bonus = String(this.params.bonus).trim()
    const damage = weapon ? `${String(weapon.params.damage)}${bonus && bonus !== '0' ? ` + ${bonus}` : ''}` : 'the weapon\'s damage'
    return [{ label: 'Hits', value: times > 1 ? `${times} × ${damage}` : damage }]
  }

  score(ctx: UseContext): number {
    const weapon = this.weapon()
    const health = ctx.target?.comp(Body)
    if (!this.action || !weapon || !ctx.target || !health || health.isDead) return 0
    const times = Math.max(1, Math.floor(Number(this.params.times) || 1))
    const raw = Math.max(0, expectedActionValue(`(${String(weapon.params.damage)}) + (${String(this.params.bonus)})`, { ...ctx, action: this.action }))
    const expected = health.resolve(raw, { type: String(weapon.params.damageType), cause: weapon.item?.id ?? 'weapon', source: ctx.user }) * times
    return expected * (expected >= health.get() ? 1.5 : 1)
  }
}

registerComponent(WeaponHit)
