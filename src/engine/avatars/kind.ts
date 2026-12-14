import { avatarPreviewMedia, avatarRendererInfo, avatarRenderers, avatarTreatmentInfo, type Avatar, type TreatmentEntry } from '@shared/avatars'
import { settingFiles, type SettingValues } from '@shared/settingSpec'
import { MOODS, ACTIVITIES } from '@shared/moods'
import type { Kind } from '../library/kinds'
import { registerKind } from '../library/kindRegistry'
import { storePacking, type BundleFile, type BundleRead } from '../library/packing'
import { avatars } from './store'

const POSE_LABELS = new Map<string, string>([...MOODS.map((m) => [m.name, m.label] as const), ...ACTIVITIES.map((a) => [a.name, a.label] as const)])

function avatarLine(a: Avatar): string {
  const renderer = avatarRendererInfo(a.renderer)?.label ?? a.renderer
  const poses = Object.keys(a.poses).map((p) => POSE_LABELS.get(p) ?? p)
  return [a.description || `${renderer} avatar`, poses.length ? `own looks for ${poses.join(', ')}` : ''].filter(Boolean).join('; ')
}

function valuesText(values: SettingValues): string {
  return Object.entries(values)
    .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
    .join(', ')
}

function treatmentText(t: TreatmentEntry): string[] {
  const label = avatarTreatmentInfo(t.type)?.label ?? t.type
  return [`Treatment ${label} (${t.type}): ${valuesText(t.settings)}`, ...Object.entries(t.poses).map(([pose, values]) => `  Pose ${pose}: ${valuesText(values)}`)]
}

function avatarText(a: Avatar): string {
  const renderer = avatarRendererInfo(a.renderer)
  return [
    `# ${a.name}${a.builtin ? ' (built in, read only)' : ''}`,
    a.description,
    `Drawn by ${renderer?.label ?? a.renderer}: ${renderer?.description ?? ''}`,
    `Settings: ${valuesText(a.settings)}`,
    renderer?.poseSettings.length ? `Pose settings: ${renderer.poseSettings.join(', ')}` : '',
    ...Object.entries(a.poses).map(([pose, values]) => `Pose ${pose}: ${valuesText(values)}`),
    ...(a.treatments ?? []).flatMap(treatmentText)
  ]
    .filter(Boolean)
    .join('\n')
}

function readAvatarBundle(manifest: Record<string, unknown>, file: BundleFile): BundleRead {
  const info = avatarRendererInfo(typeof manifest.renderer === 'string' ? manifest.renderer : null)
  if (!info) throw new Error(`This avatar bundle needs "renderer" set to one of: ${avatarRenderers().map((r) => r.id).join(', ')}`)
  const missing = new Set<string>()
  const swap = (ref: string) => {
    const id = file(ref)
    if (!id) missing.add(ref)
    return id
  }
  const settings = settingFiles(info.settings, manifest.settings, swap)
  const rawPoses = manifest.poses && typeof manifest.poses === 'object' && !Array.isArray(manifest.poses) ? (manifest.poses as Record<string, unknown>) : {}
  const poses = Object.fromEntries(Object.entries(rawPoses).map(([pose, values]) => [pose, settingFiles(info.settings, values, swap)]))
  if (missing.size) throw new Error(`These files are named in the avatar bundle but aren't in it: ${[...missing].join(', ')}`)
  const name = typeof manifest.name === 'string' && manifest.name.trim() ? manifest.name.trim() : 'Avatar'
  const description = typeof manifest.description === 'string' ? manifest.description : ''
  return { title: name, value: { name, description, renderer: info.id, settings, poses, treatments: manifest.treatments } }
}

export const avatarKind: Kind = {
  ...storePacking({ find: (id) => avatars.find(id), names: () => avatars.list().map((a) => a.name), save: (x) => avatars.save(x), everywhere: (a) => Boolean(a.builtin), drop: ['builtin'] }),
  group: 'Tools',
  kind: 'avatar',
  image: (id) => avatarPreviewMedia(avatars.find(id)),
  rename: (id, name) => void avatars.save({ id, name }),
  remove: (id) => avatars.delete(id),
  label: 'Avatar',
  plural: 'Avatars',
  exportable: true,
  readBundle: readAvatarBundle,
  export(id) {
    const { id: _id, builtin: _b, createdBy: _c, ...rest } = avatars.get(id)
    return { title: avatars.get(id).name, markdown: avatarText(avatars.get(id)), json: rest }
  },
  icon: 'smile',
  description: 'how agents look: animated faces, glyphs and pictures that react to moods and what the agent is doing',
  parts: [],
  actions: ['create_avatar', 'change_avatar'],
  available: () => true,
  title: (id) => avatars.find(id)?.name ?? id,
  search(query, limit) {
    const q = query.toLowerCase()
    return avatars
      .list()
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.description.toLowerCase().includes(q))
      .slice(0, limit)
      .map((a) => ({ kind: 'avatar', id: a.id, title: a.name, at: a.updatedAt || undefined }))
  },
  line: (id) => {
    const a = avatars.find(id)
    return a ? avatarLine(a) : ''
  },
  card: (id) => avatarText(avatars.get(id)),
  resolve: (ref) => avatars.find(ref)?.id ?? null,
  full: (id) => avatarText(avatars.get(id))
}

registerKind(250, avatarKind)
