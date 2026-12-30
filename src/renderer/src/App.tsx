import { useEffect } from 'react'
import { MotionConfig, motion } from 'motion/react'
import { TitleBar } from './components/shell/TitleBar'
import { Taskbar } from './components/shell/Taskbar'
import { UnsavedWorkHost } from './components/shell/UnsavedWorkHost'
import { ScreenSlates } from './components/shell/ScreenSlates'
import { ThemeStudioHudHost } from './components/themes/hud/ThemeStudioHudHost'
import { ThemeStage } from './components/shell/ThemeStage'
import { AudioHost } from './components/shell/Audio'
import { ContextMenuHost, DecodeText, ErrorBoundary, FieldRoomHost, LoadingScreen, TooltipHost, Toaster, DropOverlay } from './components/ui'
import { UnlockDialog, useLocked } from './components/vault/Vault'
import { LockScreen } from './components/vault/LockScreen'
import { ReminderAlarms } from './components/reminders/Reminders'
import { bootstrap } from './store/bootstrap'
import { useTools } from './store/tools'
import { loadRuntimeExtensions, syncBuiltinModuleExtensions } from './lib/runtimeExtensions'
import './extensions/registerBuiltins'
import { listenBrowser } from './components/side/BrowserTab'
import { useFileDrop } from './lib/useFileDrop'
import { dropFiles } from './lib/dropFiles'
import { WindowProvider } from './lib/window'
import { useApp } from './store/app'
import { useWindows } from './store/windows'
import { viewOf } from './views/registry'
import { ExportHost } from './components/export/ExportModal'
import { PlayHost } from './components/play/PlayHost'
import { PlayVeil } from './components/cards/PlayVeil'
import { PicturePickerHost } from './components/data/PicturePicker'
import { GenerateImageHost } from './components/pictures/GenerateImageModal'
import { ImageModelSetupModalHost } from './components/models/ImageModelConfigPanel'
import { CarryHost } from './components/carry/CarryModals'
import { PortabilityHost } from './components/portability/PortabilityHost'
import { DropPicturesHost } from './components/files/DropPictures'
import { SaveLocationHost } from './components/files/SaveLocationModal'
import { DataConversionHost } from './components/conversions/DataConversionModal'
import { CreateStoryboardModalHost } from './components/worlds/storyboardEditor/CreateStoryboardModal'
import { StudioNewHost } from './components/studio/NewFromRecipePicker'
import { VfxStudioHost } from './components/vfx/VfxStudioView'
import { StageOverlay } from './registries/presentations'
import { WelcomeModalHost } from './components/shell/WelcomeModal'
import { useCinema, useCinemaKey } from './lib/cinema'
import { skinSurface } from './components/skins/skinSurface'

function StartupScreen() {
  const startup = useApp((s) => s.startup)
  const engineStatus = useApp((s) => s.engine)
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
      <DecodeText className="font-label text-[18px] font-bold caps-34 text-accent" text="Seven" />
      <LoadingScreen
        className="w-full flex-none p-0"
        title="Seven"
        steps={[
          { label: 'Settings & vault', done: startup.settings },
          { label: 'Local engine', done: startup.engine, detail: engineStatus.state === 'crashed' || engineStatus.restarts > 0 ? 'restarting' : undefined },
          { label: 'Models, agents & data', done: startup.workspace }
        ]}
      />
    </div>
  )
}

export function App() {
  const view = useApp((s) => s.view)
  const startup = useApp((s) => s.startup)
  const engineStatus = useApp((s) => s.engine)
  const locked = useLocked()
  const bootDone = startup.settings && (startup.engine || engineStatus.state === 'crashed')
  const showWorkspace = bootDone && (locked ? view === 'settings' : startup.ready)
  const { Component: View, app } = viewOf(view)
  const [cinemaOn] = useCinema()
  const cinema = view === 'chat' && cinemaOn
  useCinemaKey(view === 'chat', cinemaOn)
  const enabledModulesKey = useTools((s) =>
    s.list
      .filter((m) => m.state === 'on')
      .map((m) => m.id)
      .sort()
      .join(',')
  )
  useEffect(() => {
    void bootstrap('app')
  }, [])
  useEffect(() => {
    const enabled = new Set(enabledModulesKey ? enabledModulesKey.split(',') : [])
    syncBuiltinModuleExtensions(enabled)
    if (startup.engine) void loadRuntimeExtensions()
  }, [startup.engine, enabledModulesKey])

  useEffect(() => listenBrowser(), [])

  const fileDrop = useFileDrop((_, e, dropped) => void dropFiles(dropped, e.shiftKey))
  return (
    <MotionConfig reducedMotion="user">
    <div {...skinSurface('app')} className="fixed inset-0 flex flex-col bg-bg text-ink">
      <ThemeStage />
      <AudioHost />
      {!cinema && <TitleBar />}
      <main id="seven-main-workspace" className="relative z-10 min-h-0 flex-1 overflow-hidden" {...fileDrop.props}>
        <DropOverlay show={fileDrop.over} label="Drop files to add them to Files" className="z-[300]" />
        {!bootDone || (!locked && !startup.ready) ? (
          <StartupScreen />
        ) : showWorkspace ? (
          <motion.div key={view} className="h-full" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }} onPointerDownCapture={() => useWindows.getState().focus(view)}>
            <WindowProvider id={view} app={app ?? 'view'} focused>
              <ErrorBoundary scope="view" label={view} resetKey={view}>
                <View />
              </ErrorBoundary>
            </WindowProvider>
          </motion.div>
        ) : null}
        {showWorkspace && <VfxStudioHost />}
      </main>
      {showWorkspace && !cinema && <Taskbar />}
      {showWorkspace && <ScreenSlates />}
      {showWorkspace && <ThemeStudioHudHost />}
      <LockScreen />
      <Toaster />
      <ContextMenuHost />
      <UnsavedWorkHost />
      <ExportHost />
      <PlayHost />
      <PlayVeil />
      <PicturePickerHost />
      <GenerateImageHost />
      <ImageModelSetupModalHost />
      <CarryHost />
      <PortabilityHost />
      <DropPicturesHost />
      <SaveLocationHost />
      <DataConversionHost />
      <CreateStoryboardModalHost />
      <StudioNewHost />
      <TooltipHost />
      {showWorkspace && <FieldRoomHost />}
      <StageOverlay />
      <WelcomeModalHost />
      <UnlockDialog />
      <ReminderAlarms />
    </div>
    </MotionConfig>
  )
}
