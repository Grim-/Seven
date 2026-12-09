import { Crown } from 'lucide-react'
import { CommandTable } from '@shared/game/components'
import { usePlayMode } from '../state/playModeStore'
import { registerVerbRunner } from './registry'

registerVerbRunner('command', CommandTable, {
  icon: Crown,
  run: ({ object }, table) =>
    usePlayMode.getState().enterCommandTable({
      title: table.title || object.name,
      subtitle: table.subtitle || undefined,
      factionId: table.factionId || undefined,
      requiredRank: table.requiredRank,
      backdropImage: table.backdropImage || null,
      returnTo: 'explore'
    })
})
