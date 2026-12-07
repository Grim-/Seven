import { useEffect, useState } from 'react'
import { Film, RefreshCw } from 'lucide-react'
import type { UiRequestState } from '@shared/types'
import { engine } from '../../lib/ipc'
import type { KindScreenProps } from '../../registries/kinds'
import { StatusLine } from '../../registries/ui-requests'
import { checkConversions } from '../../store/conversions'
import { Button, EmptyState } from '../ui'
import { DecisionCardFrame } from './DecisionCardFrame'

interface LegacyRedirectSpec {
  domain: 'decisions-storyboards' | 'trigger-actions-storyboards'
  heading: string
  description: string
  toStoryboardId: (id: string) => string
}

const LEGACY_REDIRECTS: Record<string, LegacyRedirectSpec> = {
  story_decision: {
    domain: 'decisions-storyboards',
    heading: 'Merged into Storyboards',
    description:
      'Story Decisions now live in Storyboards. Run the one-time data converter to migrate legacy entries into Storyboard graphs.',
    toStoryboardId: (id) => (id.startsWith('sb_') ? id : `sb_${id}`)
  },
  story_action: {
    domain: 'decisions-storyboards',
    heading: 'Merged into Storyboards',
    description:
      'Story Actions now live in Storyboards. Run the one-time data converter to migrate legacy entries into Storyboard graphs.',
    toStoryboardId: (id) => (id.startsWith('sb_') ? id : `sb_${id}`)
  },
  trigger_action: {
    domain: 'trigger-actions-storyboards',
    heading: 'Merged into Storyboards',
    description:
      'Trigger Actions now live in Storyboards. Run the one-time data converter to migrate legacy triggerActions.json entries into Storyboards.',
    toStoryboardId: (id) => id
  }
}

/**
 * Redirects clicks on legacy `@story_decision:`, `@story_action:`, and `@trigger_action:` links
 * straight to their converted Storyboard, or invokes Seven's native one-time converter.
 */
export function LegacyStoryboardRedirectScreen({ kind, id, select }: KindScreenProps) {
  const spec = LEGACY_REDIRECTS[kind] ?? LEGACY_REDIRECTS.story_decision
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    let active = true
    if (!id || id === '__new') {
      checkConversions(spec.domain)
      select({ kind: 'storyboard', id: 'all' })
      return
    }
    const targetId = spec.toStoryboardId(id)
    void engine('storyboards.get', { world: '', id: targetId })
      .then((board) => {
        if (!active) return
        if (board) {
          select({ kind: 'storyboard', id: board.id })
          return
        }
        setChecking(false)
        checkConversions(spec.domain, true)
      })
      .catch(() => {
        if (!active) return
        setChecking(false)
        checkConversions(spec.domain, true)
      })
    return () => {
      active = false
    }
  }, [id, select, spec])

  if (checking) return null

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-6">
      <EmptyState title={spec.heading}>{spec.description}</EmptyState>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          icon={<RefreshCw />}
          onClick={() => checkConversions(spec.domain, true)}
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

const HISTORICAL_TAGS: Record<string, string> = {
  rolled: 'Rolled decision',
  opposed: 'Opposed check'
}

/**
 * Read-only summary renderer for historical retired `rolled` / `opposed` UI requests
 * stored in older chat transcripts so opening an old chat never crashes or renders blank.
 */
export function HistoricalDecisionCard({ ui }: { ui: UiRequestState }) {
  const props = ui.props as { question?: string } | undefined
  const ans = ui.answer as Record<string, unknown> | undefined
  const summary =
    typeof ans?.option === 'string'
      ? ans.option
      : typeof ans?.winner === 'string'
        ? `Winner: ${String((ans[ans.winner] as { name?: string } | undefined)?.name ?? ans.winner)}`
        : null
  return (
    <DecisionCardFrame
      tag={HISTORICAL_TAGS[ui.kind] ?? 'Decision'}
      note="archived"
      question={props?.question ?? 'Archived check'}
      status={<StatusLine ui={ui} />}
    >
      {summary ? (
        <span className="font-ui text-[12px] text-ink">{summary}</span>
      ) : (
        <span className="font-ui text-[12px] text-dim">Archived legacy check from an earlier chat.</span>
      )}
    </DecisionCardFrame>
  )
}
