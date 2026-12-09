import { useMemo, useState, type MouseEvent } from 'react'
import { CircleDot, Flag, Hourglass, Pause, Play, X } from 'lucide-react'
import type { StoryboardRunState } from '@shared/game/storyboards/run'
import { showName } from '@shared/ids'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { formatRelative } from '../../../lib/format'
import { ListRow, RowAction, StatusBadge, askConfirm, openMenu, type MenuItem } from '../../ui'
import { LauncherSection } from '../slateLauncher/LauncherSection'
import { useStoryboardRuns } from './useStoryboardRuns'
import { requestRunPause, useScreenRuns } from '../../play/storyboard/screenRuns'
import { resumeStoryboardRun } from './resumeRun'

function runActions(run: StoryboardRunState, onScreen: boolean): MenuItem[] {
  const ref = { id: run.id, saveId: run.saveId }
  const title = run.root.title || showName(run.storyboardId)
  return [
    onScreen
      ? {
          label: 'Pause',
          icon: <Pause />,
          onSelect: () => requestRunPause(run.id)
        }
      : {
          label: 'Resume',
          icon: <Play />,
          onSelect: () => resumeStoryboardRun(run)
        },
    {
      label: 'Finish here',
      icon: <Flag />,
      onSelect: () => void engine('storyboards.runs.finishHere', { run: ref }).catch(failed('Could not finish the storyboard'))
    },
    {
      label: 'Exit',
      icon: <X />,
      danger: true,
      onSelect: () =>
        askConfirm('Exit this storyboard?', `"${title}" stops where it is and its progress is dropped.`, 'Exit it', () =>
          engine('storyboards.runs.cancel', { run: ref }).then(() => undefined, failed('Could not cancel the storyboard'))
        )
    }
  ]
}

function where(run: StoryboardRunState): string {
  return [showName(run.world), run.saveId ? 'save' : run.sessionId ? 'chat' : null].filter(Boolean).join(' · ')
}

function RunDetail({ run }: { run: StoryboardRunState }) {
  const vars = Object.entries(run.vars)
  const node = run.nodeId ? run.board.nodes.find((n) => n.id === run.nodeId) : null
  return (
    <div className="flex flex-col gap-1.5 text-[11.5px] text-dim">
      {run.board.id !== run.root.id && <span>Inside {run.board.title || 'a sub-board'}</span>}
      {node && <span>At {node.title || node.kind}</span>}
      {vars.length > 0 && (
        <div className="grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-0.5 font-data text-[10.5px]">
          {vars.map(([k, v]) => (
            <div key={k} className="contents">
              <span className="text-faint">{k}</span>
              <span className="truncate text-ink/85">{JSON.stringify(v)}</span>
            </div>
          ))}
        </div>
      )}
      {run.chronicle.length > 0 && <p className="line-clamp-3 text-ink/80">{run.chronicle.at(-1)}</p>}
    </div>
  )
}

/** Every storyboard still going, in any save or chat: what it is, where it waits, and finish or cancel it. */
export function RunsPanel() {
  const runs = useStoryboardRuns()
  const [openId, setOpenId] = useState<string | null>(null)
  const queues = useScreenRuns((s) => s.queues)
  const onScreen = useMemo(() => new Set(Object.values(queues).flat()), [queues])

  return (
    <div className="flex w-[26rem] max-w-[calc(100vw-1.5rem)] flex-col gap-2 p-3">
      <LauncherSection title="Running storyboards" aside={<span className="font-data text-[10px] text-faint">{runs.length}</span>}>
        {runs.length === 0 ? (
          <p className="px-0.5 py-2 text-[12px] text-faint">No storyboards are running or waiting.</p>
        ) : (
          <div className="flex max-h-[60vh] flex-col overflow-y-auto">
            {runs.map((run) => {
              const actions = runActions(run, onScreen.has(run.id))
              const menu = (e: MouseEvent) => openMenu(e, run.root.title || 'Storyboard', actions)
              return (
                <ListRow
                  key={`${run.saveId ?? ''}:${run.id}`}
                  active={openId === run.id}
                  onClick={() => setOpenId(openId === run.id ? null : run.id)}
                  onMenu={menu}
                  icon={run.status === 'waiting' ? <Hourglass /> : <CircleDot />}
                  title={run.root.title || showName(run.storyboardId)}
                  subtitle={where(run)}
                  meta={formatRelative(run.updatedAt)}
                  actions={actions.map((a) => (
                    <RowAction key={a.label} title={a.label} icon={a.icon} danger={a.danger} onClick={() => a.onSelect?.()} />
                  ))}
                >
                  {openId === run.id && (
                    <div className="flex flex-col gap-1.5">
                      <StatusBadge tone={run.status === 'waiting' ? 'warn' : 'busy'} className="self-start">
                        {run.status === 'waiting' ? (run.agentRequestId ? 'Waiting on an agent' : 'Waiting on a choice') : 'Running'}
                      </StatusBadge>
                      <RunDetail run={run} />
                    </div>
                  )}
                </ListRow>
              )
            })}
          </div>
        )}
      </LauncherSection>
    </div>
  )
}
