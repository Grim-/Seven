import { useCallback, useEffect, useMemo } from 'react'
import { interpolateStoryVars, type StorySelectOption } from '@shared/game/storyboards'
import { entryLink } from '../../../../../store/data'
import { useKindEntries } from '../../../../../views/data/useKindEntries'
import { useEntryPreview } from '../../../../entries/entryPreview'
import { AssetMedia } from '../../../../pictures/AssetMedia'
import { registerStoryNode } from '../../registry'
import { StageShell } from '../../StageShell'
import { useStagePropHandler } from '../../StagePropsLayer'
import type { StageProps } from '../../types'

/** Pick Gallery: pick one illustrated card; the engine writes what it sends into the node's variable as the run continues. */
function OptionSelectStage(stageProps: StageProps) {
  const { node, engine: vm, mergedFlags, dayPhase, activeMoodScope, activeWeather } = stageProps
  const onInteractProp = useStagePropHandler(stageProps)
  const options = node.data.selectOptions ?? []
  const heading = interpolateStoryVars(node.data.pickerHeading || node.title, mergedFlags)
  const prose = interpolateStoryVars(node.data.text ?? '', mergedFlags)

  const pick = useCallback(
    (o: StorySelectOption) => {
      const label = interpolateStoryVars(o.label, mergedFlags)
      const sent = interpolateStoryVars(o.value?.trim() || o.label, mergedFlags).trim()
      for (const ref of sent.match(/@[a-z_]+:[A-Za-z0-9_./-]+/gi) ?? []) vm.addEntityRef(ref)
      vm.recordBeat(`**${heading}:** ${label}${sent && sent !== label ? ` (${sent})` : ''}`)
      vm.advanceFromStage(node, `pick:${o.id}`)
    },
    [vm, node, heading, mergedFlags]
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
      const n = Number(e.key)
      if (Number.isInteger(n) && n >= 1 && n <= options.length) {
        e.preventDefault()
        pick(options[n - 1])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [options, pick])

  return (
    <StageShell
      node={node}
      dayPhase={dayPhase}
      activeMoodScope={activeMoodScope}
      activeWeather={activeWeather}
      flags={mergedFlags}
      onInteractProp={onInteractProp}
      className="relative flex h-full w-full flex-col items-center justify-center gap-5 overflow-hidden bg-bg p-6 select-none"
    >
      <div className="relative z-10 flex max-w-3xl flex-col items-center gap-1 text-center">
        <h2 className="font-display text-[26px] font-bold text-ink drop-shadow">{heading}</h2>
        {prose && <p className="font-serif text-[14.5px] leading-relaxed text-dim">{prose}</p>}
      </div>
      <div className="relative z-10 flex max-h-[70vh] max-w-5xl flex-wrap justify-center gap-4 overflow-y-auto p-2">
        {options.map((o, idx) => {
          const label = interpolateStoryVars(o.label, mergedFlags)
          const desc = interpolateStoryVars(o.description ?? '', mergedFlags)
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => pick(o)}
              className="shell-slate group flex w-[176px] flex-col overflow-hidden border-t-2 border-t-accent/60 text-left shadow-xl transition-transform hover:-translate-y-1 hover:border-t-accent cursor-pointer"
            >
              <div className="h-[176px] w-[176px] overflow-hidden tone-well-60">
                {o.image ? (
                  <AssetMedia id={o.image} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center font-display text-[40px] font-bold text-faint">{label.slice(0, 1)}</div>
                )}
              </div>
              <div className="flex flex-col gap-0.5 px-3 py-2">
                <span className="flex items-center justify-between gap-2 font-display text-[14px] font-bold text-ink group-hover:text-accent">
                  <span className="truncate">{label}</span>
                  <span className="font-data text-[10px] text-faint">{idx + 1}</span>
                </span>
                {desc && <span className="line-clamp-2 font-serif text-[12px] text-dim">{desc}</span>}
              </div>
            </button>
          )
        })}
        {node.data.pickKind && <KindCards node={node} heading={heading} vm={vm} />}
      </div>
    </StageShell>
  )
}

/** The cards a Pick Gallery lists from a Kind (narrowed by tags, minus left-out entries); a pick sends the entry's link. */
function KindCards({ node, heading, vm }: { node: StageProps['node']; heading: string; vm: StageProps['engine'] }) {
  const kind = node.data.pickKind ?? ''
  const entries = useKindEntries(kind)
  const listed = useMemo(() => {
    const tags = new Set(node.data.pickTags ?? [])
    const out = new Set(node.data.pickExclude ?? [])
    const all = (entries ?? []).filter(
      (e) => !out.has(e.id) && (!tags.size || (e.tags ?? []).some((t) => tags.has(t.trim().toLowerCase())))
    )
    return node.data.pickLimit ? all.slice(0, node.data.pickLimit) : all
  }, [entries, node.data.pickTags, node.data.pickExclude, node.data.pickLimit])

  const pick = (link: string, title: string) => {
    vm.addEntityRef(link)
    vm.recordBeat(`**${heading}:** ${title} (${link})`)
    vm.advanceFromStage(node, `pick:${link}`)
  }

  return (
    <>
      {listed.map((e) => (
        <KindCard key={e.id} link={entryLink(kind, e.id)} title={e.title || e.id} summary={e.summary} onPick={pick} />
      ))}
    </>
  )
}

function KindCard({
  link,
  title,
  summary,
  onPick
}: {
  link: string
  title: string
  summary: string
  onPick: (link: string, title: string) => void
}) {
  const preview = useEntryPreview(link)
  const entry = preview && !('missing' in preview) ? preview : null
  const name = entry?.title || title
  const image = entry?.image || null
  const desc = entry?.line || summary
  return (
    <button
      type="button"
      onClick={() => onPick(link, name)}
      className="shell-slate group flex w-[176px] flex-col overflow-hidden border-t-2 border-t-accent/60 text-left shadow-xl transition-transform hover:-translate-y-1 hover:border-t-accent cursor-pointer"
    >
      <div className="h-[176px] w-[176px] overflow-hidden tone-well-60">
        {image ? (
          <AssetMedia id={image} className="h-full w-full object-cover transition-transform group-hover:scale-105" />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-display text-[40px] font-bold text-faint">{name.slice(0, 1)}</div>
        )}
      </div>
      <div className="flex flex-col gap-0.5 px-3 py-2">
        <span className="truncate font-display text-[14px] font-bold text-ink group-hover:text-accent">{name}</span>
        {desc && <span className="line-clamp-2 font-serif text-[12px] text-dim">{desc}</span>}
      </div>
    </button>
  )
}

registerStoryNode({ kind: 'option_select', Stage: OptionSelectStage })
