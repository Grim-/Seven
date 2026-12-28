import { Maximize2, Minimize2 } from 'lucide-react'
import type { MenuItem } from '../../ui'
import { keybindLabel } from '../../../store/keybinds'
import { togglePlayWindowFull } from './playWindowsStore'
import { gameScreenFullKey, type GameScreen } from './registry'

/** Opens a Play window full screen or puts it back, with its key when it has one. */
export function fullScreenItem(screen: GameScreen, full: boolean): MenuItem {
  return {
    label: full ? 'Leave full screen' : 'Full screen',
    icon: full ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />,
    hint: screen.fullScreenKey ? keybindLabel(gameScreenFullKey(screen.id)) : undefined,
    onSelect: () => togglePlayWindowFull(screen.id, screen.defaultSize)
  }
}
