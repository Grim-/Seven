import { createElement, useEffect, useMemo, type ComponentType, type ReactNode } from 'react'
import { Blocks, BookOpen, Bot, Clapperboard, Cpu, Database, Download, FileJson, FolderOpen, Gamepad2, Gauge, Image as ImageIcon, Images, LayoutDashboard, MessageSquare, NotebookPen, Server, Settings, Sparkles, UserRound, Wrench } from 'lucide-react'
import type { ViewId } from '@shared/types'
import type { WindowApp } from '../store/windows'
import { useApp } from '../store/app'
import { useTools } from '../store/tools'
import { setChatViewMode } from '../lib/chatViewMode'
import { openHelperInstaller, openInstalledModels, openModelDownloads, openServerView } from '../lib/openServer'
import { openLogicBoardEditor, openStoryboardEditor } from '../lib/openStoryboard'
import { ChatView } from './ChatView'
import { PlayView } from './PlayView'
import { AgentsView } from './AgentsView'
import { ModelsView } from './ModelsView'
import { ToolsView } from './ToolsView'
import { SettingsView } from './SettingsView'
import { GuidesView } from './GuidesView'
import { DataView } from './DataView'
import { KindsView } from './KindsView'
import { DashboardsView } from './DashboardsView'
import { FilesView } from './FilesView'
import { ImageView } from './ImageView'
import { ComposerView } from '../components/composer/ComposerView'
import { SpeedView } from './SpeedView'
import { HardwareView } from './HardwareView'
import { ServerView } from './ServerView'
import { StImportView } from './StImportView'
import { dataStudioRedirect, openDataStudio } from '../lib/openDataStudio'
import { openCharacterStudio } from '../lib/openCharacterStudio'

/** The old Character Studio view id lands on the character kind in Data, which is Character Studio. */
function CharacterStudioRedirect() {
  useEffect(() => openCharacterStudio(), [])
  return null
}

export interface MainViewMenuItem {
  label: string
  icon: ReactNode
  view?: ViewId
  onSelect?: () => void
  /** Only shown while this module is on. */
  module?: string
}

export interface MainView {
  id: ViewId
  label: string
  icon: ReactNode
  Component: ComponentType
  nav: 'tabs' | 'settings' | null
  /** Higher stays visible longer on the taskbar; lower folds into the overflow menu first. */
  priority?: number
  module?: string
  app?: WindowApp
  menu?: MainViewMenuItem[]
}

const icon = (Icon: ComponentType) => createElement(Icon)

export const MAIN_VIEWS: MainView[] = [
  {
    id: 'chat',
    label: 'Chat',
    icon: icon(MessageSquare),
    Component: ChatView,
    nav: 'tabs',
    priority: 100,
    app: 'chats',
    menu: [
      {
        label: 'Default',
        icon: icon(MessageSquare),
        onSelect: () => {
          useApp.getState().setView('chat')
          setChatViewMode('default')
        }
      },
      {
        label: 'Tabletop',
        icon: icon(LayoutDashboard),
        onSelect: () => {
          useApp.getState().setView('chat')
          setChatViewMode('tabletop')
        }
      },
      {
        label: 'Cinema',
        icon: icon(Clapperboard),
        onSelect: () => {
          useApp.getState().setView('chat')
          setChatViewMode('cinema')
        }
      }
    ]
  },
  { id: 'play', label: 'Play', icon: icon(Gamepad2), Component: PlayView, nav: 'tabs', priority: 95, module: 'play' },
  { id: 'dashboards', label: 'Dashboards', icon: icon(LayoutDashboard), Component: DashboardsView, nav: 'tabs', priority: 80 },
  {
    id: 'data',
    label: 'Data',
    icon: icon(Database),
    Component: DataView,
    nav: 'tabs',
    priority: 90,
    app: 'data',
    menu: [
      { label: 'Character Studio', icon: icon(UserRound), onSelect: () => openCharacterStudio() },
      { label: 'VFX Studio', icon: icon(Sparkles), onSelect: () => openDataStudio('vfx'), module: 'vfx' },
      { label: 'Sprite Studio', icon: icon(Images), onSelect: () => openDataStudio('sprites'), module: 'vfx' },
      { label: 'Storyboard Studio', icon: icon(Clapperboard), onSelect: () => openStoryboardEditor() },
      { label: 'Logic Board Studio', icon: icon(Cpu), onSelect: () => openLogicBoardEditor() },
      { label: 'Import SillyTavern presets', icon: icon(FileJson), view: 'st_import' }
    ]
  },
  { id: 'pages', label: 'Files', icon: icon(FolderOpen), Component: FilesView, nav: 'tabs', priority: 85 },
  { id: 'composer', label: 'Composer', icon: icon(NotebookPen), Component: ComposerView, nav: 'tabs', priority: 55 },
  { id: 'image', label: 'Image', icon: icon(ImageIcon), Component: ImageView, nav: 'tabs', priority: 60, module: 'image' },
  {
    id: 'agents',
    label: 'Agents',
    icon: icon(Bot),
    Component: AgentsView,
    nav: 'tabs',
    priority: 70,
    menu: [{ label: 'Import SillyTavern presets', icon: icon(FileJson), view: 'st_import' }]
  },
  { id: 'tools', label: 'Tools', icon: icon(Wrench), Component: ToolsView, nav: 'tabs', priority: 45 },
  {
    id: 'models',
    label: 'Models',
    icon: icon(Cpu),
    Component: ModelsView,
    nav: 'tabs',
    priority: 65,
    menu: [
      { label: 'Installed models', icon: icon(Cpu), onSelect: () => openInstalledModels() },
      { label: 'Download models', icon: icon(Download), onSelect: () => openModelDownloads() },
      { label: 'Helper installers', icon: icon(Download), onSelect: () => openHelperInstaller() },
      { label: 'llama-server', icon: icon(Server), onSelect: () => openServerView('llama-server') },
      { label: 'sd-server (Image server)', icon: icon(Server), onSelect: () => openServerView('sd-server') },
      { label: 'Import SillyTavern presets', icon: icon(FileJson), view: 'st_import' }
    ]
  },
  { id: 'hardware', label: 'Hardware', icon: icon(Gauge), Component: HardwareView, nav: 'tabs', priority: 40 },
  // Still registered, so older links and anything calling setView('speed') keep working; the ranking's
  // home is the Hardware tab.
  { id: 'speed', label: 'Model speed', icon: icon(Gauge), Component: SpeedView, nav: null },
  { id: 'server', label: 'Servers', icon: icon(Server), Component: ServerView, nav: null },
  { id: 'kinds', label: 'Kinds', icon: icon(Blocks), Component: KindsView, nav: null },
  { id: 'st_import', label: 'SillyTavern Import', icon: icon(FileJson), Component: StImportView, nav: null },
  // The studios live inside the Data view, beside its list of kinds. These ids stay registered only so
  // an older link or a remembered window that names one lands on it there.
  { id: 'character_studio', label: 'Character Studio', icon: icon(UserRound), Component: CharacterStudioRedirect, nav: null },
  { id: 'vfx', label: 'VFX Studio', icon: icon(Sparkles), Component: dataStudioRedirect('vfx'), nav: null, module: 'vfx' },
  { id: 'sprites', label: 'Sprite Studio', icon: icon(Images), Component: dataStudioRedirect('sprites'), nav: null, module: 'vfx' },
  { id: 'guides', label: 'Guides', icon: icon(BookOpen), Component: GuidesView, nav: 'settings' },
  { id: 'settings', label: 'Settings', icon: icon(Settings), Component: SettingsView, nav: 'settings' }
]

export function viewOf(id: ViewId): MainView {
  return MAIN_VIEWS.find((v) => v.id === id) ?? MAIN_VIEWS[0]
}

export function viewsIn(nav: MainView['nav']): MainView[] {
  return MAIN_VIEWS.filter((v) => v.nav === nav && !v.module)
}

export function useViewsIn(nav: MainView['nav']): MainView[] {
  const list = useTools((s) => s.list)
  return useMemo(
    () => MAIN_VIEWS.filter((v) => v.nav === nav && (!v.module || list.some((m) => m.id === v.module && m.state === 'on'))),
    [nav, list]
  )
}
