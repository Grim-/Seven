import { Bot, Crosshair, Shield, Skull, Sparkles, User } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { SheetPortrait } from '../../data/SheetPortrait'
import { AssetMedia } from '../../pictures/AssetMedia'
import { countTargetPicks } from '../targeting/targetingStore'
import type { BattleStageRendererProps, StageCombatant, StageImpactCue } from './BattleStageTypes'

function impactText(cue: StageImpactCue): string {
  if (cue.kind === 'death') return cue.amount ? `-${cue.amount} KO` : 'KO'
  if (cue.kind === 'damage') return `${cue.crit ? 'CRIT ' : ''}-${cue.amount ?? 0}`
  if (cue.kind === 'heal') return `+${cue.amount ?? 0}`
  if (cue.kind === 'miss') return 'MISS'
  return cue.label || 'BUFF'
}

function impactTone(kind: StageImpactCue['kind']): string {
  if (kind === 'death' || kind === 'damage') return 'border-alert bg-alert text-on-accent'
  if (kind === 'heal') return 'border-ok bg-ok text-on-accent'
  if (kind === 'miss') return 'border-line tone-well-95 text-dim'
  return 'border-accent bg-accent text-on-accent'
}

function CombatantFigure({
  unit,
  isLocked,
  pickCount,
  pickOrder,
  isPreview,
  isValidTarget,
  targetingActive,
  targetingMode,
  isLunging,
  cues,
  onSelect,
  onHover,
  onToggleAutoAi,
  onInspect
}: {
  unit: StageCombatant
  isLocked: boolean
  pickCount: number
  pickOrder: number
  isPreview: boolean
  isValidTarget: boolean
  targetingActive: boolean
  targetingMode: BattleStageRendererProps['targetingMode']
  isLunging: boolean
  cues: readonly StageImpactCue[]
  onSelect: () => void
  onHover: (hovering: boolean) => void
  onToggleAutoAi: () => void
  onInspect: () => void
}) {
  const isFriendly = unit.side === 'party' || unit.side === 'ally'
  const hpPct = unit.hp.max > 0 ? Math.max(0, Math.min(100, (unit.hp.cur / unit.hp.max) * 100)) : 0
  const lowHp = hpPct > 0 && hpPct <= 28
  const wasHit = cues.some((c) => c.kind === 'damage' || c.kind === 'death')
  const wasHealed = cues.some((c) => c.kind === 'heal')
  const dimmedByTarget = targetingActive && !isValidTarget && !isPreview && pickCount === 0

  return (
    <div
      className={cn(
        'relative flex transition-all duration-200',
        isLunging && (isFriendly ? 'translate-x-5 scale-[1.03]' : '-translate-x-5 scale-[1.03]'),
        wasHit && (isFriendly ? '-translate-x-2' : 'translate-x-2'),
        dimmedByTarget && 'opacity-40'
      )}
    >
      {/* FLOATING IMPACT NUMBERS */}
      {cues.length > 0 && (
        <div className="pointer-events-none absolute -top-6 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1">
          {cues.map((cue) => (
            <span
              key={cue.id}
              className={cn(
                'whitespace-nowrap border px-2 py-0.5 font-ui text-[11px] font-extrabold tracking-wide shadow-lg animate-bounce',
                impactTone(cue.kind)
              )}
            >
              {impactText(cue)}
            </span>
          ))}
        </div>
      )}

      <div
        role="button"
        tabIndex={unit.isDead ? -1 : 0}
        onClick={onSelect}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onSelect()
          }
        }}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        className={cn(
          'group relative flex w-[236px] flex-col gap-2 border p-2.5 text-left transition-all duration-150',
          unit.isDead
            ? 'border-line/25 tone-panel-40 opacity-45 grayscale cursor-default'
            : 'cursor-pointer',
          !unit.isDead &&
            (pickCount > 0 || isPreview
              ? 'border-accent bg-accent/15 shadow-[0_0_22px_color-mix(in_srgb,var(--color-accent)_calc(42%*var(--glow)),transparent)] scale-[1.02]'
              : isLocked && !isFriendly
                ? 'border-alert bg-alert/12 shadow-[0_0_20px_color-mix(in_srgb,var(--color-alert)_calc(38%*var(--glow)),transparent)]'
                : unit.isActive
                  ? isFriendly
                    ? 'border-tint-cyan bg-tint-cyan/12 shadow-[0_0_22px_color-mix(in_srgb,var(--color-tint-cyan)_calc(40%*var(--glow)),transparent)]'
                    : 'border-alert bg-alert/15 shadow-[0_0_22px_color-mix(in_srgb,var(--color-alert)_calc(40%*var(--glow)),transparent)]'
                  : targetingActive && isValidTarget
                    ? 'border-accent/65 tone-panel-85 hover:border-accent hover:bg-accent/10'
                    : 'border-line/60 tone-panel-85 hover:border-line-strong hover:tone-panel-95'),
          wasHit && 'ring-2 ring-alert',
          wasHealed && 'ring-2 ring-ok'
        )}
      >
        {/* TARGETING / PICK BADGES */}
        {!unit.isDead && pickCount > 0 && (
          <div className="pointer-events-none absolute -right-2 -top-2 z-20 flex h-6 min-w-6 items-center justify-center border border-accent bg-accent px-1.5 font-ui text-[10.5px] font-extrabold text-on-accent shadow-md">
            {pickCount > 1 ? `×${pickCount}` : pickOrder}
          </div>
        )}
        {!unit.isDead && pickCount === 0 && isPreview && (
          <div className="pointer-events-none absolute -right-2 -top-2 z-20 flex items-center gap-1 border border-accent bg-accent px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 text-on-accent shadow-md">
            <Crosshair className="h-2.5 w-2.5" />
            <span>{targetingMode === 'cleave' ? 'CLEAVE' : targetingMode === 'group' ? 'ALL' : 'AIM'}</span>
          </div>
        )}
        {!unit.isDead && !targetingActive && isLocked && !isFriendly && (
          <div className="pointer-events-none absolute -right-2 -top-2 z-20 flex items-center gap-1 border border-alert bg-alert px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 text-on-accent shadow-md">
            <Crosshair className="h-2.5 w-2.5" />
            <span>TARGET</span>
          </div>
        )}

        {/* HEADER ROW: PORTRAIT + NAME + AC / AUTO */}
        <div className="flex items-center gap-2.5">
          <div
            className={cn(
              'relative h-14 w-14 shrink-0 overflow-hidden border',
              unit.isDead
                ? 'border-line/30'
                : unit.isActive
                  ? isFriendly
                    ? 'border-tint-cyan'
                    : 'border-alert'
                  : 'border-line-strong'
            )}
          >
            <SheetPortrait image={unit.image} className="h-full w-full" />
            {unit.isDead && (
              <div className="absolute inset-0 flex items-center justify-center bg-scrim/70">
                <Skull className="h-6 w-6 text-alert" />
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex items-center justify-between gap-1">
              <span
                className={cn(
                  'truncate font-ui text-[13px] font-bold',
                  unit.isDead ? 'text-faint line-through' : 'text-ink'
                )}
              >
                {unit.name}
              </span>
              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-0.5 border px-1.5 py-px font-data text-[9.5px] font-bold',
                  isFriendly
                    ? 'border-tint-cyan/50 bg-tint-cyan/10 text-tint-cyan'
                    : 'border-alert/50 bg-alert/10 text-alert'
                )}
                title="Armour Class"
              >
                <Shield className="h-2.5 w-2.5" />
                {unit.ac}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[9.5px] text-dim">
              {unit.isActive && !unit.isDead && (
                <span
                  className={cn(
                    'px-1 py-px font-label text-[8.5px] font-extrabold caps-5',
                    isFriendly ? 'bg-tint-cyan text-on-accent' : 'bg-alert text-on-accent'
                  )}
                >
                  ACTING
                </span>
              )}
              {unit.side === 'ally' && (
                <span className="border border-tint-purple/50 bg-tint-purple/10 px-1 text-[8.5px] font-bold text-tint-purple">
                  ALLY AI
                </span>
              )}
              {unit.faction && <span className="truncate text-faint">{unit.faction}</span>}
            </div>

            {/* QUICK PARTY CONTROLS */}
            <div className="mt-0.5 flex items-center gap-1">
              {unit.side === 'party' && !unit.isDead && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggleAutoAi()
                  }}
                  title={unit.isAutoAi ? 'Switch back to Manual control' : 'Let AI play this party member automatically'}
                  className={cn(
                    'inline-flex items-center gap-1 border px-1.5 py-px text-[8.5px] font-bold transition-colors cursor-pointer',
                    unit.isAutoAi
                      ? 'border-accent bg-accent/20 text-accent'
                      : 'border-line/50 tone-well-80 text-faint hover:border-line hover:text-ink'
                  )}
                >
                  {unit.isAutoAi ? <Bot className="h-2.5 w-2.5" /> : <User className="h-2.5 w-2.5" />}
                  <span>{unit.isAutoAi ? 'AUTO AI' : 'MANUAL'}</span>
                </button>
              )}
              {unit.sheet && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onInspect()
                  }}
                  title="Open character sheet"
                  className="border border-line/40 tone-well-70 px-1.5 py-px text-[8.5px] text-faint hover:border-accent hover:text-accent transition-colors cursor-pointer"
                >
                  SHEET
                </button>
              )}
            </div>
          </div>
        </div>

        {/* HP BAR */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-label text-[9px] caps-5 text-faint">HP</span>
            <span className={cn('font-data font-bold', lowHp ? 'text-alert' : 'text-ink')}>
              {unit.hp.cur} / {unit.hp.max}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden border border-line/50 tone-well-90">
            <div
              className={cn(
                'h-full transition-all duration-300',
                unit.isDead
                  ? 'bg-faint/30'
                  : lowHp
                    ? 'bg-alert'
                    : isFriendly
                      ? 'bg-ok'
                      : 'bg-alert/85'
              )}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>

        {/* SECONDARY RESOURCES (MANA / STAMINA / CUSTOM) */}
        {unit.resources.length > 0 && !unit.isDead && (
          <div className="flex flex-wrap gap-1.5">
            {unit.resources.map((res) => {
              const pct = res.max > 0 ? Math.max(0, Math.min(100, (res.current / res.max) * 100)) : 0
              const c = (res.colour ?? '').toLowerCase()
              const key = res.id.toLowerCase()
              const barCls =
                c === 'purple' || key.includes('mana')
                  ? 'bg-tint-purple'
                  : c === 'ok' || key.includes('stamina')
                    ? 'bg-ok'
                    : c === 'alert'
                      ? 'bg-alert'
                      : c === 'accent'
                        ? 'bg-accent'
                        : 'bg-tint-cyan'
              const textCls =
                c === 'purple' || key.includes('mana')
                  ? 'text-tint-purple'
                  : c === 'ok' || key.includes('stamina')
                    ? 'text-ok'
                    : 'text-dim'
              return (
                <div key={res.id} className="flex min-w-[78px] flex-1 flex-col gap-0.5">
                  <div className="flex items-center justify-between text-[8.5px]">
                    <span className={cn('truncate font-semibold', textCls)}>{res.label}</span>
                    <span className="font-data text-dim">
                      {res.current}/{res.max}
                    </span>
                  </div>
                  <div className="h-1 w-full overflow-hidden tone-well-90">
                    <div className={cn('h-full transition-all duration-300', barCls)} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* STATUS / BUFF CHIPS */}
        {unit.conditions.length > 0 && !unit.isDead && (
          <div className="flex flex-wrap gap-1">
            {unit.conditions.slice(0, 4).map((cond) => (
              <span
                key={cond}
                className="border border-tint-purple/50 bg-tint-purple/15 px-1.5 py-px text-[8.5px] font-semibold text-tint-purple"
              >
                {cond}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * 2D Formation Battle Stage (`BattleStageRenderer` implementation).
 * Pure group-vs-group formation (Party & Allies on left, Hostiles on right) over a contextual backdrop.
 */
export function BattleStage2D({
  battle,
  partySide,
  hostileSide,
  lockedTargetId,
  pickedIds,
  previewIds,
  validTargetIds,
  targetingActive,
  targetingMode,
  activeCues,
  activeBanner,
  onSelectCombatant,
  onHoverCombatant,
  onToggleAutoAi,
  onInspectSheet
}: BattleStageRendererProps) {
  const previewSet = new Set(previewIds)
  const lungingActorIds = new Set(activeCues.map((c) => c.actorId))

  const cuesFor = (id: string) => activeCues.filter((c) => c.targetId === id)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg select-none">
      {/* CONTEXTUAL PLACE / MAP BACKDROP */}
      {battle.backdropImage ? (
        <div className="pointer-events-none absolute inset-0">
          <AssetMedia id={battle.backdropImage} className="h-full w-full object-cover opacity-35 blur-[2px] scale-105" />
          <div className="absolute inset-0 bg-gradient-to-b from-bg/80 via-bg/50 to-bg/95" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-accent)_10%,transparent)_0%,transparent_65%)]" />
      )}

      {/* SUBTLE ARENA HORIZON LINE */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[18%] h-px bg-gradient-to-r from-transparent via-line/60 to-transparent" />

      {/* CENTER ACTION CALLOUT BANNER */}
      {activeBanner && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2">
          <div className="flex items-center gap-2 border border-accent/60 tone-panel-95 px-4 py-1.5 shadow-xl backdrop-blur-[var(--panel-blur)]">
            <Sparkles className="h-3.5 w-3.5 text-accent shrink-0" />
            <span className="font-ui text-[12px] font-bold text-ink">{activeBanner.actorName}</span>
            <span className="text-[11px] text-accent font-semibold">{activeBanner.abilityName}</span>
            <span className="max-w-[340px] truncate text-[11px] text-dim">— {activeBanner.text}</span>
          </div>
        </div>
      )}

      {/* FORMATION GROUPS: LEFT (PARTY & ALLIES) VS RIGHT (HOSTILES) */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-between gap-6 overflow-y-auto px-8 py-6">
        {/* PARTY & ALLIES GROUP */}
        <section className="flex flex-col items-start gap-3">
          <div className="flex items-center gap-2 px-1">
            <span className="h-2 w-2 bg-tint-cyan" />
            <span className="font-label text-[10px] font-bold caps-8 text-tint-cyan">
              PARTY & ALLIES ({partySide.filter((u) => !u.isDead).length}/{partySide.length})
            </span>
          </div>
          <div className="flex flex-col gap-3">
            {partySide.map((unit, idx) => {
              const pickCount = countTargetPicks(pickedIds, unit.id)
              const pickOrder = pickedIds.indexOf(unit.id) + 1
              return (
                <div key={unit.id} style={{ marginLeft: idx % 2 === 1 ? 24 : 0 }}>
                  <CombatantFigure
                    unit={unit}
                    isLocked={lockedTargetId === unit.id}
                    pickCount={pickCount}
                    pickOrder={pickOrder}
                    isPreview={previewSet.has(unit.id)}
                    isValidTarget={validTargetIds.has(unit.id)}
                    targetingActive={targetingActive}
                    targetingMode={targetingMode}
                    isLunging={lungingActorIds.has(unit.id)}
                    cues={cuesFor(unit.id)}
                    onSelect={() => onSelectCombatant(unit.id)}
                    onHover={(h) => onHoverCombatant(h ? unit.id : null)}
                    onToggleAutoAi={() => onToggleAutoAi(unit.id)}
                    onInspect={() => unit.sheet && onInspectSheet(unit.sheet)}
                  />
                </div>
              )
            })}
          </div>
        </section>

        {/* CENTER VS DIVIDER */}
        <div className="pointer-events-none hidden flex-col items-center gap-2 lg:flex">
          <div className="h-14 w-px bg-gradient-to-b from-transparent via-line to-transparent" />
          <span className="border border-line/60 tone-well-85 px-2.5 py-1 font-label text-[10px] font-extrabold caps-10 text-dim">
            VS
          </span>
          <div className="h-14 w-px bg-gradient-to-b from-transparent via-line to-transparent" />
        </div>

        {/* HOSTILES GROUP */}
        <section className="flex flex-col items-end gap-3">
          <div className="flex items-center gap-2 px-1">
            <span className="font-label text-[10px] font-bold caps-8 text-alert">
              HOSTILES ({hostileSide.filter((u) => !u.isDead).length}/{hostileSide.length})
            </span>
            <span className="h-2 w-2 bg-alert" />
          </div>
          <div className="flex flex-col gap-3">
            {hostileSide.map((unit, idx) => {
              const pickCount = countTargetPicks(pickedIds, unit.id)
              const pickOrder = pickedIds.indexOf(unit.id) + 1
              return (
                <div key={unit.id} style={{ marginRight: idx % 2 === 1 ? 24 : 0 }}>
                  <CombatantFigure
                    unit={unit}
                    isLocked={lockedTargetId === unit.id}
                    pickCount={pickCount}
                    pickOrder={pickOrder}
                    isPreview={previewSet.has(unit.id)}
                    isValidTarget={validTargetIds.has(unit.id)}
                    targetingActive={targetingActive}
                    targetingMode={targetingMode}
                    isLunging={lungingActorIds.has(unit.id)}
                    cues={cuesFor(unit.id)}
                    onSelect={() => onSelectCombatant(unit.id)}
                    onHover={(h) => onHoverCombatant(h ? unit.id : null)}
                    onToggleAutoAi={() => onToggleAutoAi(unit.id)}
                    onInspect={() => unit.sheet && onInspectSheet(unit.sheet)}
                  />
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
