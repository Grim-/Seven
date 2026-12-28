import { EventEmitter } from 'node:events'

class InstallEvents extends EventEmitter {
  changed(helper: string): void {
    this.emit('changed', helper)
    this.emit(`changed:${helper}`)
  }

  onHelper(helper: string, fn: () => void): void {
    this.on(`changed:${helper}`, fn)
  }
}

export const installEvents = new InstallEvents()
