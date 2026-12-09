import { create } from 'zustand'
import { BUILTIN_LIGHT_RIGS, isBuiltinLightId, sourcedEffectId, type LightRig } from '@shared/visualEffects'
import { engine, on } from '../lib/ipc'
import { noteFailure } from './problems'

interface LightRigStoreState {
  /** The built-in ambient lights (with any saved customisation) in their usual order, then the user's own lights. */
  rigs: LightRig[]
  /** Ids of built-in lights that have a saved customisation. */
  customized: ReadonlySet<string>
  refresh: () => Promise<void>
  save: (rig: LightRig, previousId?: string | null) => Promise<LightRig>
  /** Deletes a user light, or resets a customised built-in to its default. */
  remove: (id: string) => Promise<boolean>
  resolve: (id: string | null | undefined) => LightRig | null
}

let initialized = false

export const useLightRigStore = create<LightRigStoreState>((set, get) => ({
  rigs: [...BUILTIN_LIGHT_RIGS],
  customized: new Set(),
  refresh: async () => {
    const list = await engine('lightRigs.list', {})
    const saved = new Map(list.map((r) => [r.id, r]))
    set({
      rigs: [...BUILTIN_LIGHT_RIGS.map((b) => saved.get(b.id) ?? b), ...list.filter((r) => !isBuiltinLightId(r.id))],
      customized: new Set(list.filter((r) => isBuiltinLightId(r.id)).map((r) => r.id))
    })
  },
  save: async (rig, previousId = null) => {
    const { builtin: _builtin, ...stored } = rig
    const saved = await engine('lightRigs.save', { rig: stored, previousId })
    await get().refresh()
    return saved
  },
  remove: async (id) => {
    const ok = await engine('lightRigs.delete', { id })
    await get().refresh()
    return ok
  },
  resolve: (id) => {
    const key = String(id || '').trim().toLowerCase()
    return key ? (get().rigs.find((r) => r.id.toLowerCase() === key) ?? null) : null
  }
}))

/** The effect id a light is placed into a scene with: a built-in keeps its own id, a user light is `light:<id>`. */
export function lightEffectId(rig: Pick<LightRig, 'id'>): string {
  return isBuiltinLightId(rig.id) ? rig.id : sourcedEffectId('light', rig.id)
}

/** Loads the vault's lights once and keeps them live. */
export function ensureLightRigStoreLoaded(): void {
  if (initialized) return
  initialized = true
  const load = () => void useLightRigStore.getState().refresh().catch(noteFailure('app', 'Could not load lights'))
  load()
  on('lightRigs.changed', load)
}
