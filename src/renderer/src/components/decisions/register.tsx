import { useEffect, useState } from 'react'
import { Film, RefreshCw } from 'lucide-react'
import { registerKindUi, type KindScreenProps } from '../../registries/kinds'
import { registerUiRequest } from '../../registries/ui-requests'
import { engine } from '../../lib/ipc'
import { checkConversions } from '../../store/conversions'
import { Button, EmptyState } from '../ui'
import { DecideCard } from './DecideCard'
import { RolledCard } from './RolledCard'
import { OpposedCard } from './OpposedCard'

/**
 * Legacy `@story_decision` and `@story_action` entries are unified into Storyboards.
 * Opening an old link redirects straight to its converted Storyboard (`sb_<id>`), or
 * opens Seven's built-in one-time converter if legacy files have not been converted yet.
 */
function LegacyStoryboardRedirectScreen({ id, select }: KindScreenProps) {
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let active = true
    if (!id || id === '__new') {
      checkConversions('decisions-storyboards')
      select({ kind: 'storyboard', id: 'all' })
      return
    }
    const targetId = id.startsWith('sb_') ? id : `sb_${id}`
    void engine('storyboards.get', { world: '', id: targetId })
      .then((board) => {
        if (!active) return
        if (board) {
          select({ kind: 'storyboard', id: board.id })
          return
        }
        setChecking(false)
        checkConversions('decisions-storyboards', true)
      })
      .catch(() => {
        if (!active) return
        setChecking(false)
        checkConversions('decisions-storyboards', true)
      })
    return () => {
      active = false
    }
  }, [id, select])

  if (checking) return null

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6">
      <EmptyState title="Merged into Storyboards">
        Story Decisions and Story Actions now live in Storyboards. Run the one-time data converter to migrate your legacy entries into Storyboard graphs.
      </EmptyState>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          icon={<RefreshCw />}
          onClick={() => checkConversions('decisions-storyboards', true)}
        >
          Convert Legacy Entries
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={<Film />}
          onClick={() => select({ kind: 'storyboard', id: 'all' })}
        >
          Open Storyboards
        </Button>
      </div>
    </div>
  )
}

export function registerDecisions(): void {
  registerKindUi('story_decision', {
    railUnder: { kind: 'storyboard', count: false },
    whole: true,
    present: { Screen: LegacyStoryboardRedirectScreen }
  })
  registerKindUi('story_action', {
    railUnder: { kind: 'storyboard', count: false },
    whole: true,
    present: { Screen: LegacyStoryboardRedirectScreen }
  })
  registerUiRequest('decide', DecideCard)
  registerUiRequest('rolled', RolledCard)
  registerUiRequest('opposed', OpposedCard)
}
