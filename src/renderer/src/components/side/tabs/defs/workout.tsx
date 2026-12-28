import { Dumbbell } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { useTools } from '../../../../store/tools'
import { WorkoutPanel } from '../../../workout/Workout'

sideTabRegistry.register(
  {
    id: 'workout',
    label: 'Workout',
    icon: <Dumbbell className="h-3.5 w-3.5" />,
    order: 30,
    visible: () => useTools.getState().list.some((m) => m.id === 'workout' && m.state === 'on'),
    render: () => <WorkoutPanel compact />
  },
  'builtin'
)
