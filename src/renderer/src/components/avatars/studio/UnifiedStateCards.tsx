import { useMemo, useState } from 'react'
import { Eye, EyeOff, Plus } from 'lucide-react'
import { framingToCssTransform, hasNonDefaultCrop, normalizeStateKey, readAvatarFraming } from '@shared/avatars'
import { cn } from '../../../lib/cn'
import { AssetMedia } from '../../pictures/AssetMedia'
import { Button, Input, SearchBox } from '../../ui'
import { AvatarArt } from '../AvatarArt'
import { BASE_STATE, type UnifiedAvatarStudio } from './useUnifiedAvatarStudio'

export function UnifiedStateCards({
  st,
  onSelect
}: {
  st: UnifiedAvatarStudio
  onSelect: (key: string) => void
}) {
  const [search, setSearch] = useState('')
  const [onlyConfigured, setOnlyConfigured] = useState(false)
  const [customKey, setCustomKey] = useState('')
  const { avatar, baseMediaId, baseFraming, readOnly } = st

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return st.stateList.filter((s) => {
      const configured = s.key !== BASE_STATE && Boolean(avatar.poses?.[s.key] && Object.keys(avatar.poses[s.key]).length)
      if (onlyConfigured && s.key !== BASE_STATE && !configured) return false
      return !q || s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q)
    })
  }, [st.stateList, search, onlyConfigured, avatar.poses])

  const addCustom = () => {
    if (readOnly) return
    const clean = normalizeStateKey(customKey)
    if (!clean) return
    setCustomKey('')
    onSelect(clean)
    if (st.supportsMedia) {
      void st.pickMediaFor(clean, clean.replace(/[_-]+/g, ' '))
    } else {
      st.updateStateValues(clean, { motion: avatar.settings.motion ?? 0 })
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2 font-ui text-[11px]">
      <div className="flex items-center gap-1.5">
        <div className="min-w-0 flex-1">
          <SearchBox value={search} onChange={setSearch} placeholder="Filter moods / states…" />
        </div>
        <Button
          size="sm"
          variant={onlyConfigured ? 'primary' : 'ghost'}
          icon={onlyConfigured ? <Eye /> : <EyeOff />}
          title={onlyConfigured ? 'Showing configured states only' : 'Show configured states only'}
          onClick={() => setOnlyConfigured((v) => !v)}
        />
      </div>

      {!readOnly && (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault()
            addCustom()
          }}
        >
          <Input
            value={customKey}
            onChange={(e) => setCustomKey(e.target.value)}
            placeholder="New state (smirk, hooded…)"
            className="h-7 min-w-0 flex-1 px-2 text-[11px]"
          />
          <Button size="sm" variant="primary" icon={<Plus />} type="submit" disabled={!customKey.trim()}>
            Add
          </Button>
        </form>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,104px)] content-start justify-center gap-2 overflow-y-auto pr-0.5">
        {shown.map((s) => {
          const base = s.key === BASE_STATE
          const pose = base ? undefined : avatar.poses?.[s.key]
          const selected = st.activeState.key === s.key
          const posePic = typeof pose?.picture === 'string' && pose.picture.trim() ? pose.picture.trim() : null
          const thumbId = posePic || baseMediaId
          const ownArt = Boolean(posePic)
          const poseFraming = pose ? readAvatarFraming(pose, baseFraming) : baseFraming
          const ownCrop = Boolean(
            pose &&
              (pose.cropZoom !== undefined || pose.focusX !== undefined || pose.focusY !== undefined) &&
              hasNonDefaultCrop(poseFraming)
          )
          const ownLook = Boolean(pose && Object.keys(pose).length > 0)
          const own = ownArt || ownCrop || ownLook
          const transform = framingToCssTransform(poseFraming)

          return (
            <button
              key={s.key}
              type="button"
              title={s.label}
              onClick={() => onSelect(s.key)}
              className={cn(
                'flex w-[104px] flex-col overflow-hidden border text-left transition-colors cursor-pointer',
                selected
                  ? 'border-accent ring-1 ring-accent/50'
                  : own
                    ? 'border-tint-cyan/55 hover:border-accent'
                    : 'border-line/45 hover:border-line'
              )}
            >
              <div className="relative h-[138px] w-full overflow-hidden tone-well-70">
                {thumbId ? (
                  <div
                    className="h-full w-full origin-center"
                    style={transform ? { transform } : undefined}
                  >
                    <AssetMedia
                      id={thumbId}
                      thumb={320}
                      className={cn('h-full w-full object-cover object-top', !own && !base && 'opacity-60')}
                    />
                  </div>
                ) : st.hasVisual ? (
                  <div className={cn('relative h-full w-full', !own && !base && 'opacity-65')}>
                    <AvatarArt avatar={avatar} pose={base ? undefined : { state: s.key }} />
                  </div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-[10px] text-faint">Empty</div>
                )}
                {own && (
                  <span className="absolute right-1 top-1 border border-accent/60 tone-panel-90 px-1 font-data text-[8px] font-bold text-accent">
                    {ownArt ? 'SET' : ownCrop ? 'CROP' : 'LOOK'}
                  </span>
                )}
              </div>
              <span
                className={cn(
                  'truncate px-1.5 py-1 text-[11px] font-semibold capitalize',
                  selected ? 'tone-panel-80 text-accent' : 'text-ink'
                )}
              >
                {s.label}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
