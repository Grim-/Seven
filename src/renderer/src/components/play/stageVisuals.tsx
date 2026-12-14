import type { MouseEvent, ReactNode } from 'react'
import { ImagePlus, Sparkles, UserRound } from 'lucide-react'
import { ITEM_TEMPLATES } from '@shared/game/defs'
import { PLACE_TYPE_KEY } from '@shared/world'
import type { StageCameraMove } from '@shared/game/storyboards'
import type { StageCamera } from '@shared/stageCamera'
import { splitNpcRef, type WorldNpc } from '@shared/worldNpcs'
import { StageCameraRig } from '../backdrop/StageCameraRig'
import type { CharacterPortraitCrop } from '@shared/types'
import type { Avatar } from '@shared/avatars'
import type { AvatarPose } from '@shared/moods'
import { AvatarArt } from '../avatars/AvatarArt'
import { portraitCropInnerStyle } from '../data/sheet/sheetAvatar'
import { AssetMedia } from '../pictures/AssetMedia'
import { generateImage } from '../pictures/GenerateImageModal'
import { pickPicture } from '../data/PicturePicker'
import { openMenu, type MenuItem } from '../ui'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { cn } from '../../lib/cn'
import { toast } from '../../store/toasts'

export type StageDayPhase = 'dawn' | 'day' | 'dusk' | 'night'

const PHASE_WASH: Record<StageDayPhase, string> = {
  dawn: 'radial-gradient(ellipse 85% 65% at 72% 18%, color-mix(in srgb, var(--color-tint-amber) 24%, transparent), transparent 68%)',
  day: 'radial-gradient(ellipse 85% 65% at 68% 14%, color-mix(in srgb, var(--color-accent) 18%, transparent), transparent 68%)',
  dusk: 'radial-gradient(ellipse 90% 70% at 65% 22%, color-mix(in srgb, var(--color-tint-purple) 26%, transparent), transparent 70%)',
  night: 'radial-gradient(ellipse 85% 65% at 62% 16%, color-mix(in srgb, var(--color-tint-cyan) 20%, transparent), transparent 68%)'
}

/**
 * Full-bleed theatrical RPG scene backdrop.
 * Displays a painted place/shop backdrop crisp and luminous, or gracefully falls back to a
 * warm ambient-lit atmospheric echo of the featured character art — never a dead flat void.
 */
export function StageBackdrop({
  backdropImage,
  ambientImage,
  dayPhase = 'day',
  darken = 'medium',
  blurBackdrop = false,
  cameraMove = 'none',
  camera = null,
  children
}: {
  backdropImage?: string | null
  ambientImage?: string | null
  dayPhase?: StageDayPhase
  darken?: 'light' | 'medium' | 'deep'
  blurBackdrop?: boolean
  cameraMove?: StageCameraMove
  camera?: StageCamera | null
  /** Optional scene-space stage actors / standees that move, zoom, and tilt inside the stage camera rig. */
  children?: ReactNode
}) {
  const cleanBackdrop = typeof backdropImage === 'string' && backdropImage.trim() ? backdropImage.trim() : null
  const cleanAmbient = typeof ambientImage === 'string' && ambientImage.trim() ? ambientImage.trim() : null

  const veilOpacity =
    darken === 'light'
      ? 'from-bg/35 via-bg/55 to-bg/85'
      : darken === 'deep'
        ? 'from-bg/55 via-bg/72 to-bg/95'
        : 'from-bg/40 via-bg/62 to-bg/92'

  return (
    <div className={cn('absolute inset-0 overflow-hidden bg-bg', !children && 'pointer-events-none')}>
      <StageCameraRig camera={camera} legacyMove={cameraMove}>
        {/* Primary full-bleed painted scene artwork or ambient color echo */}
        {cleanBackdrop ? (
          <div
            className={cn(
              'pointer-events-none absolute inset-0 scale-[1.03] transition-opacity duration-500',
              blurBackdrop && 'blur-[5px] opacity-65'
            )}
          >
            <AssetMedia id={cleanBackdrop} className="h-full w-full object-cover" />
          </div>
        ) : cleanAmbient ? (
          /* Ambient color echo from the character portrait when no scene backdrop is set yet */
          <div className="pointer-events-none absolute inset-0 scale-125 opacity-35 blur-[36px] saturate-125">
            <AssetMedia id={cleanAmbient} className="h-full w-full object-cover" />
          </div>
        ) : null}

        {/* Time-of-day atmospheric light wash */}
        <div className="pointer-events-none absolute inset-0" style={{ background: PHASE_WASH[dayPhase] }} />

        {/* Warm hearth / stage rim light from bottom-left */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 60% 55% at 22% 85%, color-mix(in srgb, var(--color-accent) 14%, transparent), transparent 70%)'
          }}
        />

        {/* Cinematic depth gradient behind foreground standees so characters & prose stay crisp */}
        <div className={cn('pointer-events-none absolute inset-0 bg-gradient-to-b', veilOpacity)} />

        {/* Scene-space foreground standees / actors sharing the exact stage camera transform */}
        {children}
      </StageCameraRig>

      {/* Soft screen-space side vignette */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 95% 95% at 50% 45%, transparent 45%, color-mix(in srgb, var(--color-bg) 82%, transparent) 100%)'
        }}
      />
    </div>
  )
}

/**
 * Large, borderless illustrated character standee rising seamlessly from the stage floor.
 * Uses soft edge feathering so artwork melts directly into the scene without a boxed frame.
 */
export function CharacterStandee({
  image,
  name,
  fallen = false,
  flipX = false,
  flipY = false,
  crop,
  align = 'left',
  fallbackIcon,
  onArtAction,
  artActionLabel = 'Set Portrait',
  className,
  avatar,
  avatarPose
}: {
  /** Draw this live avatar instead of the flat picture; it carries its own picture, flips, crop, motion and mood colour. */
  avatar?: Avatar | null
  /** The mood / activity the live avatar shows. */
  avatarPose?: AvatarPose
  image?: string | null
  name: string
  fallen?: boolean
  flipX?: boolean
  flipY?: boolean
  crop?: CharacterPortraitCrop | null
  align?: 'left' | 'center'
  fallbackIcon?: ReactNode
  onArtAction?: (e: MouseEvent<HTMLButtonElement>) => void
  artActionLabel?: string
  className?: string
}) {
  const clean = typeof image === 'string' && image.trim() ? image.trim() : null
  const hasVisual = Boolean(avatar || clean)

  return (
    <div className={cn('group relative h-full w-full select-none overflow-hidden', className)}>
      {hasVisual ? (
        <div
          className={cn(
            'relative h-full w-full transition-all duration-500',
            fallen && 'grayscale brightness-75 contrast-110'
          )}
          style={{
            WebkitMaskImage:
              'linear-gradient(to bottom, black 0%, black 72%, transparent 100%), linear-gradient(to right, transparent 0%, black 10%, black 88%, transparent 100%)',
            WebkitMaskComposite: 'source-in',
            maskImage:
              'linear-gradient(to bottom, black 0%, black 72%, transparent 100%), linear-gradient(to right, transparent 0%, black 10%, black 88%, transparent 100%)',
            maskComposite: 'intersect'
          }}
        >
          {avatar ? (
            <div className="relative h-full w-full">
              <AvatarArt avatar={avatar} pose={avatarPose} />
            </div>
          ) : clean ? (
            <div
              className="h-full w-full"
              style={{
                transform: `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`
              }}
            >
              <div className="h-full w-full" style={portraitCropInnerStyle(crop)}>
                <AssetMedia
                  id={clean}
                  autoPlay
                  className={cn(
                    'h-full w-full object-cover object-top transition-transform duration-700',
                    align === 'center' ? 'object-center' : 'object-top'
                  )}
                />
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-3 pb-16">
          <div className="flex h-28 w-28 items-center justify-center rounded-full bg-gradient-to-b from-accent/15 to-transparent text-accent/60">
            {fallbackIcon ?? <UserRound className="h-14 w-14 stroke-[1.25]" />}
          </div>
          <span className="font-display text-[15px] italic text-dim/80">{name}</span>
          {onArtAction && (
            <button
              type="button"
              onClick={onArtAction}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-accent/18 px-3.5 py-1.5 text-[11px] font-semibold text-accent backdrop-blur-sm transition-colors hover:bg-accent hover:text-on-accent cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{artActionLabel}</span>
            </button>
          )}
        </div>
      )}

      {/* Subtle hover art switcher when portrait already exists */}
      {clean && onArtAction && (
        <button
          type="button"
          onClick={onArtAction}
          title={artActionLabel}
          className="pointer-events-auto absolute right-4 top-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-bg/65 px-2.5 py-1 text-[10.5px] font-medium text-dim opacity-0 backdrop-blur-md transition-all group-hover:opacity-100 hover:bg-bg/90 hover:text-accent cursor-pointer"
        >
          <Sparkles className="h-3 w-3" />
          <span>{artActionLabel}</span>
        </button>
      )}
    </div>
  )
}

/**
 * Open a sleek context menu letting the player either Generate a fresh AI illustration
 * or Pick an existing picture from Seven's library, then invoke `onPicked(assetId)`.
 */
export function openArtMenu(
  e: MouseEvent,
  options: {
    title: string
    prompt: string
    currentImage?: string | null
    onPicked: (assetId: string | null) => Promise<void> | void
  }
): void {
  e.preventDefault()
  e.stopPropagation()

  const items: MenuItem[] = [
    {
      label: `Generate ${options.title}…`,
      icon: <Sparkles className="h-3.5 w-3.5 text-accent" />,
      onSelect: () => {
        void generateImage({
          title: `Generate ${options.title}`,
          prompt: options.prompt
        }).then((asset) => {
          if (asset?.id) void options.onPicked(asset.id)
        })
      }
    },
    {
      label: 'Choose from Library…',
      icon: <ImagePlus className="h-3.5 w-3.5" />,
      onSelect: () => {
        void pickPicture(options.currentImage ?? null, { what: options.title.toLowerCase() }).then((choice) => {
          if (choice) void options.onPicked(choice.id)
        })
      }
    }
  ]

  openMenu(e, options.title, items)
}

/** Persist a new portrait image onto a World NPC. */
export async function persistNpcPortrait(
  world: string,
  sheetRef: string,
  npc: WorldNpc | null,
  assetId: string | null
): Promise<WorldNpc | null> {
  const ref = splitNpcRef(sheetRef)
  if (!ref) return null
  const targetWorld = ref.world || world
  try {
    const base = npc ?? (await engine('npcs.get', { id: ref.id, world: targetWorld, layer: 'play' }))
    if (!base) return null
    const next: WorldNpc = { ...base, image: assetId, updatedAt: Date.now() }
    const saved = await engine('npcs.save', {
      world: targetWorld,
      npc: next as unknown as Record<string, unknown>
    })
    toast.success(saved.title, assetId ? 'Updated character portrait' : 'Cleared character portrait')
    return saved
  } catch (err) {
    failed('Could not save character portrait')(err)
    return null
  }
}

/** Persist a painted Shop interior backdrop onto the merchant NPC's MerchantRole. */
export async function persistMerchantShopBackdrop(
  world: string,
  merchantSheet: string,
  npc: WorldNpc | null,
  assetId: string | null
): Promise<WorldNpc | null> {
  const ref = splitNpcRef(merchantSheet)
  if (!ref) return null
  const targetWorld = ref.world || world
  try {
    const base = npc ?? (await engine('npcs.get', { id: ref.id, world: targetWorld, layer: 'play' }))
    if (!base) return null
    const next: WorldNpc = {
      ...base,
      roles: {
        ...(base.roles ?? {}),
        merchant: {
          enabled: true,
          ...(base.roles?.merchant ?? {}),
          backdropImage: assetId ?? undefined
        }
      },
      updatedAt: Date.now()
    }
    const saved = await engine('npcs.save', {
      world: targetWorld,
      npc: next as unknown as Record<string, unknown>
    })
    toast.success(saved.title, assetId ? 'Updated shop backdrop' : 'Cleared shop backdrop')
    return saved
  } catch (err) {
    failed('Could not save shop backdrop')(err)
    return null
  }
}

/** Persist a painted scene backdrop onto a Place in the active world. */
export async function persistPlaceBackdrop(
  world: string,
  placeKey: string,
  assetId: string | null
): Promise<boolean> {
  try {
    await engine('worlds.put', {
      id: world,
      type: PLACE_TYPE_KEY,
      key: placeKey,
      entity: { Image: assetId ?? '' }
    })
    toast.success('Scene Backdrop', assetId ? 'Saved painted backdrop to this location' : 'Cleared location backdrop')
    return true
  } catch (err) {
    failed('Could not save place backdrop')(err)
    return false
  }
}

/** Persist artwork directly onto an Item template in the world's game catalog. */
export async function persistItemTemplateArt(itemId: string, assetId: string | null): Promise<boolean> {
  try {
    const existing = await engine('game.get', { type: ITEM_TEMPLATES, id: itemId })
    if (!existing) {
      toast.info('Item Art', 'This item does not have a saved catalog template yet.')
      return false
    }
    await engine('game.save', {
      type: ITEM_TEMPLATES,
      def: {
        ...existing,
        values: {
          ...existing.values,
          image: assetId ?? ''
        }
      },
      previousId: existing.id
    })
    toast.success(existing.name, assetId ? 'Updated item artwork' : 'Cleared item artwork')
    return true
  } catch (err) {
    failed('Could not update item artwork')(err)
    return false
  }
}
