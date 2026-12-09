import { useMemo } from 'react'
import { agentSheets } from '@shared/types'
import { BrowsePick, type BrowseOption } from '../ui'
import { useAgents } from '../../store/agents'
import { useModels } from '../../store/models'
import { promptTokenLabel, useAgentPromptTokens } from '../../store/agentPromptTokens'
import { AgentAvatar } from './look'

export function AgentSelect({
  value,
  onChange,
  className,
  placeholder = 'Choose an agent…'
}: {
  value: string | null
  onChange: (id: string) => void
  className?: string
  placeholder?: string
}) {
  const agents = useAgents((s) => s.list)
  const models = useModels((s) => s.list)
  const promptTokens = useAgentPromptTokens()

  const options = useMemo<BrowseOption[]>(() => {
    const modelById = new Map(models.map((m) => [m.id, m.name]))
    const hasRp = agents.some((a) => a.roleplay)
    const hasStd = agents.some((a) => !a.roleplay)
    const splitGroups = hasRp && hasStd
    return agents.map((a) => {
      const sheets = agentSheets(a)
      const parts: string[] = []
      if (a.description?.trim()) parts.push(a.description.trim())
      if (sheets.length === 1) parts.push(`Playing ${sheets[0]}`)
      else if (sheets.length > 1) parts.push(`${sheets.length} characters`)
      if (a.modelId && modelById.has(a.modelId)) parts.push(modelById.get(a.modelId)!)
      const size = promptTokenLabel(promptTokens[a.id])
      if (size) parts.push(`${size} (est.)`)
      return {
        value: a.id,
        label: a.name,
        group: splitGroups ? (a.roleplay ? 'Roleplay & GM' : 'Agents') : 'Agents',
        note: parts.join(' · ') || undefined,
        leading: <AgentAvatar agent={a} size={20} showCharacterOverlay={false} />
      }
    })
  }, [agents, models, promptTokens])

  return (
    <BrowsePick
      value={value}
      options={options}
      placeholder={placeholder}
      clearable={false}
      onChange={(next) => {
        if (next) onChange(next)
      }}
      className={className}
      popoverClassName="w-[min(26rem,92vw)] p-2.5"
    />
  )
}
