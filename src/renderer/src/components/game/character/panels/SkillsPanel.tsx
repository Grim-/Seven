import { useState } from 'react'
import { Progression } from '@shared/game/components'
import { checkBonus } from '@shared/game/rules'
import { SearchBox } from '../../../ui'
import { hideTip, showTip } from '../../../ui/TooltipHost'
import { GamePanel } from '../../../../game/ui'
import { cn } from '../../../../lib/cn'
import { EffectTokenButton } from '../../effects/EffectTokenButton'
import type { PanelProps } from './registry'

const TIERS = [
  { name: 'none', tier: 0 },
  { name: 'half', tier: 0.5 },
  { name: 'proficient', tier: 1 },
  { name: 'expertise', tier: 2 }
]
const tierName = (tier: number) => [...TIERS].reverse().find((t) => tier >= t.tier)?.name ?? TIERS[0].name

export function SkillsSection({ comp, entity, catalog, changed }: PanelProps<Progression>) {
  const [filter, setFilter] = useState('')
  const checks = catalog.checks()
  const skillChecks = checks.filter((c) => c.group === 'skill')
  const baseList = skillChecks.length ? skillChecks : checks
  const q = filter.trim().toLowerCase()
  const shown = q ? baseList.filter((c) => c.label.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) : baseList

  return (
    <GamePanel
      title="Skills"
      aside={`${baseList.length} checks`}
      action={
        <SearchBox value={filter} onChange={setFilter} placeholder="Filter…" className="w-32" />
      }
      bodyClassName="p-2.5 [--tone:var(--color-accent)]"
    >
      <div className="grid max-h-[22rem] grid-cols-1 gap-x-4 gap-y-0.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {shown.length === 0 ? (
          <span className="col-span-full text-[12px] text-faint">No matching skills.</span>
        ) : (
          shown.map((def) => {
            const rank = comp.bonus(def.id)
            const own = comp.tier(def.id)
            const best = comp.tierOf(def.id)
            const total = checkBonus(entity, def)
            return (
              <div
                key={def.id}
                onMouseEnter={(e) =>
                  def.description &&
                  showTip(
                    e.currentTarget,
                    def.label,
                    <span className="max-w-xs text-[11.5px] leading-relaxed text-dim">{def.description}</span>,
                    'top'
                  )
                }
                onMouseLeave={() => hideTip('component')}
                className="flex items-center gap-2 border-b border-line/20 py-0.5"
              >
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-ink/90" title={def.id}>
                  {def.label}
                </span>
                <EffectTokenButton
                  name={`${def.label} proficiency`}
                  spec={{
                    kind: 'choice',
                    choices: TIERS.map((t) => t.name),
                    default: TIERS[0].name,
                    description: best > own ? `Proficiency in ${def.label} (classes give ${tierName(best)})` : `Proficiency in ${def.label}`
                  }}
                  value={tierName(own)}
                  onChange={(v) => {
                    comp.setTier(def.id, TIERS.find((t) => t.name === v)?.tier ?? 0)
                    changed()
                  }}
                />
                <EffectTokenButton
                  name={def.label}
                  spec={{ kind: 'number', default: 0, description: `Flat bonus for ${def.label}` }}
                  value={rank}
                  onChange={(v) => {
                    comp.setBonus(def.id, typeof v === 'number' ? v : 0)
                    changed()
                  }}
                />
                <span
                  className={cn(
                    'w-9 shrink-0 border px-1 py-0.5 text-center font-ui text-[11px] font-bold',
                    total > rank
                      ? 'border-ok/40 bg-ok/10 text-ok'
                      : total < rank
                        ? 'border-alert/40 bg-alert/10 text-alert'
                        : 'border-line/40 tone-panel-50 text-dim'
                  )}
                  title="Total check bonus"
                >
                  {total >= 0 ? `+${total}` : String(total)}
                </span>
              </div>
            )
          })
        )}
      </div>
    </GamePanel>
  )
}

