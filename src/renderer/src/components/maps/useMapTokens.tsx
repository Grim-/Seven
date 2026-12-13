import type { Catalog } from '@shared/game/core'
import type { GameSave } from '@shared/game/save'
import { beingActions, mapBeings } from '../play/beingTokens'
import { Footprints, LogOut, Skull, UserPlus } from 'lucide-react'
import { showName } from '@shared/ids'
import type { Standing, TokenVisitor, WorldMapUse } from '@shared/maps'
import type { Point } from '@shared/shapes'
import type { WorldEntity } from '@shared/world'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { useLibraryData } from '../../lib/useLive'
import { tokenSourceUi, type TokenContext } from '../../registries/tokenSources'
import { bringHere } from '../play/bringHere'
import { closePlay, showPlay } from '../play/playStore'
import { openMenu, type MenuEvent, type MenuItem } from '../ui'
import { syncTokenLocation } from './placeActions'
import { SpawnTokenModal, type SpawnTab } from './SpawnTokenModal'
import { tokenPoint, type MapToken, type TokenHandlers } from './TokenLayer'

interface Options {
  gameSave?: GameSave | null
  catalog?: Catalog | null
  world: string
  use: WorldMapUse
  places: Record<string, WorldEntity>
  player: string | null
  editing: boolean
  inside?: string | null
  save: (use: WorldMapUse) => void
  onSelect?: (sheet: string) => void
  onWalk?: (target: Point) => void
  onApproach?: (target: Point, onReach: () => void) => void
}

const NONE: Standing = { at: { x: 0, y: 0 } }

export function useMapTokens({ world, gameSave, catalog, use, places, player, editing, inside, save, onSelect, onWalk, onApproach }: Options) {
  const ids = Object.keys(use.stand)
  const visitors = useLibraryData(() => (ids.length ? engine('places.tokens', { world, tokens: ids }) : Promise.resolve([] as TokenVisitor[])), `tokens.${ids.join(',')}`) ?? []
  const standingTokens: MapToken[] = visitors.filter((visitor) => visitor.token in use.stand).map((visitor) => ({ visitor, at: use.stand[visitor.token].at, interactionPoints: use.tokenInteractions?.[visitor.token] }))
  const tokens = gameSave ? [...standingTokens, ...mapBeings(gameSave, use.map, catalog ?? null)] : standingTokens
  const setStanding = (token: string, next: Standing | null) => {
    const { [token]: _old, ...rest } = use.stand
    save({ ...use, stand: next ? { ...rest, [token]: next } : rest })
  }
  const currentPlace = inside ?? (gameSave?.placeVisit?.map === use.map ? gameSave.placeVisit.place : null)
  const settle = (sheet: string, at: Point) => {
    void syncTokenLocation(sheet, world, use, at, currentPlace).catch(failed('Could not update character location'))
  }
  const context = (t: MapToken): TokenContext => ({
    token: t,
    tokens,
    world,
    use,
    inside: currentPlace,
    places,
    player,
    editing,
    standing: use.stand[t.visitor.token] ?? NONE,
    setStanding,
    approach: (cb, action) => (onApproach ? onApproach(tokenPoint(t, action), cb) : cb()),
    openMenu: (e) => open(t, e),
    onSelect
  })
  const items = (t: MapToken): MenuItem[] => [
    ...(onWalk && t.visitor.sheet !== player ? [{ label: 'Move here', icon: <Footprints className="h-4 w-4 text-secondary-ink" />, onSelect: () => onWalk(tokenPoint(t)) }] : []),
    ...beingActions(t, catalog ?? null).map(({ label, action, run, interaction }) => ({
      label, icon: <action.icon className="h-4 w-4" />, onSelect: () => context(t).approach(run, interaction ?? action.id)
    })),
    ...(tokenSourceUi(t.visitor.source)?.items(context(t)) ?? []),
    ...(editing ? [{ label: 'Take off this map', icon: <LogOut />, danger: true, onSelect: () => setStanding(t.visitor.token, null) }] : [])
  ]
  const open = (t: MapToken, e: MenuEvent) => openMenu(e, showName(t.visitor.name), items(t))
  const handlers: TokenHandlers = {
    mine: player,
    onPick: (t, e) => {
      const ui = tokenSourceUi(t.visitor.source)
      if (ui?.pick) ui.pick(context(t), e)
      else open(t, e)
    },
    onMenu: open,
    onMove: (token, at) => {
      const t = tokens.find((x) => x.visitor.token === token)
      if (t?.being) return
      setStanding(token, { at })
      if (t) {
        tokenSourceUi(t.visitor.source)?.moved?.(context(t), at)
        if (!editing && t.visitor.game) {
          void engine('game.onMove', { sheet: t.visitor.sheet || undefined, world, token: t.visitor.token, distance: 5 }).catch(
            failed('Could not run move triggers')
          )
        }
      }
    }
  }
  const placeSheet = (sheet: string, at: Point) => {
    closePlay()
    const place = () => {
      setStanding(sheet, { at })
      settle(sheet, at)
    }
    if (editing) return place()
    void bringHere(world, sheet)
      .then((ok) => ok && place())
      .catch(failed('Could not put them here'))
  }
  const spawner = (at: Point, start: SpawnTab, title: string) => () => showPlay(title, <SpawnTokenModal world={world} map={use.map} at={at} start={start} onPickSheet={(sheet) => placeSheet(sheet, at)} onClose={closePlay} />)
  const putHere = (at: Point): MenuItem => ({ label: 'Place character…', icon: <UserPlus />, onSelect: spawner(at, 'cast', 'Place character') })
  const spawnCreatureHere = (at: Point): MenuItem => ({ label: 'Spawn creature…', icon: <Skull className="h-4 w-4 text-alert" />, onSelect: spawner(at, 'bestiary', 'Spawn creature') })
  return { tokens, handlers, putHere, spawnCreatureHere, items }
}
