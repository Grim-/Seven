import { Bot, Crosshair, MapPin, Shield, Skull, Sparkles, Sun, Sunset, Moon, Sunrise, User } from 'lucide-react'
import { cn } from '../../../lib/cn'
import { SheetPortrait } from '../../data/SheetPortrait'
import { AssetMedia } from '../../pictures/AssetMedia'
import { countTargetPicks } from '../targeting/targetingStore'
import type { BattleDayPhase, BattleStageRendererProps, StageCombatant, StageImpactCue } from './BattleStageTypes'
import { BattleArenaBackdrop } from './BattleArenaBackdrop'
import { BattleSpectatorRing } from './BattleSpectatorRing'
import { BattleVfxLayer } from './BattleVfxLayer'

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

function phaseWash(phase: BattleDayPhase): string {
  if (phase === 'dawn') {
    return 'bg-[radial-gradient(ellipse_90%_55%_at_50%_62%,color-mix(in_srgb,var(--color-accent)_22%,transparent)_0%,transparent_72%),linear-gradient(180deg,color-mix(in_srgb,var(--color-tint-cyan)_12%,transparent)_0%,transparent_48%,color-mix(in_srgb,var(--color-shade)_62%,transparent)_100%)]'
  }
  if (phase === 'dusk') {
    return 'bg-[radial-gradient(ellipse_85%_52%_at_50%_60%,color-mix(in_srgb,var(--color-alert)_18%,transparent)_0%,color-mix(in_srgb,var(--color-accent)_12%,transparent)_40%,transparent_76%),linear-gradient(180deg,color-mix(in_srgb,var(--color-tint-purple)_14%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-shade)_68%,transparent)_100%)]'
  }
  if (phase === 'night') {
    return 'bg-[radial-gradient(ellipse_80%_55%_at_50%_40%,color-mix(in_srgb,var(--color-tint-cyan)_14%,transparent)_0%,color-mix(in_srgb,var(--color-tint-purple)_10%,transparent)_45%,transparent_78%),linear-gradient(180deg,color-mix(in_srgb,var(--color-shade)_45%,transparent)_0%,transparent_45%,color-mix(in_srgb,var(--color-shade)_76%,transparent)_100%)]'
  }
  return 'bg-[radial-gradient(ellipse_85%_55%_at_50%_55%,color-mix(in_srgb,var(--color-accent)_14%,transparent)_0%,transparent_70%),linear-gradient(180deg,color-mix(in_srgb,var(--color-tint-cyan)_8%,transparent)_0%,transparent_50%,color-mix(in_srgb,var(--color-shade)_58%,transparent)_100%)]'
}

function PhaseIcon({ phase }: { phase: BattleDayPhase }) {
  if (phase === 'dawn') return <Sunrise className="h-3 w-3 text-accent" />
  if (phase === 'dusk') return <Sunset className="h-3 w-3 text-accent" />
  if (phase === 'night') return <Moon className="h-3 w-3 text-tint-cyan" />
  return <Sun className="h-3 w-3 text-accent" />
}

function targetingSidePrompt(side: 'enemy' | 'ally' | 'any' | null | undefined, mode: BattleStageRendererProps['targetingMode']): string {
  const who = side === 'ally' ? 'party / ally' : side === 'enemy' ? 'hostile' : 'combatant'
  if (mode === 'group') return `Affects all valid ${side === 'ally' ? 'allies' : side === 'enemy' ? 'hostiles' : 'combatants'} · click a highlighted unit or press Enter`
  if (mode === 'cleave') return `Pick a primary ${who} (hits adjacent neighbours)`
  if (mode === 'multi') return `Pick valid ${who} targets, then confirm`
  return `Click a highlighted ${who} target`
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
  const blockedByTarget = targetingActive && !isValidTarget && !isPreview && pickCount === 0
  const validHighlight = targetingActive && isValidTarget && !unit.isDead
  const canInteract = !unit.isDead && !blockedByTarget

  return (
    <div
      data-combatant-id={unit.id}
      className={cn(
        'relative flex flex-col items-center transition-all duration-200',
        isLunging && (isFriendly ? 'translate-x-7 scale-[1.04]' : '-translate-x-7 scale-[1.04]'),
        wasHit && (isFriendly ? '-translate-x-2.5' : 'translate-x-2.5'),
        blockedByTarget && 'opacity-30 saturate-50'
      )}
    >
      {/* GROUNDED ARENA SHADOW */}
      <div
        className={cn(
          'pointer-events-none absolute -bottom-2.5 left-1/2 h-4 w-[84%] -translate-x-1/2 rounded-full blur-md transition-opacity',
          unit.isDead
            ? 'bg-shade/40 opacity-30'
            : unit.isActive
              ? isFriendly
                ? 'bg-tint-cyan/35 opacity-95'
                : 'bg-alert/35 opacity-95'
              : validHighlight
                ? 'bg-accent/35 opacity-90'
                : 'bg-shade/70 opacity-75'
        )}
      />

      {/* FLOATING IMPACT NUMBERS */}
      {cues.length > 0 && (
        <div className="pointer-events-none absolute -top-7 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center gap-1">
          {cues.map((cue) => (
            <span
              key={cue.id}
              className={cn(
                'whitespace-nowrap border px-2.5 py-0.5 font-ui text-[11.5px] font-extrabold tracking-wide shadow-lg animate-bounce',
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
        tabIndex={canInteract ? 0 : -1}
        aria-disabled={!canInteract}
        onClick={(e) => {
          e.stopPropagation()
          if (!canInteract) return
          onSelect()
        }}
        onKeyDown={(e) => {
          if (!canInteract) return
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            onSelect()
          }
        }}
        onMouseEnter={() => {
          if (canInteract) onHover(true)
        }}
        onMouseLeave={() => onHover(false)}
        className={cn(
          'group relative flex w-[268px] flex-col gap-2 border p-3 text-left transition-all duration-150 backdrop-blur-[var(--panel-blur)]',
          unit.isDead
            ? 'border-line/25 tone-panel-40 opacity-45 grayscale cursor-default'
            : blockedByTarget
              ? 'border-line/30 tone-panel-55 cursor-not-allowed'
              : 'cursor-pointer',
          !unit.isDead &&
            !blockedByTarget &&
            (pickCount > 0 || isPreview
              ? 'border-accent bg-accent/15 shadow-[0_0_28px_color-mix(in_srgb,var(--color-accent)_calc(48%*var(--glow)),transparent)] scale-[1.03]'
              : validHighlight
                ? 'border-accent/80 tone-panel-90 shadow-[0_0_20px_color-mix(in_srgb,var(--color-accent)_calc(30%*var(--glow)),transparent)] hover:border-accent hover:bg-accent/12 hover:scale-[1.02]'
                : isLocked
                  ? isFriendly
                    ? 'border-tint-cyan bg-tint-cyan/12 shadow-[0_0_22px_color-mix(in_srgb,var(--color-tint-cyan)_calc(40%*var(--glow)),transparent)]'
                    : 'border-alert bg-alert/12 shadow-[0_0_22px_color-mix(in_srgb,var(--color-alert)_calc(42%*var(--glow)),transparent)]'
                  : unit.isActive
                    ? isFriendly
                      ? 'border-tint-cyan/90 tone-panel-95 shadow-[0_0_26px_color-mix(in_srgb,var(--color-tint-cyan)_calc(42%*var(--glow)),transparent)]'
                      : 'border-alert/90 tone-panel-95 shadow-[0_0_26px_color-mix(in_srgb,var(--color-alert)_calc(42%*var(--glow)),transparent)]'
                    : 'border-line/65 tone-panel-85 hover:border-line-strong hover:tone-panel-95'),
          wasHit && 'ring-2 ring-alert',
          wasHealed && 'ring-2 ring-ok'
        )}
      >
        {/* VALID TARGET CORNER RETICLE BRACKETS */}
        {validHighlight && (
          <>
            <span className="pointer-events-none absolute -left-px -top-px h-2.5 w-2.5 border-l-2 border-t-2 border-accent" />
            <span className="pointer-events-none absolute -right-px -top-px h-2.5 w-2.5 border-r-2 border-t-2 border-accent" />
            <span className="pointer-events-none absolute -bottom-px -left-px h-2.5 w-2.5 border-b-2 border-l-2 border-accent" />
            <span className="pointer-events-none absolute -bottom-px -right-px h-2.5 w-2.5 border-b-2 border-r-2 border-accent" />
          </>
        )}

        {/* TARGETING / PICK / MANUAL SELECTION BADGES */}
        {!unit.isDead && pickCount > 0 && (
          <div className="pointer-events-none absolute -right-2 -top-2.5 z-20 flex h-6 min-w-6 items-center justify-center border border-accent bg-accent px-1.5 font-ui text-[10.5px] font-extrabold text-on-accent shadow-md">
            {pickCount > 1 ? `×${pickCount}` : pickOrder}
          </div>
        )}
        {!unit.isDead && pickCount === 0 && isPreview && (
          <div className="pointer-events-none absolute -right-2 -top-2.5 z-20 flex items-center gap-1 border border-accent bg-accent px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 text-on-accent shadow-md">
            <Crosshair className="h-2.5 w-2.5" />
            <span>{targetingMode === 'cleave' ? 'CLEAVE' : targetingMode === 'group' ? 'ALL' : 'CAST'}</span>
          </div>
        )}
        {!unit.isDead && pickCount === 0 && !isPreview && validHighlight && (
          <div className="pointer-events-none absolute -right-2 -top-2.5 z-20 flex items-center gap-1 border border-accent/80 tone-panel-95 px-1.5 py-0.5 font-label text-[8.5px] font-bold caps-5 text-accent shadow-md">
            <Crosshair className="h-2.5 w-2.5 animate-pulse" />
            <span>VALID</span>
          </div>
        )}
        {!unit.isDead && !targetingActive && isLocked && (
          <div
            className={cn(
              'pointer-events-none absolute -right-2 -top-2.5 z-20 flex items-center gap-1 border px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 text-on-accent shadow-md',
              isFriendly ? 'border-tint-cyan bg-tint-cyan' : 'border-alert bg-alert'
            )}
          >
            <Crosshair className="h-2.5 w-2.5" />
            <span>SELECTED</span>
          </div>
        )}

        {/* HEADER ROW: PORTRAIT + NAME + AC */}
        <div className="flex items-center gap-3">
          <div
            className={cn(
              'relative h-16 w-16 shrink-0 overflow-hidden border',
              unit.isDead
                ? 'border-line/30'
                : unit.isActive
                  ? isFriendly
                    ? 'border-tint-cyan shadow-[0_0_12px_color-mix(in_srgb,var(--color-tint-cyan)_35%,transparent)]'
                    : 'border-alert shadow-[0_0_12px_color-mix(in_srgb,var(--color-alert)_35%,transparent)]'
                  : validHighlight
                    ? 'border-accent/80'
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

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex items-center justify-between gap-1.5">
              <span
                className={cn(
                  'truncate font-ui text-[13.5px] font-bold tracking-tight',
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

            <div className="flex flex-wrap items-center gap-1.5 text-[9.5px] text-dim">
              {unit.isActive && !unit.isDead && (
                <span
                  className={cn(
                    'px-1.5 py-px font-label text-[8.5px] font-extrabold caps-5',
                    isFriendly ? 'bg-tint-cyan text-on-accent' : 'bg-alert text-on-accent'
                  )}
                >
                  {isFriendly ? 'ACTING' : 'ENEMY TURN'}
                </span>
              )}
              {unit.side === 'ally' && (
                <span className="border border-tint-purple/50 bg-tint-purple/10 px-1 text-[8.5px] font-bold text-tint-purple">
                  ALLY AI
                </span>
              )}
              {unit.faction && <span className="truncate max-w-[100px] text-faint">{unit.faction}</span>}
            </div>

            {/* PARTY CONTROLS: MANUAL/AUTO-AI & SHEET INSPECT */}
            <div className="flex items-center gap-1 pt-0.5">
              {unit.side === 'party' && !unit.isDead && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggleAutoAi()
                  }}
                  title={unit.isAutoAi ? 'Click to switch back to Manual control' : 'Click to let AI control this party member'}
                  className={cn(
                    'inline-flex items-center gap-1 border px-1.5 py-px text-[9px] font-bold transition-colors cursor-pointer',
                    unit.isAutoAi
                      ? 'border-accent/70 bg-accent/15 text-accent hover:bg-accent/25'
                      : 'border-line/50 tone-well-80 text-dim hover:border-line-strong hover:text-ink'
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
                  title="Inspect character sheet"
                  className="border border-line/40 tone-well-70 px-1.5 py-px text-[9px] font-semibold text-dim hover:border-accent/60 hover:text-ink transition-colors cursor-pointer"
                >
                  SHEET
                </button>
              )}
            </div>
          </div>
        </div>

        {/* HP BAR */}
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between text-[10px]">
            <span className="font-label text-[9px] font-bold caps-5 text-faint">HP</span>
            <span className={cn('font-data font-bold', lowHp ? 'text-alert' : 'text-ink')}>
              {Math.max(0, unit.hp.cur)} / {unit.hp.max}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden border border-line/40 tone-well-90">
            <div
              className={cn(
                'h-full transition-all duration-300',
                unit.isDead ? 'bg-line/40' : lowHp ? 'bg-alert' : isFriendly ? 'bg-ok' : 'bg-alert/90'
              )}
              style={{ width: `${hpPct}%` }}
            />
          </div>
        </div>

        {/* EXTRA RESOURCE POOLS (MANA / STAMINA / FOCUS / ETC.) */}
        {unit.resources.length > 0 && !unit.isDead && (
          <div className="flex flex-wrap gap-2">
            {unit.resources.map((res) => {
              const pct = res.max > 0 ? Math.max(0, Math.min(100, (res.current / res.max) * 100)) : 0
              const key = res.id.toLowerCase()
              const c = (res.colour ?? '').toLowerCase()
              const barCls =
                c === 'purple' || key.includes('mana')
                  ? 'bg-tint-purple'
                  : c === 'ok' || c === 'green' || key.includes('stamina')
                    ? 'bg-ok'
                    : c === 'alert' || c === 'red'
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
                <div key={res.id} className="flex min-w-[84px] flex-1 flex-col gap-0.5">
                  <div className="flex items-center justify-between text-[9px]">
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
            {unit.conditions.slice(0, 5).map((cond) => (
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
 * 2D Diorama Battle Stage (`BattleStageRenderer` implementation).
 * Grounds opposing formations inside a contextual place/map/time-of-day scene
 * with clear valid-target highlighting, invalid-target lockout, and live battle beats.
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
  targetingLabel = null,
  targetingSide = null,
  backdropImage = null,
  placeName = null,
  placeDescription = null,
  dayPhase = 'day',
  clockLabel = null,
  latestBeat = null,
  activeCues,
  activeBanner,
  onSelectCombatant,
  onHoverCombatant,
  onClearSelection,
  onToggleAutoAi,
  onInspectSheet
}: BattleStageRendererProps) {
  const previewSet = new Set(previewIds)
  const lungingActorIds = new Set(activeCues.map((c) => c.actorId))
  const resolvedBackdrop = backdropImage ?? battle.backdropImage ?? null
  const resolvedPlace = placeName ?? battle.placeName ?? null
  const activeCombatant = [...partySide, ...hostileSide].find((u) => u.isActive && !u.isDead) ?? null

  const cuesFor = (id: string) => activeCues.filter((c) => c.targetId === id)

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-bg select-none"
      onClick={() => onClearSelection?.()}
    >
      {/* LAYER 1: PROCEDURAL ARENA TILEMAP, CONTEXTUAL PLACE/MAP BACKDROP, OR ILLUSTRATED HORIZON SCENE */}
      {battle.arena ? (
        <BattleArenaBackdrop arena={battle.arena} />
      ) : resolvedBackdrop ? (
        <div className="pointer-events-none absolute inset-0">
          <AssetMedia id={resolvedBackdrop} className="h-full w-full object-cover opacity-50 scale-[1.03]" />
          <div className="absolute inset-0 bg-gradient-to-b from-bg/70 via-bg/35 to-bg/92" />
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {/* Atmospheric distant ridge silhouette so combat never feels like a dead void */}
          <svg
            viewBox="0 0 1440 420"
            preserveAspectRatio="none"
            className="absolute inset-x-0 bottom-[26%] h-[42%] w-full opacity-30 text-panel"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M0,290 L130,220 L260,255 L420,165 L580,235 L740,150 L910,230 L1080,175 L1250,245 L1440,190 L1440,420 L0,420 Z"
            />
          </svg>
          <svg
            viewBox="0 0 1440 320"
            preserveAspectRatio="none"
            className="absolute inset-x-0 bottom-[22%] h-[30%] w-full opacity-50 text-well"
            aria-hidden="true"
          >
            <path
              fill="currentColor"
              d="M0,220 L180,175 L350,210 L540,145 L730,205 L930,155 L1140,200 L1310,165 L1440,195 L1440,320 L0,320 Z"
            />
          </svg>
        </div>
      )}

      {/* LAYER 2: TIME-OF-DAY LIGHTING & ATMOSPHERIC VIGNETTE */}
      <div className={cn('pointer-events-none absolute inset-0 transition-all duration-500', phaseWash(dayPhase))} />

      {/* LAYER 3: GROUNDED PERSPECTIVE ARENA FLOOR & FLANK SPOTLIGHTS */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%]">
        <div className="h-px w-full bg-gradient-to-r from-transparent via-line-strong/65 to-transparent" />
        <div className="relative h-full w-full bg-gradient-to-b from-panel/45 via-bg/70 to-bg/95">
          {/* Party flank subtle cyan aura on arena ground */}
          <div className="absolute left-[14%] top-6 h-36 w-[30%] rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-tint-cyan)_16%,transparent)_0%,transparent_72%)]" />
          {/* Hostile flank subtle alert aura on arena ground */}
          <div className="absolute right-[14%] top-6 h-36 w-[30%] rounded-full bg-[radial-gradient(ellipse_at_center,color-mix(in_srgb,var(--color-alert)_16%,transparent)_0%,transparent_72%)]" />
        </div>
      </div>

      {/* LAYER 3.5: PERIMETER SPECTATORS (when Arena config declares spectators) */}
      {battle.arena?.spectators?.length ? (
        <BattleSpectatorRing spectators={battle.arena.spectators} activeCues={activeCues} />
      ) : null}

      {/* TOP-CENTER SCENE PLAQUE / TARGETING CUE / ACTIVE ACTION CALLOUT */}
      <div className="pointer-events-none relative z-20 flex flex-col items-center gap-1.5 px-4 pt-3.5">
        {targetingActive ? (
          <div className="flex flex-wrap items-center justify-center gap-2 border border-accent bg-panel/95 px-4 py-1.5 shadow-xl backdrop-blur-[var(--panel-blur)]">
            <Crosshair className="h-3.5 w-3.5 shrink-0 text-accent animate-pulse" />
            <span className="font-ui text-[12px] font-bold text-ink">{targetingLabel ?? 'Select Target'}</span>
            <span className="text-[11px] text-dim">— {targetingSidePrompt(targetingSide, targetingMode)}</span>
          </div>
        ) : activeBanner ? (
          <div className="flex max-w-[min(680px,92vw)] flex-wrap items-center justify-center gap-2 border border-accent/70 tone-panel-95 px-4 py-1.5 shadow-xl backdrop-blur-[var(--panel-blur)]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-accent" />
            <span className="font-ui text-[12px] font-bold text-ink">{activeBanner.actorName}</span>
            <span className="font-ui text-[11.5px] font-semibold text-accent">{activeBanner.abilityName}</span>
            <span className="text-[11.5px] text-dim">— {activeBanner.text}</span>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1">
            <div className="flex flex-wrap items-center justify-center gap-2 border border-line/55 tone-panel-85 px-3.5 py-1 shadow-lg backdrop-blur-[var(--panel-blur)]">
              {battle.arena && (
                <>
                  <span className="inline-flex items-center gap-1.5 font-label text-[10.5px] font-bold uppercase tracking-wider text-accent">
                    {battle.arena.floor ? `FLOOR ${battle.arena.floor}` : 'ARENA'}
                    {battle.arena.title ? ` · ${battle.arena.title}` : ''}
                  </span>
                  {(clockLabel || activeCombatant) && <span className="text-line/70">·</span>}
                </>
              )}
              {resolvedPlace && !battle.arena && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ink">
                  <MapPin className="h-3 w-3 text-accent" />
                  <span>{resolvedPlace}</span>
                </span>
              )}
              {resolvedPlace && !battle.arena && (clockLabel || activeCombatant) && <span className="text-line/70">·</span>}
              {clockLabel && (
                <span className="inline-flex items-center gap-1 text-[10.5px] text-dim">
                  <PhaseIcon phase={dayPhase} />
                  <span>{clockLabel}</span>
                </span>
              )}
              {clockLabel && activeCombatant && <span className="text-line/70">·</span>}
              {activeCombatant && (
                <span
                  className={cn(
                    'text-[10.5px] font-semibold',
                    activeCombatant.side === 'hostile' ? 'text-alert' : 'text-tint-cyan'
                  )}
                >
                  {activeCombatant.name}&apos;s Turn
                </span>
              )}
            </div>
            {placeDescription && (
              <p className="max-w-[540px] truncate text-center text-[10.5px] italic text-dim/85">
                {placeDescription}
              </p>
            )}
          </div>
        )}
      </div>

      {/* FORMATION GROUPS: LEFT (PARTY & ALLIES) VS RIGHT (HOSTILES) */}
      <div className="relative z-10 flex min-h-0 flex-1 items-center justify-around gap-8 overflow-y-auto px-8 pb-24 pt-4">
        {/* PARTY & ALLIES FLANK */}
        <section className="flex flex-col items-start gap-3">
          <div className="flex items-center gap-2 border-b border-tint-cyan/30 pb-1 px-1">
            <span className="h-2 w-2 bg-tint-cyan" />
            <span className="font-label text-[10px] font-bold caps-8 text-tint-cyan">
              PARTY & ALLIES ({partySide.filter((u) => !u.isDead).length}/{partySide.length})
            </span>
          </div>
          <div className="flex flex-col gap-4">
            {partySide.map((unit, idx) => {
              const pickCount = countTargetPicks(pickedIds, unit.id)
              const pickOrder = pickedIds.indexOf(unit.id) + 1
              return (
                <div key={unit.id} style={{ marginLeft: idx % 2 === 1 ? 28 : 0 }}>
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

        {/* HOSTILES FLANK */}
        <section className="flex flex-col items-end gap-3">
          <div className="flex items-center gap-2 border-b border-alert/30 pb-1 px-1">
            <span className="font-label text-[10px] font-bold caps-8 text-alert">
              HOSTILES ({hostileSide.filter((u) => !u.isDead).length}/{hostileSide.length})
            </span>
            <span className="h-2 w-2 bg-alert" />
          </div>
          <div className="flex flex-col gap-4">
            {hostileSide.map((unit, idx) => {
              const pickCount = countTargetPicks(pickedIds, unit.id)
              const pickOrder = pickedIds.indexOf(unit.id) + 1
              return (
                <div key={unit.id} style={{ marginRight: idx % 2 === 1 ? 28 : 0 }}>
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

      {/* 2D CANVAS PARTICLE VFX LAYER (PROJECTILES, ELEMENTAL BURSTS, SHOCKWAVES) */}
      <BattleVfxLayer cues={activeCues} />

      {/* SUBTLE LATEST BATTLE BEAT TICKER (WHEN NOT IN TARGETING MODE) */}
      {!targetingActive && !activeBanner && latestBeat && (
        <div className="pointer-events-none absolute inset-x-6 bottom-[116px] z-15 flex justify-center">
          <div className="flex max-w-[min(640px,88vw)] items-center gap-2 border border-line/40 tone-panel-75 px-3 py-1 text-[11px] text-dim shadow-md backdrop-blur-[var(--panel-blur)]">
            <span className="shrink-0 font-semibold text-ink">{latestBeat.actorName}</span>
            {latestBeat.abilityName && (
              <span className="shrink-0 font-semibold text-accent">{latestBeat.abilityName}</span>
            )}
            <span className="truncate">{latestBeat.text}</span>
          </div>
        </div>
      )}
    </div>
  )
}
