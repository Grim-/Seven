import type { BattleImpactKind } from '@shared/game/state/battle'
import type { BattleState } from '@shared/game/state/BattleStateMachine'

export interface StageResourceBar {
  id: string
  label: string
  current: number
  max: number
  colour: string | null
}

export interface StageCombatant {
  id: string
  name: string
  sheet?: string
  image: string | null
  side: 'party' | 'ally' | 'hostile'
  hp: { cur: number; max: number }
  ac: number
  initiative: number
  isActive: boolean
  isDead: boolean
  isAutoAi: boolean
  conditions: string[]
  resources: StageResourceBar[]
  faction: string | null
}

export interface StageImpactCue {
  id: string
  actorId: string
  abilityName: string
  targetId: string
  kind: BattleImpactKind
  amount?: number
  crit?: boolean
  label?: string
  /** Optional explicit VFX Prefab ID (replaces legacy ability-name keyword sniffing). */
  vfxPrefabId?: string
}

export type BattleDayPhase = 'dawn' | 'day' | 'dusk' | 'night'

/**
 * Renderer-agnostic contract for Battle Stages.
 * `BattleStage2D` implements this today; a future Three.js `BattleStage3D`
 * plugs into this exact interface with zero changes to BattleView, targeting, or rules.
 */
export interface BattleStageRendererProps {
  battle: BattleState
  partySide: StageCombatant[]
  hostileSide: StageCombatant[]
  lockedTargetId: string | null
  /** Ordered picked target IDs during BG3-style multi-target selection. */
  pickedIds: readonly string[]
  /** Live preview target IDs (e.g. cleave neighbours or whole-group highlight). */
  previewIds: readonly string[]
  /** Valid selectable combatant IDs while targeting is active. */
  validTargetIds: ReadonlySet<string>
  targetingActive: boolean
  targetingMode: 'single' | 'self' | 'multi' | 'cleave' | 'group' | null
  targetingLabel?: string | null
  targetingSide?: 'enemy' | 'ally' | 'any' | null
  /** Resolved scene backdrop image (place art -> map art -> atmospheric fallback). */
  backdropImage?: string | null
  placeName?: string | null
  placeDescription?: string | null
  dayPhase?: BattleDayPhase
  clockLabel?: string | null
  latestBeat?: { actorName: string; abilityName?: string; text: string } | null
  /** Active hit/heal/miss cues for lunge, shake, and floating combat numbers. */
  activeCues: readonly StageImpactCue[]
  activeBanner: { actorName: string; abilityName: string; text: string } | null
  onSelectCombatant: (id: string) => void
  onHoverCombatant: (id: string | null) => void
  onClearSelection?: () => void
  onToggleAutoAi: (id: string) => void
  onInspectSheet: (sheetId: string) => void
}
