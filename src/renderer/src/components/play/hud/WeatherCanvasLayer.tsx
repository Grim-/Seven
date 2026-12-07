import { useMemo } from 'react'
import { resolveWeatherDef } from '@shared/game/weather'
import { PixiVfxHost, type VfxLoopingSpec } from '../../../vfx'

/**
 * GPU PixiJS v8 Weather overlay driven by open `WeatherDef.vfxPrefabId` (or direct prefab ID).
 */
export function WeatherCanvasLayer({ weatherId }: { weatherId?: string | null }) {
  const looping = useMemo<VfxLoopingSpec[]>(() => {
    if (!weatherId) return []
    const def = resolveWeatherDef(weatherId)
    const prefabId = def?.vfxPrefabId ?? (weatherId.startsWith('vfx:') ? weatherId.slice(4).trim() : '')
    if (!prefabId) return []
    return [{ key: `weather:${prefabId}`, prefabId, intensity: def?.intensity ?? 1 }]
  }, [weatherId])

  if (!looping.length) return null
  return <PixiVfxHost looping={looping} className="z-10" />
}
