/** Every Play window registers itself from one file of `defs/`. */
import.meta.glob('./defs/*.tsx', { eager: true })

export { registerGameScreen, gameScreens, gameScreen, useGameScreens, type GameScreen, type ScreenProps, type GameAct } from './registry'
export { GameScreens, GameMenu } from './GameScreens'
export { usePlayWindows } from './playWindowsStore'
