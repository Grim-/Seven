import { useCallback, useEffect, useState } from 'react'
import type { VoyageView } from '@shared/game/save'
import { engine, on } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'

export interface VoyageControls {
  view: VoyageView | null
  sail: (port: string) => Promise<void>
  advance: () => Promise<boolean>
  disembark: () => Promise<void>
}

export function useVoyage(world: string | null, mapId: string | null): VoyageControls {
  const [view, setView] = useState<VoyageView | null>(null)
  const refresh = useCallback(async () => {
    setView(world ? await engine('voyage.current', { world }) : null)
  }, [world])

  useEffect(() => {
    const reload = () => void refresh().catch(failed('Could not load voyage'))
    reload()
    return on('saves.changed', event => { if (event.world === world) reload() })
  }, [world, refresh, mapId])

  const vessel = view?.voyage.vessel ?? ''
  const title = view?.voyage.name ?? 'Voyage'

  const sail = useCallback(async (port: string) => {
    if (!world || !vessel) return
    await engine('voyage.sail', { world, vessel, port }).catch(failed(title))
    await refresh().catch(failed('Could not load voyage'))
  }, [world, vessel, title, refresh])

  const advance = useCallback(async () => {
    if (!world || !vessel) return false
    const step = await engine('voyage.advance', { world, vessel }).catch((err: unknown) => {
      failed(title)(err)
      return null
    })
    if (!step) return false
    setView(step.view)
    if (step.encounter) toast.error(title, step.encounter.title)
    return !step.paused
  }, [world, vessel, title])

  const disembark = useCallback(async () => {
    if (!world || !vessel) return
    await engine('voyage.disembark', { world, vessel }).catch(failed(title))
    await refresh().catch(failed('Could not load voyage'))
  }, [world, vessel, title, refresh])

  return { view, sail, advance, disembark }
}
