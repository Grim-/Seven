import os from 'node:os'
import type { MachineFacts } from '@shared/types'
import { runText } from './util/run'
import { readMachine } from './install/machine'
import { settingsOf } from './install/store'
import { LLAMA_SERVER } from './install/helpers/llamaServer'
import { benchExe, serverBuild, serverDevices } from './model/server/install'

let cached: MachineFacts | null = null

function cpuFacts(): MachineFacts['cpu'] {
  const cpus = os.cpus()
  return {
    model: cpus[0]?.model?.trim() ?? null,
    cores: cpus.length,
    speedMhz: cpus[0]?.speed ?? null,
    arch: os.arch(),
    platform: `${os.platform()} ${os.release()}`
  }
}

/**
 * nvidia-smi is the only thing that names the GPUs and their memory. It is absent on a machine with no
 * NVIDIA driver, which is not an error: the build's own --list-devices text is kept beside these facts so a
 * card Seven cannot name is still visible.
 */
async function gpuFacts(): Promise<MachineFacts['gpus']> {
  const text = await runText('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'])
  if (text === null) return null
  const gpus = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const at = line.lastIndexOf(',')
      const name = (at === -1 ? line : line.slice(0, at)).trim()
      const mb = at === -1 ? NaN : Number(line.slice(at + 1).trim())
      return { name, memoryBytes: Number.isFinite(mb) && mb > 0 ? mb * 1024 * 1024 : null }
    })
    .filter((g) => g.name.length > 0)
  return gpus.length ? gpus : null
}

/**
 * Everything stable about this machine and the active llama-server install, in one place. Read once and
 * kept, because nvidia-smi costs a process spawn: it changes only when the driver or the install changes,
 * so the window asks for a refresh when it wants one. The live meters stay in `system.stats`.
 */
export async function machineFacts(refresh = false): Promise<MachineFacts> {
  if (cached && !refresh) return cached
  const settings = settingsOf(LLAMA_SERVER)
  const [gpus, machine] = await Promise.all([gpuFacts(), readMachine(settings, LLAMA_SERVER).catch(() => null)])
  cached = {
    cpu: cpuFacts(),
    ramTotal: os.totalmem(),
    gpus,
    cuda: machine?.cuda ?? null,
    computeCaps: machine?.computeCaps ?? [],
    vulkan: machine?.vulkan ?? false,
    build: serverBuild(),
    devices: serverDevices(),
    benchProgram: benchExe(),
    readAt: Date.now()
  }
  return cached
}

/** Called when an install changes, so the next read picks up the new build. */
export function forgetMachineFacts(): void {
  cached = null
}
