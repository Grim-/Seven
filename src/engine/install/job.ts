import fs from 'node:fs'
import path from 'node:path'
import { errorReport } from '@shared/problems'
import { INSTALL_STAGE_LABEL, INSTALL_WORK_AREA, versionFolder, type InstallProgress } from '@shared/types'
import { countOn, MEGABYTES, megabytes, type WorkHandle } from '@shared/work'
import { fetchResumable, partOf, sha256Of } from '../net/resumable'
import { engineWork } from '../util/work'
import { helperOf } from './registry'
import { change, hasProgram, record, samePath } from './store'
import { choicesFor } from './releases'
import { addVersion, verifyVersion } from './versions'
import { installEvents } from './events'

export interface InstallInput {
  tag: string
  build: string
  root: string
}

/** The work of each install running, by helper. */
const running = new Map<string, string>()
const last = new Map<string, InstallProgress>()

export function jobOf(id: string): InstallProgress | null {
  return last.get(id) ?? null
}

/** Stops a helper's install at its next safe point, through its work (so every surface shows it stopped). */
export function cancelJob(id: string): void {
  const work = running.get(id)
  if (work) engineWork.cancel(work)
}

/**
 * Installs a release of a helper, reported as work on the helper (`INSTALL_WORK_AREA`: megabytes downloaded, its stage
 * the phase) that can be stopped; its stage and what it came to are its job (`jobOf`), told by `install.changed`. A
 * failure is thrown on to the caller, which routes it.
 */
export async function install(id: string, input: InstallInput): Promise<void> {
  if (running.has(id)) throw new Error(`${helperOf(id).title} is already being installed.`)
  const helper = helperOf(id)
  await engineWork.run(
    { label: `Installing ${helper.title} ${input.tag}`, area: INSTALL_WORK_AREA, unit: MEGABYTES, subject: id, cancellable: true },
    async (work) => {
      running.set(id, work.id)
      try {
        await installWith(id, input, work)
      } finally {
        running.delete(id)
        installEvents.changed(id)
      }
    },
    true
  )
}

async function installWith(id: string, input: InstallInput, work: WorkHandle): Promise<void> {
  const helper = helperOf(id)
  const signal = work.signal
  const job: InstallProgress = { helper: id, tag: input.tag, build: input.build, stage: 'resolve', error: null, version: null }
  const report = (patch: Partial<InstallProgress>) => {
    Object.assign(job, patch)
    last.set(id, { ...job })
    work.phase(INSTALL_STAGE_LABEL[job.stage])
    installEvents.changed(id)
  }
  report({})
  try {
    const choice = (await choicesFor(id, input.tag)).find((c) => c.build === input.build)
    if (!choice) throw new Error(`Release ${input.tag} has no ${input.build} build.`)
    if (choice.unavailable) throw new Error(choice.unavailable)
    const folder = path.join(input.root, versionFolder(input.tag, input.build))
    if (record(id).versions.some((v) => samePath(v.folder, folder)) && hasProgram(id, folder)) throw new Error(`${helper.title} ${input.tag} (${choice.label}) is already installed in ${folder}.`)
    change(id, (r) => {
      r.root = input.root
    })
    const downloads = path.join(input.root, '.downloads')
    const files: string[] = []
    let received = 0
    const downloaded = countOn(work)
    report({ stage: 'download' })
    work.total(megabytes(choice.size))
    for (const asset of choice.assets) {
      const file = path.join(downloads, asset.name)
      work.phase(`${INSTALL_STAGE_LABEL.download} ${asset.name}`)
      await fetchResumable(asset.url, file, {
        size: asset.size,
        what: asset.name,
        signal,
        onBytes: (n) => {
          received += n
          downloaded(megabytes(received), megabytes(choice.size))
        }
      })
      files.push(file)
    }
    // The rest can't count: its bar wanders.
    work.recount(null, null)
    report({ stage: 'checksum' })
    for (const [i, asset] of choice.assets.entries()) {
      if (!asset.sha256) continue
      if ((await sha256Of(files[i])) !== asset.sha256) {
        fs.rmSync(files[i], { force: true })
        throw new Error(`${asset.name} did not match the checksum the release published, so it was removed. Try again.`)
      }
    }
    report({ stage: 'unpack' })
    const staging = partOf(folder)
    fs.rmSync(staging, { recursive: true, force: true })
    try {
      const home = await helper.unpack(files, staging)
      fs.rmSync(folder, { recursive: true, force: true })
      fs.renameSync(home, folder)
    } finally {
      fs.rmSync(staging, { recursive: true, force: true })
    }
    for (const file of files) fs.rmSync(file, { force: true })
    const version = addVersion(id, { tag: input.tag, build: input.build, label: choice.label, folder, external: false, installedAt: Date.now(), checksum: choice.assets.every((a) => a.sha256) ? true : null }, path.basename(folder))
    report({ stage: 'verify', version: version.id })
    await verifyVersion(id, version.id)
    report({ stage: 'done' })
  } catch (err) {
    report({ stage: signal.aborted ? 'cancelled' : 'failed', error: signal.aborted ? null : errorReport(err).message })
    if (!signal.aborted) throw err
  }
}
