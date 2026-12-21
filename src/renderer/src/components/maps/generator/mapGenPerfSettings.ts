import { create } from 'zustand'
import { readStored, writeStored } from '../../../lib/stored'

export interface MapGenPerfSettings {
  /** Max side length in tiles when Preview is in Draft mode. */
  draftMaxSide: number
  /** Cell count (`width * height`) above which Live mode auto-pauses or stays in Draft. */
  autoPauseCells: number
  /** Single-run duration (ms) above which Live mode auto-pauses to prevent stutter. */
  slowRunMs: number
  /** Soft memory budget (MB) for cached intermediate node outputs. */
  cacheBudgetMb: number
}

const STORAGE_KEY = 'seven.mapGen.perfSettings.v1'

export const DEFAULT_MAPGEN_PERF: MapGenPerfSettings = {
  draftMaxSide: 128,
  autoPauseCells: 65536, // 256×256
  slowRunMs: 450,
  cacheBudgetMb: 128
}

function loadSettings(): MapGenPerfSettings {
  const raw = readStored<Partial<MapGenPerfSettings> | null>(STORAGE_KEY, null)
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MAPGEN_PERF }
  return {
    draftMaxSide: typeof raw.draftMaxSide === 'number' && Number.isFinite(raw.draftMaxSide) ? Math.max(32, Math.min(512, Math.round(raw.draftMaxSide))) : DEFAULT_MAPGEN_PERF.draftMaxSide,
    autoPauseCells: typeof raw.autoPauseCells === 'number' && Number.isFinite(raw.autoPauseCells) ? Math.max(4096, Math.round(raw.autoPauseCells)) : DEFAULT_MAPGEN_PERF.autoPauseCells,
    slowRunMs: typeof raw.slowRunMs === 'number' && Number.isFinite(raw.slowRunMs) ? Math.max(100, Math.round(raw.slowRunMs)) : DEFAULT_MAPGEN_PERF.slowRunMs,
    cacheBudgetMb: typeof raw.cacheBudgetMb === 'number' && Number.isFinite(raw.cacheBudgetMb) ? Math.max(16, Math.min(2048, Math.round(raw.cacheBudgetMb))) : DEFAULT_MAPGEN_PERF.cacheBudgetMb
  }
}

export const useMapGenPerfSettings = create<MapGenPerfSettings & { patch: (next: Partial<MapGenPerfSettings>) => void; reset: () => void }>((set) => ({
  ...loadSettings(),
  patch: (next) =>
    set((cur) => {
      const merged: MapGenPerfSettings = {
        draftMaxSide: next.draftMaxSide ?? cur.draftMaxSide,
        autoPauseCells: next.autoPauseCells ?? cur.autoPauseCells,
        slowRunMs: next.slowRunMs ?? cur.slowRunMs,
        cacheBudgetMb: next.cacheBudgetMb ?? cur.cacheBudgetMb
      }
      writeStored(STORAGE_KEY, merged)
      return merged
    }),
  reset: () => {
    writeStored(STORAGE_KEY, DEFAULT_MAPGEN_PERF)
    set({ ...DEFAULT_MAPGEN_PERF })
  }
}))
