import { Map as MapIcon } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { ChatWorldMap, sceneWorld } from '../../../play/worldMap/ChatWorldMap'

sideTabRegistry.register(
  {
    id: 'worldMap',
    label: 'Map',
    icon: <MapIcon className="h-3.5 w-3.5" />,
    order: 50,
    visible: (ctx) => Boolean(sceneWorld(ctx.sessionId)),
    render: (ctx) => <ChatWorldMap sessionId={ctx.sessionId} />
  },
  'builtin'
)
