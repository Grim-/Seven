/**
 * Eats the next browser context-menu event (within a short window), so a right-click that cancels a tool doesn't
 * also open the menu of whatever sits underneath once the tool's layer is gone.
 */
export function swallowNextContextMenu(): void {
  let done = false
  const swallow = (ev: MouseEvent) => {
    if (done) return
    done = true
    ev.preventDefault()
    ev.stopPropagation()
    ev.stopImmediatePropagation()
    window.removeEventListener('contextmenu', swallow, true)
  }
  window.addEventListener('contextmenu', swallow, true)
  window.setTimeout(() => {
    if (done) return
    done = true
    window.removeEventListener('contextmenu', swallow, true)
  }, 400)
}
