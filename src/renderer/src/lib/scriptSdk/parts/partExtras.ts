import type { ComponentType } from 'react'
import { partExtraRegistry, registerPartExtra, type PartExtraProps } from '../../../components/game/parts/partExtras'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'partExtras',
    offer: (ownerId) => ({
      registerPartExtra: (type: string, Component: ComponentType<PartExtraProps>) => registerPartExtra(type, Component, ownerId)
    }),
    clear: (ownerId) => void partExtraRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)
