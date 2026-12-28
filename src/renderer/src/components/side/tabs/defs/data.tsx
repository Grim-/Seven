import { Database } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { DataTab } from '../../DataTab'

sideTabRegistry.register({ id: 'data', label: 'Data', icon: <Database className="h-3.5 w-3.5" />, order: 5, render: () => <DataTab /> }, 'builtin')
