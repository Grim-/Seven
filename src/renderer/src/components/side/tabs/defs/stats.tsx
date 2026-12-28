import { Gauge } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { StatsTab } from '../../StatsTab'

sideTabRegistry.register({ id: 'stats', label: 'Stats', icon: <Gauge className="h-3.5 w-3.5" />, order: 20, render: () => <StatsTab /> }, 'builtin')
