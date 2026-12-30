import { useRef, useState } from 'react'
import { Layers } from 'lucide-react'
import { showName } from '@shared/ids'
import { cn } from '../../lib/cn'
import { useScreenSlates } from '../../store/screenSlates'
import { KindExplorer } from '../library/KindExplorer'
import { FLOAT_PANEL, FloatLayer, Modal } from '../ui'
import { SlateLauncher } from './slateLauncher/SlateLauncher'

/**
 * The slate button in the taskbar: opens the slate launcher, where the slates you have are managed
 * and anything can be opened as a new one.
 */
export function SlatesButton() {
  const slates = useScreenSlates((s) => s.slates)
  const [open, setOpen] = useState(false)
  const [picking, setPicking] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const showing = slates.filter((s) => s.open).length

  return (
    <div ref={box} className="relative flex items-stretch">
      <button
        type="button"
        title={slates.length ? `${slates.length} slate${slates.length === 1 ? '' : 's'}, ${showing} on screen` : 'Keep something on top'}
        onClick={() => setOpen(!open)}
        className={cn(
          'relative flex h-full w-11 items-center justify-center transition-colors cursor-pointer',
          open || showing ? 'text-accent' : 'text-dim hover:text-accent'
        )}
      >
        <Layers className="h-4 w-4" />
        {showing > 0 && (
          <span className="absolute right-1.5 top-1.5 min-w-3 border border-accent/60 bg-accent/20 px-0.5 font-data text-[8.5px] leading-[11px] text-accent">
            {showing}
          </span>
        )}
      </button>
      {open && (
        // Portalled to the top layer: inside the taskbar it would share the taskbar's stacking
        // context and sit behind the very slates it lists.
        <FloatLayer
          anchor={box}
          keepOnScroll
          onClose={() => setOpen(false)}
          side="top"
          align="end"
          className={cn(FLOAT_PANEL, 'overflow-hidden')}
        >
          <SlateLauncher
            onPickLibrary={() => {
              setOpen(false)
              setPicking(true)
            }}
            onDone={() => setOpen(false)}
          />
        </FloatLayer>
      )}
      <Modal open={picking} title="Keep on top" onClose={() => setPicking(false)} glass wide>
        <KindExplorer
          id="slatePick"
          onClose={() => setPicking(false)}
          onPick={(kind, id) => {
            useScreenSlates.getState().add({ kind: 'entry', ref: `@${kind}:${id}`, part: '' }, showName(id))
            setPicking(false)
          }}
        />
      </Modal>
    </div>
  )
}
