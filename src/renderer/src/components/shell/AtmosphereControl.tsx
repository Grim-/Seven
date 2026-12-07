import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Flame,
  Flower2,
  Moon,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun
} from 'lucide-react'
import { ZONE_MOOD_PRESETS, type ZoneMoodPreset } from '@shared/game/components'
import { BUILTIN_WEATHER_DEFS, resolveWeatherDef } from '@shared/game/weather'
import { cn } from '../../lib/cn'
import { useFocusedConversation } from '../../lib/conversation'
import { failed } from '../../lib/notify'
import { useApp } from '../../store/app'
import { useBackdrops } from '../../store/backdrops'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../store/vfxPrefabs'
import { useResolvedChatAtmosphere } from '../backdrop/Backdrop'
import { applyAllChatsAtmosphere, applyChatAtmosphere, type AtmospherePatch } from '../backdrop/backdropActions'
import { openVfxStudio } from '../vfx/VfxStudioView'
import { BrowsePick, Slider, type BrowseOption } from '../ui'

const WEATHER_ICONS: Record<string, ReactNode> = {
  clear: <Sun className="h-3.5 w-3.5" />,
  rain: <CloudRain className="h-3.5 w-3.5" />,
  storm: <CloudLightning className="h-3.5 w-3.5" />,
  snow: <Snowflake className="h-3.5 w-3.5" />,
  fog: <CloudFog className="h-3.5 w-3.5" />,
  ash: <Flame className="h-3.5 w-3.5" />,
  petals: <Flower2 className="h-3.5 w-3.5" />,
  eclipse: <Moon className="h-3.5 w-3.5" />
}

const MOOD_LABELS: Record<ZoneMoodPreset, string> = {
  none: 'None',
  hearth: 'Hearth',
  sanctuary: 'Sanctuary',
  blight: 'Blight',
  frost: 'Frost',
  crimson: 'Crimson',
  arcane: 'Arcane',
  dusk: 'Dusk',
  storm: 'Storm'
}

type AtmosphereScope = 'chat' | 'chats'

export function AtmosphereButton() {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const conv = useFocusedConversation()
  const sessionId = conv?.sessionId ?? null
  const resolved = useResolvedChatAtmosphere(sessionId)
  const prefabs = useVfxPrefabStore((s) => s.prefabs)

  useEffect(() => {
    if (open) ensureVfxPrefabStoreLoaded()
  }, [open])

  const [scope, setScope] = useState<AtmosphereScope>(sessionId ? 'chat' : 'chats')
  useEffect(() => {
    setScope(sessionId ? 'chat' : 'chats')
  }, [sessionId])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('[data-layer]')) return
      if (!box.current?.contains(target)) setOpen(false)
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', close)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('mousedown', close)
      window.removeEventListener('keydown', key)
    }
  }, [open])

  const chatBackdrop = useBackdrops((s) => (sessionId ? (s.chats[sessionId]?.chat ?? null) : null))
  const allChatsBackdrop = useApp((s) => s.settings?.chatBackdrop ?? null)

  const targetBackdrop = scope === 'chat' && sessionId ? chatBackdrop : allChatsBackdrop
  const currentWeather = targetBackdrop?.weather ?? 'clear'
  const currentCustomVfxId = currentWeather.startsWith('vfx:') ? currentWeather.slice(4) : null
  const currentMood = (targetBackdrop?.moodPreset ?? 'none') as ZoneMoodPreset
  const currentStrength = targetBackdrop?.moodStrength ?? 0.35

  const customAtmosphereOptions = useMemo<BrowseOption[]>(() => {
    const builtinWeatherPrefabIds = new Set(
      BUILTIN_WEATHER_DEFS.map((w) => w.vfxPrefabId).filter(Boolean)
    )
    return prefabs
      .filter((p) => !p.builtin || p.category === 'weather' || p.category === 'ambient' || !builtinWeatherPrefabIds.has(p.id))
      .map((p) => ({
        value: p.id,
        label: p.name,
        group: p.builtin ? `Built-in · ${p.category}` : 'Custom VFX',
        note: `${p.space} · ${p.layers.length} layer${p.layers.length === 1 ? '' : 's'}`,
        leading: <Sparkles className="h-3.5 w-3.5 text-accent" />
      }))
  }, [prefabs])

  const apply = (patch: AtmospherePatch) => {
    if (scope === 'chat' && sessionId) {
      void applyChatAtmosphere(sessionId, patch).catch(failed('Could not update chat atmosphere'))
      return
    }
    void applyAllChatsAtmosphere(patch).catch(failed('Could not update chat atmosphere'))
  }

  const clearScope = () => apply({ weather: 'clear', moodPreset: 'none' })

  const activeWeatherDef =
    resolved.weather && !resolved.weather.startsWith('vfx:') ? resolveWeatherDef(resolved.weather) : null
  const activeCustomVfxName =
    resolved.weather?.startsWith('vfx:')
      ? (prefabs.find((p) => p.id === resolved.weather!.slice(4))?.name ?? resolved.weather.slice(4))
      : null

  const isActive = Boolean(resolved.weather || resolved.moodPreset)
  const triggerIcon = resolved.weather
    ? (resolved.weather.startsWith('vfx:')
        ? <Sparkles className="h-3.5 w-3.5" />
        : (WEATHER_ICONS[resolved.weather] ?? <CloudRain className="h-3.5 w-3.5" />))
    : resolved.moodPreset
      ? <Sparkles className="h-3.5 w-3.5" />
      : <CloudSun className="h-3.5 w-3.5" />

  const tooltipParts = [
    'Atmosphere',
    activeCustomVfxName ?? (activeWeatherDef && activeWeatherDef.id !== 'clear' ? activeWeatherDef.label : null),
    resolved.moodPreset ? MOOD_LABELS[resolved.moodPreset as ZoneMoodPreset] ?? resolved.moodPreset : null
  ].filter(Boolean)

  return (
    <div ref={box} className="relative flex items-center">
      <button
        type="button"
        title={tooltipParts.join(' · ')}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-6 w-6 items-center justify-center transition-colors cursor-pointer',
          open || isActive ? 'text-accent' : 'text-dim hover:text-accent'
        )}
      >
        {triggerIcon}
      </button>

      {open && (
        <div className="absolute right-0 bottom-full z-50 mb-2 flex w-72 flex-col gap-2.5 border border-line tone-bg-95 p-2.5 normal-case tracking-normal shadow-[0_0_24px_color-mix(in_srgb,var(--color-shade)_60%,transparent)]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[10px] font-bold caps-12 text-ink">Atmosphere</span>
            <div className="flex items-center gap-1">
              {sessionId && (
                <div className="flex border border-line/50 tone-well-60 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setScope('chat')}
                    className={cn(
                      'px-1.5 py-0.5 font-ui font-medium transition-colors cursor-pointer',
                      scope === 'chat' ? 'bg-accent/18 text-accent' : 'text-dim hover:text-ink'
                    )}
                  >
                    This chat
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('chats')}
                    className={cn(
                      'px-1.5 py-0.5 font-ui font-medium transition-colors cursor-pointer',
                      scope === 'chats' ? 'bg-accent/18 text-accent' : 'text-dim hover:text-ink'
                    )}
                  >
                    All chats
                  </button>
                </div>
              )}
              {(currentWeather !== 'clear' || currentMood !== 'none') && (
                <button
                  type="button"
                  title="Clear atmosphere"
                  onClick={clearScope}
                  className="flex h-6 w-6 items-center justify-center border border-line/50 text-dim hover:border-accent hover:text-ink cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-semibold caps-10 text-dim">Weather Particles</span>
            <div className="grid grid-cols-2 gap-1">
              {BUILTIN_WEATHER_DEFS.map((w) => {
                const selected = currentWeather === w.id
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => apply({ weather: w.id })}
                    className={cn(
                      'flex h-7 items-center gap-1.5 border px-2 text-left font-ui text-[11px] transition-colors cursor-pointer',
                      selected
                        ? 'border-accent/75 bg-accent/15 font-semibold text-accent'
                        : 'border-line/45 tone-well-50 text-ink/80 hover:border-accent/50 hover:text-ink'
                    )}
                  >
                    <span className="shrink-0 opacity-85">{WEATHER_ICONS[w.id] ?? <CloudRain className="h-3.5 w-3.5" />}</span>
                    <span className="truncate">{w.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-label text-[9.5px] font-semibold caps-10 text-dim">Custom Atmosphere VFX</span>
              <button
                type="button"
                title="Create a new atmospheric VFX effect in VFX Studio"
                onClick={() => {
                  setOpen(false)
                  openVfxStudio({
                    onSelectSaved: (id) => apply({ weather: `vfx:${id}` })
                  })
                }}
                className="inline-flex items-center gap-0.5 border border-line/50 tone-well-60 px-1.5 py-0.5 font-ui text-[10px] font-medium text-accent hover:border-accent hover:bg-accent/10 cursor-pointer"
              >
                <Plus className="h-2.5 w-2.5" /> New VFX
              </button>
            </div>
            <div className="flex items-center gap-1">
              <div className="min-w-0 flex-1">
                <BrowsePick
                  value={currentCustomVfxId}
                  options={customAtmosphereOptions}
                  placeholder="Pick custom VFX effect…"
                  clearable={Boolean(currentCustomVfxId)}
                  onChange={(id) => apply({ weather: id ? `vfx:${id}` : 'clear' })}
                  className="w-full"
                  popoverClassName="w-[min(22rem,90vw)] p-2"
                />
              </div>
              {currentCustomVfxId && (
                <button
                  type="button"
                  title="Edit selected VFX in VFX Studio"
                  onClick={() => {
                    setOpen(false)
                    openVfxStudio({
                      initialPrefabId: currentCustomVfxId,
                      onSelectSaved: (id) => apply({ weather: `vfx:${id}` })
                    })
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center border border-line/50 tone-well-60 text-dim hover:border-accent hover:text-accent cursor-pointer"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <span className="font-label text-[9.5px] font-semibold caps-10 text-dim">Mood Glow</span>
            <div className="grid grid-cols-3 gap-1">
              {ZONE_MOOD_PRESETS.map((preset) => {
                const selected = currentMood === preset
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => apply({ moodPreset: preset })}
                    className={cn(
                      'flex h-6 items-center justify-center border px-1.5 font-ui text-[10.5px] transition-colors cursor-pointer',
                      selected
                        ? 'border-accent/75 bg-accent/15 font-semibold text-accent'
                        : 'border-line/45 tone-well-50 text-ink/80 hover:border-accent/50 hover:text-ink'
                    )}
                  >
                    {MOOD_LABELS[preset]}
                  </button>
                )
              })}
            </div>
          </div>

          {(currentWeather !== 'clear' || currentMood !== 'none') && (
            <div className="flex flex-col gap-1 pt-0.5">
              <div className="flex items-center justify-between font-ui text-[10.5px] text-dim">
                <span>Glow Intensity</span>
                <span className="font-data text-ink">{Math.round(currentStrength * 100)}%</span>
              </div>
              <Slider
                value={Math.round(currentStrength * 100)}
                min={0}
                max={100}
                onChange={(v) => apply({ moodStrength: v / 100 })}
              />
            </div>
          )}

          {resolved.source === 'timed' && (
            <p className="font-body text-[10.5px] text-faint">A temporary agent/timed atmosphere override is active on this chat.</p>
          )}
          {scope === 'chat' && sessionId && !chatBackdrop?.weather && !chatBackdrop?.moodPreset && resolved.source === 'chats' && (
            <p className="font-body text-[10.5px] text-faint">Inheriting atmosphere from All chats. Pick any option to override this chat.</p>
          )}
        </div>
      )}
    </div>
  )
}
