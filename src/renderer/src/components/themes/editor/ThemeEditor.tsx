import { useState, type ReactNode } from 'react'
import { Crosshair, Frame, Image, ListChecks, Palette, Type, Volume2 } from 'lucide-react'
import { SEVEN_THEME, type ThemeDraft } from '@shared/theme'
import { Button, ShellTabs } from '../../ui'
import { useViewPlace } from '../../../lib/viewPlace'
import { useResolvedLook } from '../../../lib/skins/useResolvedLook'
import { cn } from '../../../lib/cn'
import { ElementInspector } from './ElementInspector'
import { ColoursPage } from './ColoursPage'
import { FontsPage } from './FontsPage'
import { TypePage } from './TypePage'
import { ShapePage } from './ShapePage'
import { OrnamentsPage } from './OrnamentsPage'
import { PanelFrameSection, TexturesSection } from './PicturesPage'
import { AboutPage } from './AboutPage'
import { SceneryPage } from './SceneryPage'
import { SkyLightPage } from './SkyLightPage'
import { SkiesPage } from './SkiesPage'
import { SoundPage } from './SoundPage'
import type { SectionProps } from './edit'

type StudioTab = 'inspect' | 'palette' | 'type' | 'chrome' | 'scene' | 'audio'

const STUDIO_TABS: { value: StudioTab; label: string; icon: ReactNode }[] = [
  { value: 'inspect', label: 'Inspect', icon: <Crosshair className="h-3.5 w-3.5" /> },
  { value: 'palette', label: 'Palette', icon: <Palette className="h-3.5 w-3.5" /> },
  { value: 'type', label: 'Type', icon: <Type className="h-3.5 w-3.5" /> },
  { value: 'chrome', label: 'Chrome', icon: <Frame className="h-3.5 w-3.5" /> },
  { value: 'scene', label: 'Scene', icon: <Image className="h-3.5 w-3.5" /> },
  { value: 'audio', label: 'Audio', icon: <Volume2 className="h-3.5 w-3.5" /> }
]

const TAB_RENDERERS: Record<Exclude<StudioTab, 'inspect'>, (props: SectionProps) => ReactNode> = {
  palette: (props) => <ColoursPage {...props} />,
  type: (props) => (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-3 lg:grid-cols-2">
      <FontsPage {...props} />
      <TypePage {...props} />
    </div>
  ),
  chrome: (props) => (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-3 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <ShapePage {...props} />
        <PanelFrameSection {...props} />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <OrnamentsPage {...props} />
        <TexturesSection {...props} />
      </div>
    </div>
  ),
  scene: (props) => (
    <div className="grid grid-cols-1 items-start gap-x-6 gap-y-3 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3">
        <SceneryPage {...props} />
        <AboutPage {...props} />
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <SkyLightPage {...props} />
        <SkiesPage {...props} />
      </div>
    </div>
  ),
  audio: (props) => <SoundPage {...props} />
}

const VALID_TABS = new Set<string>(STUDIO_TABS.map((t) => t.value))

export function ThemeEditor({ draft, set, readOnly }: { draft: ThemeDraft; set: (patch: Partial<ThemeDraft>) => void; readOnly: boolean }) {
  const defaults = useResolvedLook(SEVEN_THEME)
  const [rawTab, setTab] = useViewPlace('themes.studioTab', 'inspect')
  const tab: StudioTab = VALID_TABS.has(rawTab) ? (rawTab as StudioTab) : 'inspect'
  const [changedOnly, setChangedOnly] = useState(false)

  const props: SectionProps = { draft, set, defaults }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
      <ShellTabs value={tab} options={STUDIO_TABS} onChange={(next) => setTab(next)}>
        {tab !== 'inspect' && (
          <Button
            size="sm"
            variant={changedOnly ? 'secondary' : 'ghost'}
            icon={<ListChecks />}
            onClick={() => setChangedOnly((v) => !v)}
            title="Show only values that differ from Seven"
          >
            Changed only
          </Button>
        )}
      </ShellTabs>

      {tab === 'inspect' ? (
        <fieldset disabled={readOnly} className="contents">
          <ElementInspector {...props} />
        </fieldset>
      ) : (
        <div
          className={cn(
            'flex min-h-0 flex-1 flex-col overflow-y-auto pr-1 [&>*]:shrink-0',
            changedOnly &&
              '[&_[data-inspector-section]:not(:has([data-changed=true]))]:hidden [&_[data-changed=false]]:hidden'
          )}
        >
          <fieldset disabled={readOnly} className="contents">
            {TAB_RENDERERS[tab](props)}
          </fieldset>
        </div>
      )}
    </div>
  )
}
