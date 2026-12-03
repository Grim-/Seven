import { NEW_SLIDESHOW, type Slideshow, type SlideshowData } from '@shared/slideshow'
import { linkFor } from '@shared/text'
import { t } from '@shared/lang'
import { str, type ToolDef } from '../../engine/tools/types'
import { closestIds, toolFail, toolOk } from '../../engine/tools/reply'
import { resolveFile } from '../../engine/library/files'
import { createSlideshow, findSlideshow, getSlideshow, saveSlideshow, slideshowIds } from '../../engine/library/slideshows'

function pictureIds(value: unknown, field: string): string[] {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) {
    throw toolFail({
      error: t('tool.error.invalid_type', { param: field, expected: t('tool.core.slideshow.pictures_type') }),
      fix: t('tool.core.slideshow.pictures_fix')
    })
  }
  const problems: string[] = []
  const ids: string[] = []
  for (const raw of value) {
    try {
      ids.push(resolveFile(String(raw), ['image'], 'an image file').id)
    } catch (err) {
      problems.push(err instanceof Error ? err.message : String(err))
    }
  }
  if (problems.length) {
    throw toolFail({
      error: problems.join('; '),
      fix: t('tool.core.slideshow.pictures_fix')
    })
  }
  return ids
}

function settings(params: Record<string, unknown>, base: SlideshowData): SlideshowData {
  const next = { ...base }
  if (params.seconds !== undefined && params.seconds !== null) {
    if (typeof params.seconds !== 'number' || !Number.isFinite(params.seconds) || !(params.seconds > 0)) {
      throw toolFail({
        error: t('tool.core.slideshow.seconds_invalid'),
        fix: t('tool.core.slideshow.seconds_fix')
      })
    }
    next.seconds = params.seconds
  }
  if (typeof params.shuffle === 'boolean') next.shuffle = params.shuffle
  if (params.fit === 'whole' || params.fit === 'fill') next.fit = params.fit === 'fill' ? 'cover' : 'contain'
  if (typeof params.captions === 'boolean') next.captions = params.captions
  return next
}

function summary(s: Slideshow, verb: string, added = 0, removed = 0) {
  const parts = [added ? `${added} added` : '', removed ? `${removed} removed` : ''].filter(Boolean)
  const change = parts.length ? ` (${parts.join(', ')})` : ''
  return toolOk({
    ok: t('tool.core.slideshow.ok', {
      verb,
      id: s.id,
      link: linkFor('slideshow', s.id),
      count: s.pictures.length,
      seconds: s.seconds,
      order: s.shuffle ? 'shuffled' : 'in order',
      change
    })
  })
}

const SETTINGS = {
  seconds: { type: ['number', 'null'], description: 'Seconds per picture (> 0); null keeps default or current' },
  shuffle: { type: ['boolean', 'null'], description: 'true plays in random order; null keeps default or current' },
  fit: { enum: ['whole', 'fill', null], description: 'whole fits entire image; fill crops to frame; null keeps default or current' },
  captions: { type: ['boolean', 'null'], description: 'true shows picture names; null keeps default or current' }
} as const

const addSlideshow: ToolDef = {
  name: 'add_slideshow',
  group: 'core',
  category: 'Display & Media',
  needsWorkspace: false,
  intent: 'Create a new image slideshow from existing library pictures.',
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Slideshow name' },
      pictures: { type: 'array', items: { type: 'string' }, description: 'Image file ids or @file:<id> links' },
      ...SETTINGS
    },
    required: ['name', 'pictures']
  },
  async execute(params) {
    const name = str(params, 'name').trim()
    if (findSlideshow(name)) {
      throw toolFail({
        error: t('tool.error.already_exists', { what: 'slideshow', id: name }),
        fix: t('tool.core.slideshow.exists_fix', { name })
      })
    }
    const pictures = pictureIds(params.pictures, 'pictures')
    return summary(createSlideshow(name, settings(params, { ...NEW_SLIDESHOW, pictures })), 'created', pictures.length)
  }
}

const updateSlideshow: ToolDef = {
  name: 'update_slideshow',
  group: 'core',
  category: 'Display & Media',
  needsWorkspace: false,
  intent: 'Add, remove, reorder pictures, or change playback settings on an existing slideshow.',
  params: {
    type: 'object',
    properties: {
      slideshow: { type: 'string', description: 'Existing slideshow name or id' },
      add: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Image file ids or @file:<id> links to append; null leaves unchanged' },
      remove: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Image file ids or @file:<id> links to remove; null leaves unchanged' },
      order: { oneOf: [{ type: 'null' }, { type: 'array', items: { type: 'string' } }], description: 'Full replacement list of image refs in desired order; null keeps current order' },
      ...SETTINGS
    },
    required: ['slideshow']
  },
  async execute(params) {
    const ref = str(params, 'slideshow').trim()
    const id = findSlideshow(ref)
    if (!id) {
      const existing = slideshowIds().map((s) => s.title)
      throw toolFail({
        error: t('tool.error.not_found', { what: 'slideshow', query: ref }),
        closest: closestIds(ref, existing),
        valid: existing,
        fix: t('tool.core.slideshow.missing_fix')
      })
    }
    const current = getSlideshow(id)
    const order = pictureIds(params.order, 'order')
    const add = pictureIds(params.add, 'add')
    const remove = new Set(pictureIds(params.remove, 'remove'))
    const missing = [...remove].filter((p) => !current.pictures.includes(p))
    if (missing.length) {
      throw toolFail({
        error: t('tool.core.slideshow.remove_missing', { name: current.title, missing: missing.join(', ') }),
        valid: current.pictures,
        fix: t('tool.core.slideshow.remove_missing_fix', { id: current.id })
      })
    }
    const base = order.length ? order : current.pictures
    const pictures = [...base.filter((p) => !remove.has(p)), ...add.filter((p) => !base.includes(p))]
    return summary(saveSlideshow(id, settings(params, { ...current, pictures })), 'updated', add.length, remove.size)
  }
}

export const SLIDESHOW_TOOLS: ToolDef[] = [addSlideshow, updateSlideshow]
