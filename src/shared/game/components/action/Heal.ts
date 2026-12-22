import { HELP, type EffectGroup } from '../../effectGroups'
import { registerComponent, type TooltipRow } from '../../core'
import { ActionPiece, expectedActionValue, type ActionEvent, type UseContext } from '../Action'
import { isMendable } from '../../interfaces/Mendable'
import { isRestorable } from '../../interfaces/Restorable'
import { registerLegacyTriggerAction } from '../../triggerActions'

export class Heal extends ActionPiece {
  static readonly type: string = 'action.heal'
  static readonly DESCRIPTION: string = 'Heals the target once.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    amount: { kind: 'formula' as const, default: '1d8', description: 'Health restored, e.g. 1d8 + user.wis.' }
  }
  static readonly SENTENCE: string = 'Heal the {who} for {amount}'
  static readonly GROUP: EffectGroup | null = HELP
  static readonly ICON: string = 'HeartPulse'

  tooltipRows(): TooltipRow[] {
    return [{ label: 'Heals', value: String(this.params.amount) }]
  }

  handle(event: ActionEvent): void {
    const name = event.target?.named ?? 'No one'
    if (event.target?.comps.find(isRestorable)?.isFallen()) return this.report(event, {}, `${name} is down and cannot be healed.`)
    const body = event.target?.comps.find(isMendable)
    if (!body) return this.report(event, {}, `${name} cannot be healed.`)
    const amount = this.value(String(this.params.amount), event)
    const from = body.health().now
    body.mend(amount, event.action.id)
    const to = body.health().now
    this.report(event, { amount, from, to }, `Healed ${name} for ${to - from} (${from} → ${to} HP).`)
    this.next(event)
  }

  score(ctx: UseContext): number {
    if (!this.action || ctx.target?.comps.find(isRestorable)?.isFallen()) return 0
    const health = ctx.target?.comps.find(isMendable)?.health()
    const missing = health ? Math.max(0, health.max - health.now) : 0
    if (!health || missing <= 0) return 0
    const expected = Math.max(0, expectedActionValue(String(this.params.amount), { ...ctx, action: this.action }))
    return Math.min(missing, expected) * (missing / Math.max(1, health.max) + 0.5)
  }
}

registerComponent(Heal)
const n = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
registerLegacyTriggerAction('modify_health', (p) => (n(p.amount, 0) >= 0 ? [{ type: Heal.type, amount: String(n(p.amount, 0)) }] : [{ type: 'action.damage', amount: String(-n(p.amount, 0)), damageType: String(p.damageType ?? '') }]))
registerLegacyTriggerAction('rest_party', (p) => [{ type: Heal.type, amount: String(n(p.healAmount, 50)) }])
