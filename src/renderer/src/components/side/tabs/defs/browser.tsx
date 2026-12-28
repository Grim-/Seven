import { Globe } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { BrowserTab, webOn } from '../../BrowserTab'

sideTabRegistry.register(
  { id: 'browser', label: 'Browser', icon: <Globe className="h-3.5 w-3.5" />, order: 40, visible: webOn, render: () => <BrowserTab /> },
  'builtin'
)
