import { BrowseList } from '../../../ui/BrowsePick'
import { useStoryboardOptions } from '../../StoryboardSelect'
import { registerEffectToken, type TokenEditProps, type TokenProps } from './registry'

function Text({ value }: TokenProps) {
  const { boards } = useStoryboardOptions()
  const id = typeof value === 'string' ? value : ''
  return <>{boards.find((b) => b.id === id)?.title ?? id}</>
}

function Edit({ value, onChange, close }: TokenEditProps) {
  const { options } = useStoryboardOptions()
  return (
    <BrowseList
      options={options}
      value={typeof value === 'string' ? value : null}
      onPick={(next) => {
        onChange(next)
        close()
      }}
    />
  )
}

registerEffectToken('storedAction', { Text, Edit, wide: true })
