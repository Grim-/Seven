import { toast } from '../../../../store/toasts'
import { gameScreen } from '../../screens/registry'
import { usePlayWindows } from '../../screens/playWindowsStore'
import { useDiegeticViews } from '../diegeticViewStore'
import type { OpenedPieceView, RegisteredPieceView } from '../registry'
import { registerViewPresentation, ViewPresentation } from '../ViewPresentation'

class WindowPresentation extends ViewPresentation {
  readonly id = 'window'

  canPresent(entry: RegisteredPieceView): boolean {
    return Boolean(entry.screenId)
  }

  present(opened: OpenedPieceView, entry: RegisteredPieceView): void {
    const screenId = entry.screenId
    const screen = screenId ? gameScreen(screenId) : null
    if (!screenId || !screen) {
      toast.info(opened.hostName, `Window "${screenId ?? entry.id}" is not registered on this surface.`)
      return
    }
    useDiegeticViews.getState().openForScreen(screenId, opened)
    usePlayWindows.getState().openWindow(screenId, entry.defaultSize ?? screen.defaultSize)
  }
}

registerViewPresentation(new WindowPresentation(), 'builtin')
