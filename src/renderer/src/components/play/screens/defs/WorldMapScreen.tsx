import { Map as MapIcon } from 'lucide-react'
import { WorldMap, usableDevice } from '@shared/game/components'
import { WorldMapPieceView } from '@shared/game/views'
import { WorldMapScreen } from '../../worldMap/WorldMapScreen'
import { useLiveMapSource } from '../../worldMap/useLiveMapSource'
import { useDiegeticViews } from '../../pieceViews'
import { fullScreenItem } from '../fullScreenItem'
import { usePlayWindows } from '../playWindowsStore'
import { registerGameScreen, type GameScreen, type ScreenProps } from '../registry'

/** The world map as a Play window, for the character it is opened for (and any placed map object they are consulting). */
function PlayWorldMap({ visitor }: ScreenProps) {
  const opened = useDiegeticViews((s) => s.activeByScreen[SCREEN.id])
  const placed =
    opened && opened.view instanceof WorldMapPieceView && opened.where.kind === 'object'
      ? { map: opened.where.mapId, id: opened.where.object.id }
      : null
  const source = useLiveMapSource(visitor, placed)
  const full = usePlayWindows((s) => s.layouts[SCREEN.id]?.snapped === 'full')
  return <WorldMapScreen source={source} actions={[fullScreenItem(SCREEN, full)]} keysOn={full} />
}

const SCREEN: GameScreen = {
  id: 'world_map',
  label: 'Map',
  key: 'n',
  fullScreenKey: { code: 'KeyN', shift: true, display: 'Shift+N' },
  icon: <MapIcon />,
  order: 55,
  defaultSize: { w: 640, h: 520 },
  when: (entity) => Boolean(usableDevice(entity, WorldMap)),
  Screen: PlayWorldMap
}

registerGameScreen(SCREEN)
