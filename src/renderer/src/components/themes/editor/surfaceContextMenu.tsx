import { useEffect } from 'react'
import { ClipboardCopy, ClipboardPaste, Crosshair, Frame, Layers, RotateCcw, Sparkles } from 'lucide-react'
import type { ThemeDraft } from '@shared/theme'
import { isSkinSurface, skinSurfaceDef, type SurfaceStyle } from '@shared/themeLook'
import { openMenu, type MenuItem } from '../../ui'
import { toast } from '../../../store/toasts'
import {
  BUCKET_LABELS,
  effectiveSurfaceStyle,
  hasSurfaceBucket,
  mergeSurfaceBucket,
  useSurfaceClipboard,
  type SurfaceCopyBucket
} from './surfaceClipboard'
import { withKey } from './edit'

const EMPTY: SurfaceStyle = {}

export interface SurfaceMenuContext {
  surfaceId: string
  draft: ThemeDraft
  set: (patch: Partial<ThemeDraft>) => void
  readOnly?: boolean
  onInspect?: (surfaceId: string) => void
  onApplied?: (surfaceId: string, next: SurfaceStyle) => void
}

/**
 * Builds native Seven right-click `MenuItem[]` for any theme surface:
 * copy any part (Frame, Spacing, Frame & Space, Decors, All — including Global Panel Frame),
 * paste each available part individually, inspect, or clear overrides.
 */
export function buildSurfaceMenuItems({
  surfaceId,
  draft,
  set,
  readOnly = false,
  onInspect,
  onApplied
}: SurfaceMenuContext): MenuItem[] {
  const def = skinSurfaceDef(surfaceId)
  const label = def?.label ?? surfaceId
  const styled: Record<string, SurfaceStyle> = draft.surfaces ?? {}
  const ownStyle: SurfaceStyle = styled[surfaceId] ?? EMPTY
  const effective = effectiveSurfaceStyle(surfaceId, ownStyle, draft.images.frame)
  const clip = useSurfaceClipboard.getState()

  const apply = (next: SurfaceStyle) => {
    if (readOnly) return
    set({ surfaces: withKey(styled, surfaceId, Object.keys(next).length ? next : null) as Record<string, SurfaceStyle> })
    onApplied?.(surfaceId, next)
  }

  const doCopy = (bucket: SurfaceCopyBucket) => {
    const picked = mergeSurfaceBucket(EMPTY, effective, bucket)
    clip.copy(label, picked, bucket)
    toast.info(`Copied ${BUCKET_LABELS[bucket]}`, `From ${label}`)
  }

  const doPaste = (bucket: SurfaceCopyBucket) => {
    if (!clip.style || readOnly) return
    const merged = mergeSurfaceBucket(ownStyle, clip.style, bucket)
    apply(merged)
    toast.info(`Pasted ${BUCKET_LABELS[bucket]}`, `${clip.sourceLabel ?? 'Clipboard'} → ${label}`)
  }

  const items: MenuItem[] = []

  if (onInspect) {
    items.push({
      label: `Inspect ${label}`,
      icon: <Crosshair />,
      onSelect: () => onInspect(surfaceId)
    })
  }

  // Copy section
  const copyEntries: { bucket: SurfaceCopyBucket; label: string; icon: React.ReactNode }[] = [
    { bucket: 'frameAndSpacing', label: 'Copy Frame & Spacing', icon: <Layers /> },
    { bucket: 'frame', label: 'Copy Frame', icon: <Frame /> },
    { bucket: 'spacing', label: 'Copy Spacing (Padding & Margin)', icon: <ClipboardCopy /> },
    { bucket: 'decors', label: 'Copy Decors', icon: <Sparkles /> },
    { bucket: 'all', label: 'Copy All overrides', icon: <ClipboardCopy /> }
  ]
  const availableCopies = copyEntries.filter((c) => hasSurfaceBucket(effective, c.bucket))
  if (availableCopies.length > 0) {
    if (items.length > 0) items.push({ label: '', separator: true })
    items.push(
      ...availableCopies.map((c) => ({
        label: c.label,
        icon: c.icon,
        onSelect: () => doCopy(c.bucket)
      }))
    )
  }

  // Paste section — expose every part present on the clipboard individually
  if (!readOnly && clip.style) {
    const pasteEntries: { bucket: SurfaceCopyBucket; label: string; icon: React.ReactNode }[] = [
      { bucket: 'frameAndSpacing', label: `Paste Frame & Spacing (${clip.sourceLabel ?? 'copied'})`, icon: <ClipboardPaste /> },
      { bucket: 'frame', label: 'Paste Frame only', icon: <Frame /> },
      { bucket: 'spacing', label: 'Paste Spacing only', icon: <ClipboardPaste /> },
      { bucket: 'decors', label: 'Paste Decors only', icon: <Sparkles /> },
      { bucket: 'all', label: 'Paste All', icon: <ClipboardPaste /> }
    ]
    const availablePastes = pasteEntries.filter((p) => hasSurfaceBucket(clip.style ?? undefined, p.bucket))
    if (availablePastes.length > 0) {
      if (items.length > 0) items.push({ label: '', separator: true })
      items.push(
        ...availablePastes.map((p) => ({
          label: p.label,
          icon: p.icon,
          onSelect: () => doPaste(p.bucket)
        }))
      )
    }
  }

  // Clear overrides
  if (!readOnly && Object.keys(ownStyle).length > 0) {
    if (items.length > 0) items.push({ label: '', separator: true })
    items.push({
      label: `Clear overrides on ${label}`,
      icon: <RotateCcw />,
      danger: true,
      onSelect: () => apply(EMPTY)
    })
  }

  if (items.length === 0) {
    items.push({
      label: 'No frame or overrides to copy yet',
      disabled: true,
      onSelect: () => {}
    })
  }

  return items
}

/** Opens the surface Copy / Paste / Inspect right-click menu at the pointer event. */
export function openSurfaceContextMenu(
  e: { preventDefault(): void; stopPropagation(): void; clientX: number; clientY: number },
  ctx: SurfaceMenuContext
): void {
  const label = skinSurfaceDef(ctx.surfaceId)?.label ?? ctx.surfaceId
  openMenu(e, label, buildSurfaceMenuItems(ctx))
}

/**
 * While any Theme Studio editor (Live HUD or Full-screen Theme Studio) is open,
 * right-clicking any `[data-skin-surface]` panel/sidebar/slate/card in the app opens the
 * Copy / Paste / Inspect menu directly on that element.
 */
export function useLiveSurfaceContextMenu({
  enabled,
  draft,
  set,
  readOnly = false,
  onInspect,
  onApplied
}: {
  enabled: boolean
  draft: ThemeDraft | null
  set: (patch: Partial<ThemeDraft>) => void
  readOnly?: boolean
  onInspect?: (surfaceId: string) => void
  onApplied?: (surfaceId: string, next: SurfaceStyle) => void
}): void {
  useEffect(() => {
    if (!enabled || !draft) return
    const onContext = (e: MouseEvent) => {
      const target = e.target
      if (!(target instanceof Element)) return
      // Don't hijack right-click inside theme editor inputs/controls or open menus
      if (target.closest('[data-theme-editor-ui], [data-seven-menu], input, textarea')) return
      const hit = target.closest<HTMLElement>('[data-skin-surface]')
      const id = hit?.getAttribute('data-skin-surface')
      if (!id || !isSkinSurface(id)) return
      openSurfaceContextMenu(e, { surfaceId: id, draft, set, readOnly, onInspect, onApplied })
    }
    window.addEventListener('contextmenu', onContext, true)
    return () => window.removeEventListener('contextmenu', onContext, true)
  }, [enabled, draft, set, readOnly, onInspect, onApplied])
}
