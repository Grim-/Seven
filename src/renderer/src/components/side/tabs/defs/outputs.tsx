import { Inbox } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { PanelItems } from '../../PanelItems'

sideTabRegistry.register(
  {
    id: 'outputs',
    label: 'Outputs',
    icon: <Inbox className="h-3.5 w-3.5" />,
    order: 10,
    render: () => <PanelItems tab="outputs" empty="Things agents put in the side panel for this chat show here." />
  },
  'builtin'
)
