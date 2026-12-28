import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import { Brain, Hand, RotateCcw, Sparkles, User, Zap } from 'lucide-react'
import { GameEntity, pieceName, type Component } from '@shared/game/core'
import { objectLayerFrom, type StoredMapObject } from '@shared/game/mapObjects'
import type { ObjectPreview } from '@shared/game/objectPreview'
import { objectLook, type ObjectStateRule } from '@shared/maps'
import { ANY_STATE, useKeyActions } from '../../store/keybinds'
import { failed } from '../../lib/notify'
import { engine } from '../../lib/ipc'
import { noteFailure } from '../../store/problems'
import { SheetSelect } from '../data/sheet/SheetSelect'
import { useGameCatalog } from '../game/useGameCatalog'
import { describeObject, ThingHoverCard } from '../play/describe'
import { offeredVerbs } from '../play/verbs'
import { MapPicture } from '../pictures/MapPicture'
import { openMenu, Popover, StageChip, StageChips, type MenuItem } from '../ui'

interface Props {
  object: StoredMapObject
  /** The look state the stage shows; null is the object's own look. */
  state: ObjectStateRule | null
  /** Opens the piece at this index of the object's pieces. */
  onPiece: (index: number) => void
  onExit: () => void
}

const ORIGIN = { x: 0, y: 0 }

/** Where a live piece sits in the object's own list: the nth of its type there. */
function pieceIndex(object: StoredMapObject, pieces: Component[], comp: Component): number {
  const nth = pieces.slice(0, pieces.indexOf(comp)).filter((c) => c.type === comp.type).length
  return (object.comps ?? []).flatMap((c, i) => (c.type === comp.type ? [i] : []))[nth] ?? -1
}

/**
 * The object as a player meets it, built with Play's own code: Play's hover card, Play's verb list, and a scratch copy
 * in the engine that its acts can be tried on without touching any world.
 */
export function ObjectPlayerView({ object, state, onPiece, onExit }: Props) {
  useKeyActions([{ id: 'mapObject.player', state: ANY_STATE, run: onExit }])
  const catalog = useGameCatalog()
  const [preview, setPreview] = useState<ObjectPreview | null>(null)
  const [actor, setActor] = useState<{ id: string | null; title: string | null }>({ id: null, title: null })
  const [hover, setHover] = useState(false)
  const fresh = JSON.stringify([object.comps ?? [], object.description, object.image])

  const start = () =>
    engine('objects.preview', {
      name: object.name,
      comps: object.comps ?? [],
      description: object.description,
      image: object.image
    })
      .then(setPreview)
      .catch(noteFailure('mapObjects', `Could not try out ${object.name}`))
  useEffect(() => void start(), [fresh, object.name])

  const previewEntity = useMemo(() => (preview && catalog ? GameEntity.fromRecord(preview.record, catalog) : null), [preview, catalog])
  const pieces = useMemo(() => previewEntity?.comps ?? [], [previewEntity])
  const layer = useMemo(() => objectLayerFrom(object, ORIGIN), [object])
  const look = objectLook(layer, state)
  const verbs = offeredVerbs(previewEntity ?? pieces, object.name)
  const dead = !verbs.length && !pieces.length

  const tryAct = (act: string) =>
    preview &&
    engine('objects.preview', {
      name: object.name,
      comps: object.comps ?? [],
      description: object.description,
      image: object.image,
      record: preview.record,
      verb: act,
      actorSheet: actor.id
    })
      .then(setPreview)
      .catch(failed(`Could not try ${act}`))

  const verbItems: MenuItem[] = verbs.length
    ? verbs.map(({ label, icon: Icon, comp }) => ({
        label,
        icon: <Icon className="h-4 w-4 text-accent" />,
        hint: comp ? pieceName(comp.type) : 'Object itself',
        onSelect: () => {
          if (comp) onPiece(pieceIndex(object, pieces, comp))
        }
      }))
    : pieces.length
      ? [{ label: `Interact with ${object.name}`, icon: <Sparkles className="h-4 w-4 text-accent" />, hint: 'Runs its pieces', onSelect: () => onPiece(0) }]
      : []
  const click = (e: MouseEvent) => {
    e.preventDefault()
    if (verbItems.length) openMenu(e, object.name, verbItems)
  }

  return (
    <div className="relative flex h-full min-h-0 w-full items-center justify-center p-10 [container-type:size]">
      {look.visible ? (
        <button
          type="button"
          onClick={click}
          onContextMenu={click}
          onPointerEnter={() => setHover(true)}
          onPointerLeave={() => setHover(false)}
          style={{ aspectRatio: `${object.size.w} / ${object.size.h}`, opacity: look.opacity, ['--grid-ratio' as string]: object.size.w / object.size.h }}
          title={dead ? 'Does nothing when clicked' : 'Click or right-click for what a player can do'}
          className="w-[min(100cqw,calc(100cqh*var(--grid-ratio)))]"
        >
          {look.image ? <MapPicture image={look.image} alt={object.name} className="h-full w-full object-contain" /> : <span className="font-label text-[10px] caps text-faint">No picture</span>}
        </button>
      ) : (
        <span className="font-label text-[11px] caps text-faint">Hidden in this state</span>
      )}
      <ThingHoverCard card={hover ? describeObject(layer, previewEntity ?? pieces) : null} />

      <StageChips className="absolute right-3 top-3 justify-end">
        {dead && <StageChip icon={<Hand />} label="Does nothing when clicked" danger title="No piece gives it a verb, so players can't use it" />}
        {preview?.whatYouAre && (
          <Popover side="bottom" align="end" className="w-96 p-3" trigger={<StageChip icon={<Brain />} label="Its mind" title="What its agent is told about itself" />}>
            <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap font-data text-[11px] leading-snug text-dim">{preview.whatYouAre}</pre>
          </Popover>
        )}
      </StageChips>

      {preview && preview.acts.length > 0 && (
        <StageChips className="absolute bottom-3 left-3 right-3 justify-start">
          <Popover side="top" align="start" className="w-72 p-2" trigger={<StageChip icon={<User />} label={actor.title ?? 'Someone'} title="Who tries its acts" />}>
            <SheetSelect value={actor.id} noneLabel="Someone" onChange={(id, title) => setActor({ id, title })} />
          </Popover>
          {preview.acts.map((act) => (
            <StageChip key={act.id} icon={<Zap />} label={act.label} disabled={!act.available} title={act.available ? `Try ${act.label} on a scratch copy` : `${act.label} can't be done now`} onClick={() => void tryAct(act.id)} />
          ))}
          {preview.tried && <StageChip label={preview.tried.message} danger={!preview.tried.ok} title="What trying it did" />}
          <StageChip icon={<RotateCcw />} title="Start again from a fresh copy" onClick={() => void start()} />
        </StageChips>
      )}
    </div>
  )
}
