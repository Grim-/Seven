import { lazy, Suspense } from 'react'
import { Layers } from 'lucide-react'
import { sideTabRegistry } from '../../../../registries/side'
import { useTools } from '../../../../store/tools'

const ChatDecks = lazy(() => import('../../../cards/ChatDecks').then((m) => ({ default: m.ChatDecks })))

sideTabRegistry.register(
  {
    id: 'cards',
    label: 'Decks',
    icon: <Layers className="h-3.5 w-3.5" />,
    order: 40,
    always: true,
    visible: () => useTools.getState().list.some((m) => m.id === 'cards' && m.state === 'on'),
    render: () => (
      <Suspense fallback={null}>
        <ChatDecks />
      </Suspense>
    )
  },
  'builtin'
)
