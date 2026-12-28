import { INSTALL_STAGE_LABEL, INSTALL_WORK_AREA, type InstallHelperState, type InstallProgress, type InstallStage } from '@shared/types'
import { ActionBar, AlertBox, SegmentBar, StatusBadge, type Tone } from '../../ui'
import { useLatestWork } from '../../work/useLatestWork'
import { itemProgress, workAmount } from '../../work/shownWork'
import { versionActions } from '../versionActions'

/** How each stage's badge looks. */
const STAGE_TONE: Record<InstallStage, { tone: Tone; finished?: boolean }> = {
  resolve: { tone: 'busy' },
  download: { tone: 'busy' },
  checksum: { tone: 'busy' },
  unpack: { tone: 'busy' },
  verify: { tone: 'busy' },
  done: { tone: 'ok', finished: true },
  failed: { tone: 'error' },
  cancelled: { tone: 'warn' }
}

/** An install as it runs: its stage, and from its work how far along it is (megabytes, the file it downloads); once it ends, what it came to. */
export function ProgressStep({ state, progress }: { state: InstallHelperState; progress: InstallProgress | null }) {
  const work = useLatestWork((item) => item.area === INSTALL_WORK_AREA && item.subject === state.id)
  if (!progress) return <span className="text-[12.5px] text-dim">Starting…</span>
  const stage = STAGE_TONE[progress.stage]
  const running = work?.state === 'running' ? work : null
  const version = progress.version ? (state.versions.find((v) => v.id === progress.version) ?? null) : null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <StatusBadge tone={stage.tone}>{INSTALL_STAGE_LABEL[progress.stage]}</StatusBadge>
        {running?.phase && <span className="truncate font-ui text-[12px] text-dim">{running.phase}</span>}
      </div>
      <SegmentBar value={running ? itemProgress(running) : stage.finished ? 1 : null} />
      {running && workAmount(running) && <span className="font-ui text-[11.5px] text-dim">{workAmount(running)}</span>}
      {progress.error && <AlertBox>{progress.error}</AlertBox>}
      {stage.finished && version && (
        <>
          {version.check?.ok ? <span className="text-[12.5px] text-ink/80">{version.label} passed its check. Make it active when you want to use it.</span> : <AlertBox>{version.check?.error ?? 'It did not pass its check.'}</AlertBox>}
          <ActionBar items={versionActions(state, version)} />
        </>
      )}
    </div>
  )
}
