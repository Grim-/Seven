/**
 * Unit tests for chat session state helpers & stale-snapshot load guard:
 * `npx tsx --tsconfig tsconfig.node.json scripts/test-sessions-store.ts`
 */
import type { ChatPart, ToolPart } from '../src/shared/types'
import { appendText, createSessionGuard, upsertPart } from '../src/renderer/src/store/sessionStateHelpers'

let failed = 0
const out = (line: string) => process.stdout.write(`${line}\n`)
const check = (name: string, ok: boolean, got?: unknown) => {
  if (!ok) failed++
  out(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (got ${JSON.stringify(got)})`}`)
}

// 1. Stale load() is rejected if a live turn / delta / tool part arrived while in flight
{
  const guard = createSessionGuard()
  const reqRev = guard.beginLoad('s_1')
  check('beginLoad returns initial rev 0', reqRev === 0, reqRev)
  check('load is current before any live event', guard.isCurrent('s_1', reqRev!))

  // Live event (turn.start / onDelta / onPart) bumps revision
  guard.bump('s_1')
  check('stale load is rejected after live event', !guard.isCurrent('s_1', reqRev!))
}

// 2. Forced reload (context.compacted / session.rewritten) supersedes older in-flight load
{
  const guard = createSessionGuard()
  const oldReq = guard.beginLoad('s_2')!
  const forcedReq = guard.beginLoad('s_2', true)!
  check('forced load supersedes older load', !guard.isCurrent('s_2', oldReq) && guard.isCurrent('s_2', forcedReq))

  // If a live turn starts AFTER forced reload started, forced reload also yields cleanly
  guard.bump('s_2')
  check('live turn supersedes forced reload in flight', !guard.isCurrent('s_2', forcedReq))
}

// 3. Newly created session protection against transient sessions.changed
{
  const guard = createSessionGuard()
  guard.markCreated('s_new', true)
  check('newly created session is protected before list ack', guard.isNewlyCreated('s_new'))
  check('first non-forced load is skipped for fresh ensureSession', guard.beginLoad('s_new') === null)
  check('forced load still runs on fresh session', guard.beginLoad('s_new', true) !== null)
  guard.ackList(['s_new'])
  check('session is no longer marked newlyCreated once present in list', !guard.isNewlyCreated('s_new'))
}

// 4. appendText & upsertPart preserve ordering and update tool parts in place
{
  let parts: ChatPart[] = []
  parts = appendText(parts, 'text', 'Hello ')
  parts = appendText(parts, 'text', 'world')
  check('appendText coalesces adjacent text deltas', parts.length === 1 && parts[0].type === 'text' && parts[0].text === 'Hello world', parts)

  const toolRunning: ToolPart = { type: 'tool', id: 't_1', name: 'read_file', args: { path: 'a.ts' }, status: 'running', startedAt: 1 }
  parts = upsertPart(parts, toolRunning)
  const toolDone: ToolPart = { ...toolRunning, status: 'done', result: 'ok' }
  parts = upsertPart(parts, toolDone)
  check('upsertPart updates existing tool part in place', parts.length === 2 && parts[1].type === 'tool' && parts[1].status === 'done', parts)
}

out(`\n${failed === 0 ? 'ALL PASSED' : `${failed} FAILED`}`)
if (failed > 0) process.exit(1)
