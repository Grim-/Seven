import { useMemo, type CSSProperties, type MouseEvent } from 'react'
import { showName } from '@shared/ids'
import type { AvatarPose } from '@shared/moods'
import { avatarHasVisual, characterAvatarOf, normalizeStateKey, stackBleed } from '@shared/avatars'
import { actorEntry, actorLink } from '@shared/worldNpcs'
import { cn } from '../../lib/cn'
import { openEntry } from '../../lib/library'
import { useAvatars } from '../../store/avatars'
import { AvatarArt } from '../avatars/AvatarArt'
import { useEntryPreview } from '../entries/entryPreview'
import { AssetMedia } from '../pictures/AssetMedia'
import { useSheetCharacter } from '../data/sheet/useSheetVisuals'
import { VfxFrame } from '../vfx'

export function CharacterAvatar({
  sheetId,
  size = 28,
  className,
  title,
  onClick,
  onContextMenu,
  openOnClick = false,
  pose,
  sessionId,
  expression
}: {
  sheetId?: string | null
  size?: number
  className?: string
  title?: string
  onClick?: () => void
  onContextMenu?: (e: MouseEvent) => void
  openOnClick?: boolean
  /** Live motion the same way an agent avatar takes it (talking, thinking, idle). */
  pose?: AvatarPose
  sessionId?: string | null
  /** A mood or expression key from the sheet's Character Studio, shown in place of the base portrait. */
  expression?: string | null
}) {
  const preview = useEntryPreview(sheetId ? actorLink(sheetId) : '')
  const valid = preview && !('missing' in preview) ? preview : null
  const sheet = useSheetCharacter(sheetId)
  const libraryAvatars = useAvatars((s) => s.list)
  const style: CSSProperties = { width: size, height: size }

  // A character's avatar IS a canonical Seven Avatar: same renderers, poses, framing, treatments and VFX.
  const avatar = useMemo(() => {
    const resolved = characterAvatarOf(sheet, libraryAvatars)
    return resolved && avatarHasVisual(resolved) ? resolved : null
  }, [sheet, libraryAvatars])

  const effectivePose = useMemo<AvatarPose | undefined>(() => {
    const expr = normalizeStateKey(expression)
    if (!expr) return pose
    return { ...(pose ?? {}), state: expr }
  }, [pose, expression])

  const defaultTitle = sheetId
    ? (title ?? (valid ? showName(valid.title) : sheetId))
    : (title ?? 'No character selected')

  const handleClick = (e: MouseEvent) => {
    if (onClick) {
      onClick()
    } else if (openOnClick && sheetId) {
      e.stopPropagation()
      const entry = actorEntry(sheetId)
      openEntry(entry.kind, entry.id)
    }
  }

  if (!sheetId) {
    return (
      <span
        style={style}
        title={defaultTitle}
        onClick={handleClick}
        onContextMenu={onContextMenu}
        className={cn(
          'inline-flex shrink-0 items-center justify-center border border-dashed border-line/60 tone-panel-50 font-label text-[9.5px] font-bold caps-5 text-faint transition-colors select-none',
          onClick && 'cursor-pointer hover:border-accent hover:text-accent',
          className
        )}
      >
        <span>+</span>
      </span>
    )
  }

  if (avatar) {
    return (
      <VfxFrame
        as="span"
        target={[`sheet:${sheetId}`, sessionId ? `avatar:${sessionId}` : null]}
        style={style}
        title={defaultTitle}
        onClick={handleClick}
        onContextMenu={onContextMenu}
        className={cn(
          'relative inline-block shrink-0 border border-accent/60 bg-panel transition-colors select-none',
          stackBleed(avatar.treatments) > 0 ? 'overflow-visible' : 'overflow-hidden',
          (onClick || openOnClick) && 'cursor-pointer hover:border-accent hover:opacity-90',
          className
        )}
      >
        <span className="absolute inset-0 overflow-hidden">
          <AvatarArt avatar={avatar} sessionId={sessionId ?? null} pose={effectivePose} />
        </span>
      </VfxFrame>
    )
  }

  if (valid?.image) {
    return (
      <span
        style={style}
        title={defaultTitle}
        onClick={handleClick}
        onContextMenu={onContextMenu}
        className={cn(
          'relative inline-block shrink-0 overflow-hidden border border-accent/60 bg-panel transition-colors select-none',
          (onClick || openOnClick) && 'cursor-pointer hover:border-accent hover:opacity-90',
          className
        )}
      >
        <AssetMedia id={valid.image} className="h-full w-full object-cover" />
      </span>
    )
  }

  const name = valid ? showName(valid.title) : sheetId
  const initial = (name.trim().charAt(0) || '?').toUpperCase()

  return (
    <span
      style={{ ...style, fontSize: Math.max(9, Math.round(size * 0.44)) }}
      title={defaultTitle}
      onClick={handleClick}
      onContextMenu={onContextMenu}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center border border-accent/60 bg-accent/10 font-label font-bold caps text-accent transition-colors select-none',
        (onClick || openOnClick) && 'cursor-pointer hover:border-accent hover:bg-accent/20',
        className
      )}
    >
      <span>{initial}</span>
    </span>
  )
}
