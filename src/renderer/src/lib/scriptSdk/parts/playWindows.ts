import { registerGameScreen, unregisterGameScreensOf, type GameScreen } from '../../../components/play/screens/registry'
import { scriptSdkParts } from '../scriptSdkParts'

/** Play windows (Character, Inventory, Map…): a module's own window with its key. */
scriptSdkParts.register(
  {
    id: 'playWindows',
    offer: (ownerId) => ({ registerGameScreen: (screen: GameScreen) => registerGameScreen(screen, ownerId) }),
    clear: (ownerId) => unregisterGameScreensOf(ownerId)
  },
  'builtin'
)
