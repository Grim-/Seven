import { CanvasTool, registerCanvasTool, unregisterCanvasToolsByOwner, type AnyCanvasTool } from '../../../components/canvasEditor/toolRegistry'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'canvasTools',
    offer: (ownerId) => ({ CanvasTool, registerCanvasTool: (tool: AnyCanvasTool) => registerCanvasTool(tool, ownerId) }),
    clear: (ownerId) => void unregisterCanvasToolsByOwner(ownerId)
  },
  'builtin'
)
