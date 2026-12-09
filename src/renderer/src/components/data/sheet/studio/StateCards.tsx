import { useMemo, useState } from 'react'
import { Eye, EyeOff, Plus } from 'lucide-react'
import { cn } from '../../../../lib/cn'
import { AssetMedia } from '../../../pictures/AssetMedia'
import { Button, Input, SearchBox } from '../../../ui'
import { portraitCropInnerStyle } from '../sheetAvatar'
import { BASE_STATE, type StudioState } from './useStudioState'

export function StateCards({ st, onSelect }: { st: StudioState; onSelect: (key: string) => void }) {
  const [search, setSearch] = useState('')
  const [onlyConfigured, setOnlyConfigured] = useState(false)
  const [customKey, setCustomKey] = useState('')
  const { sheet, expressions } = st

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return st.stateList.filter((s) => {
      const expr = expressions[s.key]
      const configured = Boolean(expr?.assetId || expr?.crop || expr?.flipX || expr?.flipY || sheet.avatarLook?.poses?.[s.key])
      if (onlyConfigured && s.key !== BASE_STATE && !configured) return false
      return !q || s.label.toLowerCase().includes(q) || s.key.toLowerCase().includes(q)
    })
  }, [st.stateList, search, onlyConfigured, expressions, sheet.avatarLook?.poses])

  const addCustom = () => {
    const clean = customKey
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
    if (!clean) return
    setCustomKey('')
    onSelect(clean)
    void st.pickMediaFor(clean, clean.replace(/[_-]+/g, ' '))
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
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault()
          addCustom()
        }}
      >
        <Input value={customKey} onChange={(e) => setCustomKey(e.target.value)} placeholder="New state (smirk, hooded…)" className="h-7 min-w-0 flex-1 px-2 text-[11px]" />
        <Button size="sm" variant="primary" icon={<Plus />} type="submit" disabled={!customKey.trim()}>
          Add
        </Button>
      </form>
      <div className="grid min-h-0 flex-1 grid-cols-[repeat(auto-fill,104px)] content-start justify-center gap-2 overflow-y-auto pr-0.5">
        {shown.map((s) => {
          const base = s.key === BASE_STATE
          const entry = base ? undefined : expressions[s.key]
          const thumbId = entry?.assetId || st.baseImage
          const selected = st.activeState.key === s.key
          const ownArt = Boolean(entry?.assetId)
          const ownCrop = Boolean(entry?.crop)
          const ownLook = Boolean(!base && sheet.avatarLook?.poses?.[s.key])
          const own = ownArt || ownCrop || ownLook
          const fx = base ? st.portraitFlipX : (entry?.flipX ?? st.portraitFlipX)
          const fy = base ? st.portraitFlipY : (entry?.flipY ?? st.portraitFlipY)
          const crop = base ? sheet.portraitCrop : (entry?.crop ?? sheet.portraitCrop)
          return (
            <button
              key={s.key}
              type="button"
              title={s.label}
              onClick={() => onSelect(s.key)}
              className={cn(
                'flex w-[104px] flex-col overflow-hidden border text-left transition-colors cursor-pointer',
                selected ? 'border-accent ring-1 ring-accent/50' : own ? 'border-tint-cyan/55 hover:border-accent' : 'border-line/45 hover:border-line'
              )}
            >
              <div className="relative h-[138px] w-full overflow-hidden tone-well-70">
                {thumbId ? (
                  <div className="h-full w-full" style={{ transform: `scale(${fx ? -1 : 1}, ${fy ? -1 : 1})` }}>
                    <div className="h-full w-full" style={portraitCropInnerStyle(crop)}>
                      <AssetMedia id={thumbId} className={cn('h-full w-full object-cover object-top', !own && !base && 'opacity-60')} />
                    </div>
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
              <span className={cn('truncate px-1.5 py-1 text-[11px] font-semibold capitalize', selected ? 'tone-panel-80 text-accent' : 'text-ink')}>{s.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
