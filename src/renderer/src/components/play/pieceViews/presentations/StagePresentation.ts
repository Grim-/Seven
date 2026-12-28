import type { OpenedPieceView, RegisteredPieceView } from '../registry'
import { registerViewPresentation, ViewPresentation } from '../ViewPresentation'

class StagePresentation extends ViewPresentation {
  readonly id = 'stage'

  canPresent(entry: RegisteredPieceView): boolean {
    return typeof entry.open === 'function'
  }

  present(opened: OpenedPieceView, entry: RegisteredPieceView): void {
    entry.open?.(opened)
  }
}

registerViewPresentation(new StagePresentation(), 'builtin')
