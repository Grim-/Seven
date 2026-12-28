/** Human-readable description of the active sd-server chat swap mode. */
export function chatSwapNotice(rawMode: unknown): string | null {
  if (rawMode === 'keep') return null
  if (rawMode === 'unload-only') {
    return 'Low-RAM mode: Seven will unload your chat model before running sd-server and leave it unloaded afterward.'
  }
  return 'Low-RAM auto-swap: Seven will unload your chat model before starting sd-server, stop sd-server when finished, then reload your chat model.'
}
