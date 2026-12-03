import fs from 'node:fs'
import { t } from '@shared/lang'
import { type ToolContext, type ToolError } from '../../engine/tools/types'
import { closestIds, toolFail } from '../../engine/tools/reply'
import { outputFile } from '../../engine/tools/budget'
import { readText } from '../../engine/util/fs'

function savedIds(dir: string | undefined): string[] {
  if (!dir) return []
  try {
    return fs
      .readdirSync(dir)
      .filter((n) => /^t_[a-z0-9]+\.txt$/i.test(n))
      .map((n) => n.slice(0, -4))
  } catch {
    return []
  }
}

export function isSavedId(ref: string): boolean {
  return /^t_[a-z0-9]+$/i.test(ref.trim())
}

function missing(id: string, dir: string | undefined): ToolError {
  const ids = savedIds(dir)
  return toolFail({
    error: t('tool.core.result.not_found', { id }),
    closest: closestIds(id, ids),
    valid: ids.slice(-10),
    fix: ids.length ? t('tool.core.result.fix_valid') : t('tool.core.result.fix_none')
  })
}

export function savedText(id: string, ctx: ToolContext): string {
  if (!ctx.budget) throw missing(id, undefined)
  const file = outputFile(ctx.budget.dir, id)
  if (!fs.existsSync(file)) throw missing(id, ctx.budget.dir)
  return readText(file)
}
