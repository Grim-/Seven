import { LogIn, LogOut } from 'lucide-react'
import { Bond } from '@shared/game/components'
import { engine } from '../../../lib/ipc'
import { inPlay } from './inPlay'
import { registerVerbRunner } from './registry'

const call = (host: string, bond: Bond, out: boolean): Promise<void> => inPlay(bond.title, (world) => engine('bonds.call', { world, host, bond: bond.uid, out }))

registerVerbRunner('manifest', Bond, {
  icon: LogOut,
  runHeld: ({ body }, bond) => call(body, bond, true)
})

registerVerbRunner('recall', Bond, {
  icon: LogIn,
  runHeld: ({ body }, bond) => call(body, bond, false)
})
