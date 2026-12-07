import { useEffect, useMemo } from 'react'
import { SlidersHorizontal, Sparkles } from 'lucide-react'
import type { VfxCategory } from '@shared/vfx'
import { cn } from '../../lib/cn'
import { ensureVfxPrefabStoreLoaded, useVfxPrefabStore } from '../../store/vfxPrefabs'
import { BrowsePick, Button, type BrowseOption } from '../ui'
import { openVfxStudio } from './VfxStudioView'

/**
 * Compact reusable VFX Prefab picker using Seven's searchable grouped `<BrowsePick>`
 * with 1-click launch into the workspace-bounded Node-Graph VFX Studio.
 */
export function VfxPicker({
  value,
  onChange,
  category,
  placeholder = 'None',
  className
}: {
  value?: string | null
  onChange: (prefabId: string | undefined) => void
  category?: VfxCategory
  placeholder?: string
  className?: string
}) {
  const prefabs = useVfxPrefabStore((s) => s.prefabs)

  useEffect(() => {
    ensureVfxPrefabStoreLoaded()
  }, [])

  const options = useMemo<BrowseOption[]>(() => {
    const list = category ? prefabs.filter((p) => p.category === category) : prefabs
    return list.map((p) => ({
      value: p.id,
      label: p.name,
      group: p.builtin ? `Built-in · ${p.category}` : `Custom · ${p.category}`,
      note: `${p.space} · ${p.layers.length} layer${p.layers.length === 1 ? '' : 's'}`,
      leading: <Sparkles className="h-3.5 w-3.5 text-accent" />
    }))
  }, [prefabs, category])

  return (
    <div className={cn('inline-flex items-center gap-1', className)}>
      <div className="min-w-0 flex-1">
        <BrowsePick
          value={value || null}
          options={options}
          placeholder={placeholder}
          clearable={Boolean(value)}
          onChange={(v) => onChange(v || undefined)}
          popoverClassName="w-[min(24rem,92vw)] p-2"
        />
      </div>
      <Button
        size="sm"
        variant="secondary"
        icon={<SlidersHorizontal />}
        title="Open Node-Graph VFX Studio"
        onClick={() =>
          openVfxStudio({
            initialPrefabId: value || undefined,
            onSelectSaved: (id) => onChange(id)
          })
        }
      >
        Studio
      </Button>
    </div>
  )
}
