import type { ImageProgress } from '@shared/types'
import { countOn, type WorkHandle } from '@shared/work'

/** What an image job counts in. */
export const IMAGE_STEPS = 'steps'

/** What each stage sd-server names says, as a person would (sd-server's own stage names; one it adds later shows as it is). */
const SD_STAGE_LABEL: Readonly<Record<string, string>> = {
  submitting: 'Submitting the job',
  queued: 'Queued in sd-server',
  waiting: 'Waiting for the GPU',
  preparing: 'Preparing inputs',
  conditioning: 'Encoding the prompt',
  sampling: 'Sampling',
  vae_encode: 'VAE encode',
  vae_decode: 'Decoding the image',
  upscaling: 'Upscaling',
  encoding: 'Encoding the output'
}

/**
 * Reports sd-server's progress on an image job's `work`: each stage its phase, counting its steps afresh; the image as it
 * forms goes to `preview`.
 */
export function imageProgressOn(work: WorkHandle, preview: (url: string | null) => void): (progress: ImageProgress) => void {
  let stage: string | null = null
  let count = countOn(work)
  return (progress) => {
    if (progress.stage !== stage) {
      stage = progress.stage
      work.recount(IMAGE_STEPS, null)
      count = countOn(work)
    }
    const label = SD_STAGE_LABEL[progress.stage] ?? progress.stage
    work.phase(progress.detail ? `${label} (${progress.detail})` : label)
    if (progress.completed !== null && progress.total) count(progress.completed, progress.total)
    preview(progress.previewDataUrl ?? null)
  }
}
