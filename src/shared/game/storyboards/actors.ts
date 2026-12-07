import { showName } from '../../ids'

export type DynamicActorToken =
  | '@player'
  | '@party:1'
  | '@party:2'
  | '@party:3'
  | '@party:4'
  | '@party:companion'
  | '@party:any'
  | '@party:all'

export interface DynamicActorDef {
  token: DynamicActorToken
  label: string
  shortLabel: string
  hint: string
  /** Whether this token can be used as a single speaking character on stage. */
  canSpeak: boolean
  /** Whether this token expands to multiple targets in effects (damage, heal, buff, move). */
  multiTarget?: boolean
}

export const DYNAMIC_ACTOR_DEFS: readonly DynamicActorDef[] = [
  {
    token: '@player',
    label: 'Player (Protagonist)',
    shortLabel: 'Player',
    hint: 'Resolves at runtime to whoever the player is playing',
    canSpeak: true
  },
  {
    token: '@party:companion',
    label: 'First Companion',
    shortLabel: 'Companion',
    hint: 'First party member other than the player',
    canSpeak: true
  },
  {
    token: '@party:1',
    label: 'Party Slot 1 (Leader)',
    shortLabel: 'Party #1',
    hint: 'First character in the active party',
    canSpeak: true
  },
  {
    token: '@party:2',
    label: 'Party Slot 2',
    shortLabel: 'Party #2',
    hint: 'Second character in the active party',
    canSpeak: true
  },
  {
    token: '@party:3',
    label: 'Party Slot 3',
    shortLabel: 'Party #3',
    hint: 'Third character in the active party',
    canSpeak: true
  },
  {
    token: '@party:4',
    label: 'Party Slot 4',
    shortLabel: 'Party #4',
    hint: 'Fourth character in the active party',
    canSpeak: true
  },
  {
    token: '@party:any',
    label: 'Random Party Member',
    shortLabel: 'Random Party',
    hint: 'Picks a member of the active party at runtime',
    canSpeak: true
  },
  {
    token: '@party:all',
    label: 'Whole Party',
    shortLabel: 'Whole Party',
    hint: 'Applies to every character in the active party',
    canSpeak: false,
    multiTarget: true
  }
]

const DYNAMIC_ACTOR_BY_TOKEN = new Map<string, DynamicActorDef>(
  DYNAMIC_ACTOR_DEFS.map((d) => [d.token, d])
)

export function dynamicActorDef(ref: string | undefined | null): DynamicActorDef | null {
  const clean = ref?.trim()
  if (!clean) return null
  return DYNAMIC_ACTOR_BY_TOKEN.get(clean) ?? null
}

export function isDynamicActorRef(ref: string | undefined | null): boolean {
  return dynamicActorDef(ref) !== null
}

/** Human-readable display name for any actor ref (resolves `@player` / `@party:*` cleanly). */
export function storyActorDisplayLabel(ref: string | undefined | null, fallback = ''): string {
  const def = dynamicActorDef(ref)
  if (def) return def.shortLabel
  const clean = ref?.trim()
  if (!clean) return fallback
  return showName(clean)
}

export interface StoryActorRuntimeContext {
  playerSheet?: string | null
  playerName?: string | null
  party?: readonly string[] | null
  flags?: Record<string, string | number | boolean> | null
  seed?: string
}

function stableHash(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function normalizedParty(ctx: StoryActorRuntimeContext): string[] {
  const flagSheet = typeof ctx.flags?.player_sheet === 'string' ? ctx.flags.player_sheet.trim() : ''
  const primary = ctx.playerSheet?.trim() || flagSheet
  const out: string[] = []
  for (const raw of ctx.party ?? []) {
    const id = raw?.trim()
    if (id && !out.includes(id)) out.push(id)
  }
  if (primary && !out.includes(primary)) out.unshift(primary)
  return out
}

/** Resolves a static or dynamic actor ref (`@player`, `@party:2`, etc.) to a single live sheet/NPC ID. */
export function resolveDynamicActorSheet(
  ref: string | undefined | null,
  ctx: StoryActorRuntimeContext
): string | null {
  const clean = ref?.trim()
  if (!clean) return null
  if (!isDynamicActorRef(clean)) return clean

  const flagSheet = typeof ctx.flags?.player_sheet === 'string' ? ctx.flags.player_sheet.trim() : ''
  const party = normalizedParty(ctx)
  const player = ctx.playerSheet?.trim() || flagSheet || party[0] || null

  if (clean === '@player') return player
  if (clean === '@party:1') return party[0] ?? player
  if (clean === '@party:2') return party[1] ?? null
  if (clean === '@party:3') return party[2] ?? null
  if (clean === '@party:4') return party[3] ?? null
  if (clean === '@party:companion') {
    const comp = party.find((id) => id !== player)
    return comp ?? null
  }
  if (clean === '@party:any') {
    if (!party.length) return player
    const idx = stableHash(ctx.seed || 'party_any') % party.length
    return party[idx] ?? player
  }
  if (clean === '@party:all') return player
  return null
}

/** Resolves an actor ref to one or more live sheet/NPC IDs (`@party:all` returns the entire party). */
export function resolveDynamicActorTargets(
  ref: string | undefined | null,
  ctx: StoryActorRuntimeContext
): string[] {
  const clean = ref?.trim()
  if (!clean) {
    const fallback = resolveDynamicActorSheet('@player', ctx)
    return fallback ? [fallback] : []
  }
  if (clean === '@party:all') {
    return normalizedParty(ctx)
  }
  const single = resolveDynamicActorSheet(clean, ctx)
  return single ? [single] : []
}

/** Fallback display name when a dynamic speaker token runs before a sheet exists (e.g. standalone prelude). */
export function resolveDynamicActorFallbackName(
  ref: string | undefined | null,
  flags?: Record<string, string | number | boolean> | null
): string {
  const clean = ref?.trim()
  if (!clean) return ''
  const flagName = typeof flags?.player_name === 'string' ? flags.player_name.trim() : ''
  if (clean === '@player' || clean === '@party:1') return flagName || 'You'
  if (clean === '@party:companion') return 'Companion'
  if (clean === '@party:2') return 'Party Member 2'
  if (clean === '@party:3') return 'Party Member 3'
  if (clean === '@party:4') return 'Party Member 4'
  if (clean === '@party:any') return 'Ally'
  if (clean === '@party:all') return 'Party'
  return ''
}

/**
 * Builds automatic runtime story variables for `{{player.name}}`, `{{party.1.name}}`,
 * `{{party.companion.name}}`, `{{party.count}}`, etc., so authors can reference the player
 * and party in prose before a save or character exists.
 */
export function buildActorStoryVars(
  ctx: StoryActorRuntimeContext
): Record<string, string | number> {
  const party = normalizedParty(ctx)
  const flagSheet = typeof ctx.flags?.player_sheet === 'string' ? ctx.flags.player_sheet.trim() : ''
  const flagName = typeof ctx.flags?.player_name === 'string' ? ctx.flags.player_name.trim() : ''
  const playerSheet = ctx.playerSheet?.trim() || flagSheet || party[0] || ''
  const playerName =
    ctx.playerName?.trim() ||
    flagName ||
    (playerSheet ? showName(playerSheet) : '') ||
    'Traveler'

  const companionSheet = party.find((id) => id !== playerSheet) || ''
  const out: Record<string, string | number> = {
    'player.name': playerName,
    player_name: playerName,
    'party.count': party.length
  }
  if (playerSheet) {
    out['player.sheet'] = playerSheet
    out.player_sheet = playerSheet
  }
  if (companionSheet) {
    out['party.companion.name'] = showName(companionSheet)
    out['party.companion.sheet'] = companionSheet
  }
  for (let i = 0; i < Math.min(4, party.length); i += 1) {
    const id = party[i]
    out[`party.${i + 1}.name`] = showName(id)
    out[`party.${i + 1}.sheet`] = id
  }
  return out
}
