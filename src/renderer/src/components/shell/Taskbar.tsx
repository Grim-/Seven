import { useMemo, useRef, type ReactNode } from 'react'
import { Globe, Menu as MenuIcon, MoreHorizontal } from 'lucide-react'
import { useViewsIn, type MainView } from '../../views/registry'
import { showBrowser } from '../side/BrowserTab'
import { useTools } from '../../store/tools'
import { cn } from '../../lib/cn'
import { useApp } from '../../store/app'
import { useCompactLayout, useHasForm } from '../../lib/form'
import { usePriorityOverflow } from '../../lib/usePriorityOverflow'
import { useSheet } from '../../lib/sheet'
import { skinSurface } from '../skins/skinSurface'
import { Popover } from '../ui'
import { SoundControl } from './Audio'
import { LockButton } from '../vault/Vault'
import { ThemeButton } from '../themes/ThemeControl'
import { AtmosphereButton } from './AtmosphereControl'
import { AppSearch } from './Search'
import { StatusControl } from './Status'
import { NotificationButton } from './Notifications'
import { SlatesButton } from './SlatesButton'
import { WorkIndicator } from '../work/WorkIndicator'
import { RunsButton } from './runs/RunsButton'
import { FavouritesFlyout } from './FavouritesFlyout'
import { NavMenu, NAV_SHEET } from './NavMenu'

const ACTIVE_BAR =
  'absolute inset-x-1.5 top-0 h-0.5 bg-accent shadow-[0_0_8px_color-mix(in_srgb,var(--color-accent)_calc(70%*var(--glow)),transparent)]'

function tabClass(active: boolean, hasLabel: boolean): string {
  return cn(
    'relative flex h-full shrink-0 items-center gap-2 whitespace-nowrap font-label text-[11px] font-semibold caps-16 transition-colors cursor-pointer [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0',
    hasLabel
      ? 'px-3.5 tablet:gap-1.5 tablet:px-2.5 phone:flex-col phone:justify-center phone:gap-0.5 phone:px-2 phone:text-[9px] phone:leading-none phone:tracking-[0.04em]'
      : 'w-10 justify-center phone:w-9',
    active ? 'bg-accent/[0.07] text-accent' : 'text-dim hover:bg-ink/[0.03] hover:text-ink'
  )
}

function Tab({ active, icon, label, title, onClick }: { active: boolean; icon: ReactNode; label?: string; title?: string; onClick: () => void }) {
  return (
    <button type="button" title={title ?? (label ? undefined : 'Settings')} onClick={onClick} className={tabClass(active, Boolean(label))}>
      {active && <span className={ACTIVE_BAR} />}
      {icon}
      {label}
    </button>
  )
}

interface TaskbarControl {
  id: string
  priority: number
  when?: () => boolean
  render: () => ReactNode
}

function OverflowTabsMenu({
  overflow,
  activeView,
  onPick
}: {
  overflow: MainView[]
  activeView: string
  onPick: (viewId: MainView['id']) => void
}) {
  const modules = useTools((s) => s.list)
  const setView = useApp((s) => s.setView)
  const hasActive = overflow.some((t) => t.id === activeView)

  return (
    <Popover
      side="top"
      align="start"
      title={`${overflow.length} more view${overflow.length === 1 ? '' : 's'}`}
      className="w-60 p-1.5"
      rootClassName="flex h-full items-stretch"
      triggerClassName={cn(tabClass(hasActive, false), 'w-auto gap-1 px-2.5')}
      trigger={
        <>
          {hasActive && <span className={ACTIVE_BAR} />}
          <MoreHorizontal className="h-4 w-4" />
          <span className="font-data text-[9.5px] text-faint">{overflow.length}</span>
        </>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-0.5">
          {overflow.map((item) => {
            const active = item.id === activeView
            const subLinks = (item.menu ?? []).filter(
              (l) => !l.module || modules.some((m) => m.id === l.module && m.state === 'on')
            )
            return (
              <div key={item.id} className="flex flex-col">
                <button
                  type="button"
                  onClick={() => {
                    onPick(item.id)
                    close()
                  }}
                  className={cn(
                    'flex items-center gap-2.5 px-2.5 py-1.5 text-left font-label text-[11px] font-semibold caps-12 transition-colors cursor-pointer [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0',
                    active ? 'border-l-2 border-l-accent bg-accent/10 text-accent' : 'text-ink/90 hover:bg-ink/[0.05] hover:text-ink'
                  )}
                >
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </button>
                {subLinks.length > 0 && (
                  <div className="mb-1 ml-5 flex flex-col border-l border-line/35 pl-2">
                    {subLinks.map((link) => (
                      <button
                        key={link.view ?? link.label}
                        type="button"
                        onClick={() => {
                          if (link.onSelect) link.onSelect()
                          else if (link.view) setView(link.view)
                          close()
                        }}
                        className="flex items-center gap-2 px-1.5 py-1 text-left font-ui text-[11px] text-dim hover:text-accent cursor-pointer [&>svg]:h-3 [&>svg]:w-3 [&>svg]:shrink-0"
                      >
                        {link.icon}
                        <span className="truncate">{link.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </Popover>
  )
}

function ResponsiveTaskbar() {
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const compact = useCompactLayout()
  const menu = useSheet(NAV_SHEET)
  const tabs = useViewsIn('tabs')
  const settingsTabs = useViewsIn('settings')

  const slotRef = useRef<HTMLDivElement>(null)
  const tabMeasureRefs = useRef<(HTMLDivElement | null)[]>([])
  const menuMeasureRef = useRef<HTMLDivElement>(null)

  const { visible: visibleTabs } = usePriorityOverflow(tabs, slotRef, tabMeasureRefs, menuMeasureRef, {
    boostId: view,
    alwaysReserveTrigger: true,
    measureKey: compact
  })

  const onBar = visibleTabs.some((t) => t.id === view) || (!compact && settingsTabs.some((t) => t.id === view))

  return (
    <nav {...skinSurface('taskbar')} className="relative z-40 flex h-11 shrink-0 items-stretch border-t border-line/40 tone-bg-95 px-1.5 tablet:h-[var(--nav-h)] tablet:pb-[env(safe-area-inset-bottom)] phone:px-0">
      {/* Zone 1: Priority-overflow Nav Tabs */}
      <div ref={slotRef} className="relative flex min-w-0 flex-1 items-stretch overflow-hidden">
        <div aria-hidden className="pointer-events-none invisible absolute left-0 top-0 flex h-full items-stretch whitespace-nowrap">
          {tabs.map((item, i) => (
            <div
              key={item.id}
              ref={(el) => {
                tabMeasureRefs.current[i] = el
              }}
              className={tabClass(false, true)}
            >
              {item.icon}
              {item.label}
            </div>
          ))}
          <div ref={menuMeasureRef} className={tabClass(false, true)}>
            <MenuIcon />
            Menu
          </div>
        </div>
        <Tab active={menu.open || !onBar} icon={<MenuIcon />} label="Menu" onClick={menu.toggle} />
        {visibleTabs.map((item) => (
          <Tab key={item.id} active={view === item.id} icon={item.icon} label={item.label} onClick={() => setView(item.id)} />
        ))}
      </div>

      {/* Zones 2–4: Protected Search, Compact Controls, Pinned End Cluster */}
      <div className="flex shrink-0 items-stretch font-ui text-[10.5px] caps-5">
        <AppSearch />
        <div className="flex items-center gap-1 px-1.5 phone:px-1">
          <AtmosphereButton />
          <RunsButton />
          <StatusControl />
        </div>
        <div className="my-2.5 w-px bg-line/40 phone:my-2" />
        <div className="flex items-stretch pl-0.5">
          <WorkIndicator />
          <SlatesButton />
          <NotificationButton />
          <div className="flex h-full items-stretch phone:hidden">
            <LockButton compact />
            {settingsTabs.map((item) => (
              <Tab key={item.id} active={view === item.id} icon={item.icon} title={item.label} onClick={() => setView(item.id)} />
            ))}
          </div>
        </div>
      </div>
      <NavMenu />
    </nav>
  )
}

function DesktopTaskbar() {
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const browserOn = useTools((s) => s.list.some((m) => m.id === 'web' && m.state === 'on'))
  const tabs = useViewsIn('tabs')
  const settingsTabs = useViewsIn('settings')

  const tabSlotRef = useRef<HTMLDivElement>(null)
  const tabMeasureRefs = useRef<(HTMLDivElement | null)[]>([])
  const moreMeasureRef = useRef<HTMLDivElement>(null)

  const { visible: visibleTabs, overflow: overflowTabs } = usePriorityOverflow(tabs, tabSlotRef, tabMeasureRefs, moreMeasureRef, {
    boostId: view
  })

  const controls = useMemo<TaskbarControl[]>(
    () => [
      { id: 'audio', priority: 70, render: () => <SoundControl /> },
      { id: 'theme', priority: 60, render: () => <ThemeButton /> },
      { id: 'atmosphere', priority: 65, render: () => <AtmosphereButton /> },
      { id: 'runs', priority: 90, render: () => <RunsButton /> },
      {
        id: 'browser',
        priority: 55,
        when: () => browserOn,
        render: () => (
          <button
            type="button"
            title="Open the browser"
            onClick={() => showBrowser(null, true)}
            className="flex h-6 w-6 items-center justify-center text-dim hover:text-accent cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5" />
          </button>
        )
      }
    ],
    [browserOn]
  )

  const activeControls = controls.filter((c) => !c.when || c.when())

  return (
    <nav {...skinSurface('taskbar')} className="relative z-40 flex h-11 shrink-0 items-stretch border-t border-line/40 tone-bg-95 px-1.5">
      {/* Zone 1: Priority-overflow Nav Tabs (yields width first) */}
      <div ref={tabSlotRef} className="relative flex min-w-0 flex-1 items-stretch">
        <div aria-hidden className="pointer-events-none invisible absolute left-0 top-0 flex h-full items-stretch whitespace-nowrap">
          {tabs.map((item, i) => (
            <div
              key={item.id}
              ref={(el) => {
                tabMeasureRefs.current[i] = el
              }}
              className={tabClass(false, true)}
            >
              {item.icon}
              {item.label}
            </div>
          ))}
          <div ref={moreMeasureRef} className={cn(tabClass(false, false), 'w-auto gap-1 px-2.5')}>
            <MoreHorizontal className="h-4 w-4" />
            <span className="font-data text-[9.5px]">99</span>
          </div>
        </div>
        {visibleTabs.map((item) => (
          <div key={item.id} className="group relative flex h-full shrink-0">
            <Tab active={view === item.id} icon={item.icon} label={item.label} onClick={() => setView(item.id)} />
            <FavouritesFlyout view={item.id} links={item.menu} />
          </div>
        ))}
        {overflowTabs.length > 0 && (
          <OverflowTabsMenu overflow={overflowTabs} activeView={view} onPick={setView} />
        )}
      </div>

      {/* Zone 2: Protected Search (always reachable, fixed bar width so opening never thrashes tabs) */}
      <AppSearch />

      {/* Zone 3: Compact Control Widgets + Status */}
      <div className="flex shrink-0 items-center gap-2 pl-1 pr-2 font-ui text-[10.5px] caps-5">
        <div className="flex h-7 items-center gap-1.5 border border-line/30 px-1.5">
          {activeControls.map((ctrl) => (
            <div key={ctrl.id} className="flex items-center">
              {ctrl.render()}
            </div>
          ))}
        </div>
        <StatusControl />
      </div>

      <div className="my-2.5 w-px shrink-0 bg-line/40" />

      {/* Zone 4: Pinned End Cluster (Slates, Notifications, Lock, Guides, Settings — never crushed) */}
      <div className="flex shrink-0 items-stretch pl-1">
        <WorkIndicator />
        <SlatesButton />
        <NotificationButton />
        <LockButton compact />
        {settingsTabs.map((item) => (
          <Tab key={item.id} active={view === item.id} icon={item.icon} title={item.label} onClick={() => setView(item.id)} />
        ))}
      </div>
    </nav>
  )
}

export function Taskbar() {
  const hasForm = useHasForm()
  return hasForm ? <ResponsiveTaskbar /> : <DesktopTaskbar />
}
