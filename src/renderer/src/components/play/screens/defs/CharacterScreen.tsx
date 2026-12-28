import { useState } from 'react'
import {
  Footprints,
  Heart,
  HeartPulse,
  Search,
  Shield,
  Sparkles,
  Weight,
  Zap
} from 'lucide-react'
import { Buffs, Progression, Body, resourcesOf } from '@shared/game/components'
import { checkBonus } from '@shared/game/rules'
import { showName } from '@shared/ids'
import { hideTip, showTip } from '../../../ui/TooltipHost'
import { GameArtTile } from '../../../../game/ui'
import { SheetPortrait } from '../../../data/SheetPortrait'
import { cn } from '../../../../lib/cn'
import { gameTime } from '../../../game/character/panels/time'
import { buffMeta } from '../gameMeta'
import { buffTip } from '../itemTip'
import { registerGameScreen, type ScreenProps } from '../registry'
import { toast } from '../../../../store/toasts'

const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`
const round = (n: number) => Math.round(n * 100) / 100

function rollD20(): number {
  return Math.floor(Math.random() * 20) + 1
}

/**
 * Pure Character Panel (zero Equipment clutter, zero cramped Class boxes):
 * - Tall illustrated portrait + Combat Readiness strip
 * - Open editorial Vitals, XP, and Attributes (click to roll 1d20 + mod)
 * - Borderless Skills Ledger with proficiency markers
 */
function CharacterScreen({ entity, catalog, visitor }: ScreenProps) {
  const stats = entity.comp(Body)
  const buffs = entity.comp(Buffs)?.held ?? []
  const progression = entity.comp(Progression)
  const checks = catalog.checks()
  const resources = resourcesOf(entity)

  const [filterSkill, setFilterSkill] = useState('')

  const allStats = catalog.stats()
  const attributes = allStats.filter((d) => d.domain.toLowerCase() === 'attribute')
  const resistStats = allStats.filter((d) => d.domain.toLowerCase() === 'resist')

  const getStatVal = (idLike: string) => {
    if (!stats) return 0
    const found = allStats.find(
      (s) => s.id.toLowerCase() === idLike.toLowerCase() || s.label.toLowerCase() === idLike.toLowerCase()
    )
    return found ? stats.value(found.id) : 0
  }

  const armour = Math.round(getStatVal('armour') || getStatVal('armor') || 10)
  const speed = Math.round(getStatVal('speed') || 30)
  const carryWeight = Math.round(getStatVal('carry') || getStatVal('carry weight') || 90)
  const beltSlotsCount = Math.round(getStatVal('belt') || getStatVal('belt slots') || 0)
  const recoveryPct = Math.round(Math.max(0.05, Math.min(1, getStatVal('recovery_rate') || 0.5)) * 100)

  const dexVal = stats?.value('dex') ?? stats?.value('dexterity') ?? 10
  const dexMod = Math.floor((dexVal - 10) / 2)

  const skillsList = checks.filter((c) => (c.group || '').toLowerCase() === 'skill')
  const filteredSkills = skillsList.filter((s) =>
    s.label.toLowerCase().includes(filterSkill.toLowerCase())
  )
  const activeResists = resistStats.filter((r) => (stats?.value(r.id) ?? 0) !== 0)

  const handleRollCheck = (label: string, bonus: number) => {
    const d = rollD20()
    const total = d + bonus
    const crit = d === 20 ? ' · CRITICAL' : d === 1 ? ' · FUMBLE' : ''
    toast.info(`${label} Check`, `1d20 [${d}] ${signed(bonus)} = ${total}${crit}`)
  }

  const xpNeeded = progression ? progression.xpNeeded() : 0
  const xpPct = progression && xpNeeded > 0 ? Math.min(100, Math.round((progression.xp / xpNeeded) * 100)) : 0

  return (
    <div className="grid h-full min-h-0 grid-cols-1 gap-5 text-ink md:grid-cols-[190px_minmax(0,1fr)_210px]">
      {/* 1. LEFT: TALL HERO PORTRAIT + COMBAT READINESS */}
      <section className="flex min-h-0 flex-col gap-3 md:border-r md:border-line/25 md:pr-4">
        <div className="relative h-[248px] w-full shrink-0 overflow-hidden shadow-[0_16px_40px_color-mix(in_srgb,var(--color-shade)_80%,transparent)]">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-transparent via-accent/70 to-transparent" />
          {visitor.image ? (
            <SheetPortrait image={visitor.image} className="h-full w-full object-cover object-top" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-panel/80 to-bg">
              <span className="font-display text-[40px] font-bold text-dim/35">
                {showName(visitor.name).slice(0, 2).toUpperCase()}
              </span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-bg via-bg/75 to-transparent px-3 pb-2.5 pt-14">
            <span className="truncate font-display text-[18px] font-bold leading-none text-ink">
              {showName(visitor.name)}
            </span>
            {visitor.faction && (
              <span className="truncate text-[10.5px] italic text-dim/85">{visitor.faction}</span>
            )}
          </div>
        </div>

        {/* Compact Vertical Readiness Ledger */}
        <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1 text-[11px]">
          {[
            { label: 'Armour', value: String(armour), icon: <Shield className="h-3 w-3 text-tint-cyan" /> },
            { label: 'Init', value: signed(dexMod), icon: <Zap className="h-3 w-3 text-accent" /> },
            { label: 'Speed', value: `${speed}ft`, icon: <Footprints className="h-3 w-3 text-tint-cyan" /> },
            { label: 'Carry', value: `${carryWeight}lb`, icon: <Weight className="h-3 w-3 text-dim" /> },
            { label: 'Belt', value: String(beltSlotsCount), icon: <Sparkles className="h-3 w-3 text-accent" /> },
            { label: 'Recovery', value: `${recoveryPct}%`, icon: <HeartPulse className="h-3 w-3 text-ok" /> }
          ].map((v) => (
            <div key={v.label} className="flex items-center justify-between gap-1 border-b border-line/20 pb-1">
              <span className="flex items-center gap-1 text-[10px] text-faint">
                {v.icon}
                <span>{v.label}</span>
              </span>
              <span className="font-data text-[12px] font-bold text-ink">{v.value}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 2. CENTER: VITALS, XP, ATTRIBUTES & ACTIVE EFFECTS */}
      <div className="flex min-h-0 flex-col gap-5 overflow-y-auto pr-1">
        {/* RESOURCE POOLS + XP */}
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            {resources.map((r) => {
              const pct = Math.max(0, Math.min(100, Math.round((r.current / Math.max(1, r.max)) * 100)))
              const isHp = r.stat.toLowerCase().includes('health') || r.stat.toLowerCase().includes('hp')
              const isMana = r.stat.toLowerCase().includes('mana')
              const barColor = isHp ? 'bg-alert' : isMana ? 'bg-tint-purple' : 'bg-ok'
              return (
                <div key={r.stat} className="flex flex-col gap-1">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-medium text-dim">{r.label}</span>
                    <span className="font-display text-[17px] font-bold leading-none text-ink">
                      {Math.round(r.current)}
                      <span className="text-[11.5px] font-normal text-faint">/{Math.round(r.max)}</span>
                    </span>
                  </div>
                  <div className="h-[4px] w-full overflow-hidden bg-line/25">
                    <div className={cn('h-full transition-all duration-300', barColor)} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>

          {progression && (
            <div className="flex items-center gap-3 text-[10.5px] text-dim">
              <span className="font-data font-bold text-accent">Lv. {progression.level}</span>
              <div className="h-[2px] flex-1 overflow-hidden bg-line/25">
                <div className="h-full bg-accent/80 transition-all duration-300" style={{ width: `${xpPct}%` }} />
              </div>
              <span className="font-data text-faint">
                {progression.xp} / {xpNeeded} XP
              </span>
            </div>
          )}
        </div>

        {/* ATTRIBUTES MEDALLIONS (CLICK TO ROLL) */}
        <div className="flex flex-col gap-2 border-t border-line/25 pt-4">
          <div className="flex items-baseline justify-between">
            <span className="font-display text-[15px] font-semibold text-ink">Attributes</span>
            <span className="text-[10.5px] italic text-faint">Click to roll 1d20 + mod</span>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {attributes.map((def) => {
              const base = stats?.baseValue(def.id) ?? 10
              const now = stats?.value(def.id) ?? 10
              const mod = Math.floor((now - 10) / 2)
              const bonus = signed(mod)
              return (
                <button
                  key={def.id}
                  type="button"
                  onClick={() => handleRollCheck(def.label, mod)}
                  onMouseEnter={(e) =>
                    showTip(
                      e.currentTarget,
                      `${def.label} (${round(now)})`,
                      <span className="flex min-w-48 max-w-xs flex-col gap-1.5">
                        {def.description && <span className="text-[11.5px] leading-relaxed text-dim">{def.description}</span>}
                        <span className="font-data text-[10.5px] text-faint">
                          Base {round(base)} · Mod {bonus} · Click to roll 1d20 {bonus}
                        </span>
                      </span>,
                      'top'
                    )
                  }
                  onMouseLeave={() => hideTip('component')}
                  className="group flex flex-col items-center gap-0.5 py-2 text-center transition-all hover:-translate-y-0.5 cursor-pointer"
                >
                  <span className="text-[10px] font-semibold tracking-wider text-faint group-hover:text-accent transition-colors">
                    {def.label.slice(0, 3).toUpperCase()}
                  </span>
                  <span
                    className={cn(
                      'font-display text-[26px] font-bold leading-none tracking-tight',
                      now > base ? 'text-ok' : now < base ? 'text-alert' : 'text-ink'
                    )}
                  >
                    {bonus}
                  </span>
                  <span className="font-data text-[11px] text-dim/80">{round(now)}</span>
                  <span className="mt-1 h-[2px] w-7 bg-line/35 group-hover:w-10 group-hover:bg-accent transition-all" />
                </button>
              )
            })}
          </div>
        </div>

        {/* ACTIVE EFFECTS & RESISTANCES */}
        {buffs.length > 0 || activeResists.length > 0 ? (
          <div className="flex flex-col gap-3 border-t border-line/25 pt-4">
            {buffs.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="font-display text-[14px] font-semibold text-ink">Active Conditions</span>
                <div className="flex flex-wrap gap-3">
                  {buffs.map((b) => {
                    const meta = buffMeta(b, catalog)
                    const tip = buffTip(b, catalog)
                    return (
                      <div
                        key={b.uid}
                        onMouseEnter={(e) => showTip(e.currentTarget, tip.title, tip.body, 'top')}
                        onMouseLeave={() => hideTip('component')}
                        className="flex items-center gap-2"
                      >
                        <GameArtTile image={meta.image} label={meta.label} category="buff" size="xs" count={b.stacks} />
                        <div className="flex flex-col">
                          <span className="text-[12px] font-semibold text-ink">{meta.label}</span>
                          <span className="font-data text-[9.5px] text-dim">
                            {b.remaining === Infinity ? 'Active' : gameTime(b.remaining)}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {activeResists.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 text-[11px]">
                {activeResists.map((r) => {
                  const val = stats?.value(r.id) ?? 0
                  const resist = val > 0
                  return (
                    <span key={r.id} className={cn('font-data font-semibold', resist ? 'text-ok' : 'text-alert')}>
                      {r.label.replace(/resist$/i, '').trim()} {signed(Math.round(val * 100))}%
                    </span>
                  )
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="border-t border-line/20 pt-3 font-body text-[11.5px] italic text-faint/80">
            Steady — no active buffs or afflictions.
          </div>
        )}
      </div>

      {/* 3. RIGHT: BORDERLESS SKILLS LEDGER */}
      <section className="flex h-full min-h-0 flex-col md:border-l md:border-line/25 md:pl-4">
        <div className="flex shrink-0 items-baseline justify-between pb-1.5">
          <span className="font-display text-[15px] font-semibold text-ink">Skills</span>
          <span className="font-data text-[10px] text-faint">{filteredSkills.length}</span>
        </div>

        <div className="relative mb-2 shrink-0">
          <Search className="pointer-events-none absolute left-0 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
          <input
            type="text"
            placeholder="Filter skills…"
            value={filterSkill}
            onChange={(e) => setFilterSkill(e.target.value)}
            className="h-7 w-full border-b border-line/35 bg-transparent pl-5 pr-2 text-[11.5px] text-ink placeholder:text-faint/75 focus:border-accent focus:outline-none"
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {filteredSkills.map((c) => {
            const bonus = checkBonus(entity, c)
            const bonusText = signed(bonus)
            const boosted = bonus > 0
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => handleRollCheck(c.label, bonus)}
                onMouseEnter={(e) =>
                  showTip(
                    e.currentTarget,
                    `${c.label} (${bonusText})`,
                    <span className="flex min-w-48 max-w-xs flex-col gap-1">
                      {c.description && <span className="text-[11.5px] leading-relaxed text-dim">{c.description}</span>}
                      <span className="font-data text-[10.5px] text-faint">Click to roll {c.dice} {bonusText}</span>
                    </span>,
                    'top'
                  )
                }
                onMouseLeave={() => hideTip('component')}
                className="group flex w-full items-center justify-between px-1.5 py-1.5 text-left transition-colors hover:bg-accent/[0.08] cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={cn(
                      'h-1.5 w-1.5 shrink-0 rotate-45 transition-colors',
                      boosted ? 'bg-accent' : 'bg-line/50 group-hover:bg-dim'
                    )}
                  />
                  <span className={cn('truncate text-[12px]', boosted ? 'font-semibold text-ink' : 'text-dim group-hover:text-ink')}>
                    {c.label}
                  </span>
                </div>
                <span className={cn('font-data text-[11.5px]', boosted ? 'font-bold text-accent' : 'text-faint group-hover:text-ink')}>
                  {bonusText}
                </span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}

registerGameScreen({
  id: 'character',
  label: 'Character',
  icon: <Heart />,
  key: 'c',
  order: 10,
  defaultSize: { w: 780, h: 520 },
  Screen: CharacterScreen
})
