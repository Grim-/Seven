import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Archive, ChevronDown, ChevronRight, Copy, Eye, EyeOff, FileCode2, FileUp, Image as ImageIcon, KeyRound, Loader2, Lock, PackageOpen, ShieldAlert, Unlock, Upload } from 'lucide-react'
import { isCoreBuiltinKind, kindToneStyle } from './portabilityKinds'
import { showName } from '@shared/ids'
import type { PortableConflictResolution, PortableImportResolution, PortablePeekItem, PortablePeekResult } from '@shared/portability'
import { AlertBox, BrowsePick, Button, Input, ListRow, Modal, Segmented, StatusBadge, Textarea, Toggle } from '../ui'
import { AssetMedia } from '../pictures/AssetMedia'
import { engine, main } from '../../lib/ipc'
import { errorText } from '../../lib/format'
import { failed } from '../../lib/notify'
import { importToLibrary } from '../../lib/importFiles'
import { openEntry, showInData, useLibrary } from '../../lib/library'
import { pictureFolder, placePictures } from '../../lib/dropFiles'
import { useObjectUrl } from '../../lib/useObjectUrl'
import { toast } from '../../store/toasts'
import { useVault } from '../../store/vault'
import { nextPortableArrival, updatePortableArrival, type PortableArrival } from './portabilityStore'
import { IMPORT_TARGET } from '@shared/saveFolders'
import { SaveLocationFields, type SaveLocation } from '../files/SaveLocationFields'
import { rememberPlace } from '../../lib/savePlace'
import { useWorlds } from '../worlds/useWorlds'

type ReadyArrival = PortableArrival & { peek: PortablePeekResult }

function sourceFileName(arrival: ReadyArrival): string {
  const src = arrival.peek.source
  if ('path' in src) {
    const parts = src.path.split(/[\\/]/)
    return parts[parts.length - 1] || src.path
  }
  if ('text' in src && src.name) return src.name
  return 'Seven export'
}

function containerBadge(container: PortablePeekResult['container']): string {
  if (container === 'card') return 'Card PNG'
  if (container === 'bundle') return 'Bundle (.sevenpack)'
  if (container === 'raw-json') return 'Raw JSON'
  if (container === 'text') return 'Text'
  return 'JSON package'
}

function itemOptions(item: PortablePeekItem): { value: PortableConflictResolution; label: string; hint: string }[] {
  if (item.exists) {
    return [
      { value: 'copy', label: 'Import as 2nd copy', hint: 'Keep the original and import this as a separate second copy' },
      { value: 'replace', label: 'Overwrite original', hint: 'Update / overwrite the existing entry in place' },
      { value: 'skip', label: "Don't import", hint: 'Skip this item and leave the existing entry untouched' }
    ]
  }
  return [
    { value: 'copy', label: 'Import', hint: 'Import this new item into your library' },
    { value: 'skip', label: "Don't import", hint: 'Skip this item' }
  ]
}

function resolutionOutcome(item: PortablePeekItem, mode: PortableConflictResolution): { text: string; tone: string } {
  if (mode === 'skip') return { text: 'Will not be imported', tone: 'text-faint' }
  if (item.exists && mode === 'replace') return { text: 'Will overwrite the existing entry', tone: 'text-warn' }
  if (item.exists && mode === 'copy') return { text: 'Will keep original & create a 2nd copy', tone: 'text-ok' }
  return { text: 'Will import as new', tone: 'text-dim' }
}

function buildInitialResolutions(items: PortablePeekItem[]): Record<number, PortableConflictResolution> {
  const map: Record<number, PortableConflictResolution> = {}
  for (const item of items) {
    map[item.index] = !item.importable || item.missingModule ? 'skip' : item.resolution
  }
  return map
}

function ImportSourceStep({ arrival }: { arrival: PortableArrival }) {
  const { targetKind } = arrival
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleChooseFile = async () => {
    setBusy(true)
    setError(null)
    try {
      const paths = await main('dialog.openFiles')
      if (!paths.length) return
      const peeks = await engine('portability.peek', {
        sources: paths.map((path) => ({ path })),
        targetKind
      })
      if (!peeks.length) {
        setError('No portable Seven export was found in the selected file.')
        return
      }
      updatePortableArrival(arrival.id, { peek: peeks[0] })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const handleInspectText = async () => {
    const trimmed = text.trim()
    if (!trimmed) return
    setBusy(true)
    setError(null)
    try {
      const isMapRecipe = targetKind === 'mapgraph' && !trimmed.startsWith('{')
      const isVfxRecipe = targetKind === 'vfx' && !trimmed.startsWith('{')
      const peeks = await engine('portability.peek', {
        sources: [{ text, name: isVfxRecipe ? 'pasted.vfxrecipe' : isMapRecipe ? 'pasted.maprecipe' : 'pasted.json' }],
        targetKind
      })
      const first = peeks[0]
      if (!first) {
        setError('Nothing importable was found in the pasted text.')
        return
      }
      if (first.error) {
        setError(first.error)
        return
      }
      updatePortableArrival(arrival.id, { peek: first })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open
      onClose={nextPortableArrival}
      title={targetKind === 'vfx' ? 'Import VFX Recipe' : targetKind === 'mapgraph' ? 'Import Map Recipe' : 'Import'}
      wide
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="ghost" size="sm" icon={<FileUp className="h-3.5 w-3.5" />} disabled={busy} onClick={() => void handleChooseFile()}>
            Choose File…
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={nextPortableArrival}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              disabled={!text.trim() || busy}
              onClick={() => void handleInspectText()}
            >
              {busy ? 'Checking…' : 'Continue'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-[11.5px] text-dim">
          {targetKind === 'vfx'
            ? 'Paste a .vfxrecipe block or raw JSON below, or choose a .vfxrecipe, .json, PNG card, or .sevenpack bundle.'
            : targetKind === 'mapgraph'
              ? 'Paste a .maprecipe block or raw JSON below, or choose a .maprecipe, .json, PNG card, or .sevenpack bundle.'
              : 'Paste exported JSON, .maprecipe, or .vfxrecipe text below, or choose a file (.png card, .json, .sevenpack, .maprecipe, .vfxrecipe).'}
        </p>
        <Textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value)
            if (error) setError(null)
          }}
          rows={12}
          spellCheck={false}
          placeholder={
            targetKind === 'vfx'
              ? '[meta]\nname = My Effect\ncategory = spell\nspace = world\n\n[nodes]\nroot: vfx_root\nsparks: particle_emitter playMode=one_shot bursts=0:32 gravity=0,180\n\n[wires]\nroot.start -> sparks.start'
              : targetKind === 'mapgraph'
                ? '[meta]\nname = My Map\nsize = 64\n\n[nodes]\nstart = root(size=[64, 64])\nout = map_output(layerName="My Map")\n\n[wires]\nstart.out -> out.map'
                : 'Paste exported JSON, .maprecipe, or .vfxrecipe text…'
          }
          className="font-mono text-[11px] leading-relaxed"
        />
        {error && <AlertBox>{error}</AlertBox>}
      </div>
    </Modal>
  )
}

export function ImportModal({ arrival }: { arrival: PortableArrival }) {
  if (!arrival.peek) return <ImportSourceStep arrival={arrival} />
  return <ImportPeekModal arrival={arrival as ReadyArrival} />
}

function ImportPeekModal({ arrival }: { arrival: ReadyArrival }) {
  const { peek, dropped, ask, targetKind } = arrival
  const vault = useVault((s) => s.status)
  const unlockVault = useVault((s) => s.unlock)
  const { sections } = useLibrary('', 0)
  const importableSections = useMemo(() => (sections ?? []).filter((s) => s.importable), [sections])

  const previewUrl = useObjectUrl(dropped?.file ?? null)
  const [resolutions, setResolutions] = useState<Record<number, PortableConflictResolution>>(() => buildInitialResolutions(peek.items))
  const [keepPicture, setKeepPicture] = useState(true)
  const [password, setPassword] = useState('')
  const [unlockedPassword, setUnlockedPassword] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [vaultPassphrase, setVaultPassphrase] = useState('')
  const [unlockError, setUnlockError] = useState<string | null>(null)
  const [chosenTargetKind, setChosenTargetKind] = useState<string>(targetKind ?? '')
  const [busy, setBusy] = useState(false)
  const [shownText, setShownText] = useState<string | null>(null)
  const [where, setWhere] = useState<SaveLocation | null>(null)
  const worlds = useWorlds()
  const [targetWorld, setTargetWorld] = useState<string>('')

  const needsTargetWorld = useMemo(
    () =>
      peek.items.some((i) => i.kind === 'world' && i.id.includes('/') && i.importable && resolutions[i.index] !== 'skip') &&
      !peek.items.some((i) => i.kind === 'world' && !i.id.includes('/') && resolutions[i.index] !== 'skip'),
    [peek.items, resolutions]
  )

  useEffect(() => {
    if (!targetWorld && worlds.length > 0) setTargetWorld(worlds[0].id)
  }, [targetWorld, worlds])

  useEffect(() => {
    void engine('saveFolders.answer', { target: IMPORT_TARGET })
      .then((answer) => setWhere({ folder: answer.folder, remember: false, tags: [] }))
      .catch(failed('Could not read where imports go'))
  }, [])

  useEffect(() => {
    setResolutions(buildInitialResolutions(peek.items))
  }, [peek.items])

  const savedDate = new Date(peek.savedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  const fromFilesAsset = 'asset' in peek.source
  const canKeepPicture = peek.hasPicture && !fromFilesAsset
  const hasLooseFiles = peek.fileCount > 0
  const hasRawJsonFallback = Boolean(peek.error && !peek.locked && (peek.container === 'json' || peek.container === 'raw-json') && importableSections.length > 0)

  const conflicts = useMemo(() => peek.items.filter((i) => i.importable && !i.missingModule && i.exists), [peek.items])
  const actionCounts = useMemo(() => {
    let copies = 0
    let replaces = 0
    let skipped = 0
    for (const item of peek.items) {
      if (!item.importable || item.missingModule) continue
      const mode = resolutions[item.index] ?? item.resolution
      if (mode === 'skip') skipped++
      else if (item.exists && mode === 'replace') replaces++
      else copies++
    }
    return { copies, replaces, skipped, totalImport: copies + replaces }
  }, [peek.items, resolutions])
  const selectedImportCount = actionCounts.totalImport

  const rePeek = async (opts: { nextPassword?: string; nextTargetKind?: string | null }) => {
    setBusy(true)
    setUnlockError(null)
    try {
      const [next] = await engine('portability.peek', {
        sources: [peek.source],
        targetKind: opts.nextTargetKind !== undefined ? opts.nextTargetKind : chosenTargetKind || null,
        password: opts.nextPassword ?? unlockedPassword ?? undefined
      })
      if (!next) return
      if (next.locked && next.protection === 'password') {
        setUnlockError('Incorrect password or unreadable payload.')
        return
      }
      if (next.locked && next.protection === 'vault') {
        setUnlockError(next.wrongVaultKey ? 'This export was locked with a different vault key.' : 'Your vault is still locked.')
        updatePortableArrival(arrival.id, { peek: next })
        return
      }
      if (opts.nextPassword) setUnlockedPassword(opts.nextPassword)
      updatePortableArrival(arrival.id, {
        peek: next,
        targetKind: opts.nextTargetKind !== undefined ? opts.nextTargetKind : arrival.targetKind
      })
    } catch (err) {
      setUnlockError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const handlePasswordUnlock = async () => {
    if (!password) return
    await rePeek({ nextPassword: password })
  }

  const handleVaultUnlock = async () => {
    if (!vaultPassphrase) return
    setBusy(true)
    setUnlockError(null)
    try {
      await unlockVault(vaultPassphrase)
      setVaultPassphrase('')
      await rePeek({})
    } catch (err) {
      setUnlockError(errorText(err))
      setBusy(false)
    }
  }

  const handleTargetKindPick = async (kind: string) => {
    setChosenTargetKind(kind)
    if (!kind) return
    await rePeek({ nextTargetKind: kind })
  }

  const applyAllConflicts = (mode: PortableConflictResolution) => {
    setResolutions((prev) => {
      const next = { ...prev }
      for (const item of conflicts) next[item.index] = mode
      return next
    })
  }

  const keepPictureOnly = async () => {
    if (dropped) {
      placePictures([dropped], ask)
      nextPortableArrival()
      return
    }
    setBusy(true)
    try {
      const res = await engine('portability.import', {
        source: peek.source,
        keepPictureOnly: true,
        pictureFolder: pictureFolder()
      })
      if (res.pictureAssetId) {
        const assetId = res.pictureAssetId
        toast.success('Saved the picture', sourceFileName(arrival), { label: 'Open', onSelect: () => showInData({ kind: 'file', id: assetId }) })
      }
      nextPortableArrival()
    } catch (err) {
      failed('Could not keep the picture')(err)
    } finally {
      setBusy(false)
    }
  }

  const saveDroppedFileInstead = async () => {
    if (!dropped) return
    setBusy(true)
    try {
      const res = await importToLibrary([dropped.path])
      if (res.files.length) {
        toast.success(`Saved ${res.files.length} file`, res.files[0].name, { label: 'Open', onSelect: () => showInData({ kind: 'file', id: res.files[0].id }) })
      }
      nextPortableArrival()
    } catch (err) {
      failed('Could not save to Files')(err)
    } finally {
      setBusy(false)
    }
  }

  const runImport = async () => {
    if (peek.locked) return
    setBusy(true)
    try {
      const resolutionList: PortableImportResolution[] = peek.items.map((item) => ({
        index: item.index,
        mode: !item.importable || item.missingModule ? 'skip' : (resolutions[item.index] ?? item.resolution)
      }))
      const result = await engine('portability.import', {
        source: peek.source,
        targetKind: chosenTargetKind || null,
        targetWorld: needsTargetWorld ? (targetWorld || null) : null,
        password: unlockedPassword ?? undefined,
        resolutions: resolutionList,
        keepPicture: canKeepPicture && !dropped ? keepPicture : false,
        keepPictureOnly: false,
        ...(where ? { folder: where.folder.trim(), tags: where.tags } : {})
      })
      if (where?.remember) void rememberPlace(IMPORT_TARGET, where.folder).catch(failed('Could not remember the folder'))
      if (dropped && canKeepPicture && keepPicture) {
        placePictures([dropped], ask)
      }
      if (result.text !== null && !result.imported.length) {
        setShownText(result.text)
        setBusy(false)
        return
      }
      if (result.imported.length === 1) {
        const one = result.imported[0]
        const verb = one.mode === 'replace' ? 'Replaced' : 'Imported'
        toast.success(`${verb} ${showName(one.title)}`, `${peek.about?.label ?? one.kind}${result.skipped.length ? ` · ${result.skipped.length} skipped` : ''}`, {
          label: 'Open',
          onSelect: () => openEntry(one.kind, one.id)
        })
      } else if (result.imported.length > 1) {
        const open = result.folder ?? result.imported[0]
        toast.success(
          `Imported ${result.imported.length} entries`,
          `${result.imported.slice(0, 3).map((e) => showName(e.title)).join(', ')}${result.imported.length > 3 ? ` +${result.imported.length - 3}` : ''}${result.skipped.length ? ` · ${result.skipped.length} skipped` : ''}`,
          { label: result.folder ? 'Open folder' : 'Open first', onSelect: () => openEntry(open.kind, open.id) }
        )
      } else {
        toast.info('Nothing imported', result.skipped.length ? `${result.skipped.length} items skipped.` : undefined)
      }
      if (result.imported.length) arrival.onImported?.(result.imported)
      nextPortableArrival()
    } catch (err) {
      failed('Could not import')(err)
    } finally {
      setBusy(false)
    }
  }

  const [coreOpen, setCoreOpen] = useState(false)

  const mainItems = useMemo(
    () => peek.items.filter((i) => !(i.isDependency && isCoreBuiltinKind(i.kind))),
    [peek.items]
  )
  const coreItems = useMemo(
    () => peek.items.filter((i) => i.isDependency && isCoreBuiltinKind(i.kind)),
    [peek.items]
  )

  const skipAllExistingCore = () => {
    setResolutions((prev) => {
      const next = { ...prev }
      for (const item of coreItems) {
        if (item.exists) next[item.index] = 'skip'
      }
      return next
    })
  }

  return (
    <Modal
      open
      wide
      title={peek.hasPicture ? 'This picture carries something' : 'Import portable export'}
      onClose={nextPortableArrival}
      footer={
        <>
          {canKeepPicture && (
            <Button variant="ghost" disabled={busy} onClick={() => void keepPictureOnly()}>
              Keep the picture only
            </Button>
          )}
          {dropped && !peek.hasPicture && peek.error && (
            <Button variant="ghost" disabled={busy} onClick={() => void saveDroppedFileInstead()}>
              Save to Files instead
            </Button>
          )}
          <span className="flex-1" />
          <Button variant="ghost" onClick={nextPortableArrival}>
            Cancel
          </Button>
          {shownText !== null ? (
            <Button
              variant="primary"
              icon={<Copy />}
              onClick={() => void main('clipboard.write', { text: shownText }).then(() => toast.success('Copied'), failed('Could not copy'))}
            >
              Copy text
            </Button>
          ) : peek.locked || peek.error ? null : peek.items.length === 0 && peek.text !== null ? (
            <Button variant="primary" disabled={busy} onClick={() => void runImport()}>
              Show the data
            </Button>
          ) : (
            <Button variant="primary" icon={busy ? <Loader2 className="animate-spin" /> : <PackageOpen />} disabled={busy || selectedImportCount === 0 || Boolean(peek.missingFiles?.length)} onClick={() => void runImport()}>
              {selectedImportCount === 0
                ? 'Nothing selected'
                : actionCounts.replaces > 0
                  ? `Import ${selectedImportCount} (${actionCounts.replaces} overwrite)`
                  : `Import ${selectedImportCount} ${selectedImportCount === 1 ? 'item' : 'items'}`}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex gap-3 border border-line/60 tone-panel-40 p-3">
          <div className="flex h-20 w-24 shrink-0 items-center justify-center overflow-hidden border border-line/60 bg-panel">
            {peek.hasPicture && dropped ? (
              previewUrl ? <img src={previewUrl} alt={sourceFileName(arrival)} draggable={false} className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-dim" />
            ) : peek.hasPicture && 'asset' in peek.source ? (
              <AssetMedia id={peek.source.asset} className="h-full w-full" />
            ) : peek.container === 'bundle' ? (
              <Archive className="h-7 w-7 text-accent" />
            ) : (
              <FileCode2 className="h-7 w-7 text-secondary" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone={peek.error ? 'error' : peek.locked ? 'warn' : 'ok'}>{containerBadge(peek.container)}</StatusBadge>
              <span className="truncate font-ui text-[11px] text-dim">{sourceFileName(arrival)}</span>
            </div>
            <div className="truncate text-[14.5px] font-semibold text-ink">
              {peek.about ? `${peek.about.label}: ${showName(peek.about.title)}` : peek.protection === 'password' ? 'Password-protected export' : peek.protection === 'vault' ? 'Locked with a vault key' : 'Export package'}
            </div>
            <div className="text-[12px] text-dim">
              {peek.protection === 'password' ? 'password encrypted' : peek.protection === 'vault' ? 'locked with vault key' : 'unencrypted'}
              {' · '}v{peek.version} · saved {savedDate}
              {peek.fileCount > 0 ? ` · ${peek.fileCount} attachment${peek.fileCount === 1 ? '' : 's'}` : ''}
            </div>
          </div>
        </div>

        {peek.error && <AlertBox>{peek.error}</AlertBox>}
        {Boolean(peek.missingFiles?.length) && <AlertBox>{`These files aren't in the export or in its folder: ${peek.missingFiles?.join(', ')}`}</AlertBox>}

        {hasRawJsonFallback && (
          <div className="flex flex-col gap-2 border border-line/60 tone-panel-40 p-3">
            <div className="font-label text-[10.5px] font-bold caps-18 text-accent-soft">Pick a kind for raw JSON</div>
            <BrowsePick
              value={chosenTargetKind || null}
              placeholder="Select target kind…"
              clearable={false}
              onChange={(v) => v && void handleTargetKindPick(v)}
              options={importableSections.map((s) => ({ value: s.kind, label: s.plural, group: 'Kinds' }))}
            />
          </div>
        )}

        {peek.locked && peek.protection === 'password' && (
          <form
            className="flex flex-col gap-2.5 border border-line/60 tone-panel-40 p-3"
            onSubmit={(e) => {
              e.preventDefault()
              void handlePasswordUnlock()
            }}
          >
            <div className="flex items-center gap-2 font-label text-[10.5px] font-bold caps-18 text-accent-soft">
              <KeyRound className="h-3.5 w-3.5" />
              Enter password to inspect and import
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  autoFocus
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Export password"
                  className="pr-9"
                />
                <button
                  type="button"
                  title={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-dim hover:text-ink"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button type="submit" variant="primary" icon={busy ? <Loader2 className="animate-spin" /> : <Unlock />} disabled={busy || !password}>
                Unlock
              </Button>
            </div>
            {unlockError && <AlertBox>{unlockError}</AlertBox>}
          </form>
        )}

        {peek.locked && peek.protection === 'vault' && (
          <div className="flex flex-col gap-2.5 border border-line/60 tone-panel-40 p-3">
            {peek.wrongVaultKey ? (
              <AlertBox className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>This export was sealed with a different Seven vault key and cannot be decrypted here.</span>
              </AlertBox>
            ) : !vault.configured ? (
              <AlertBox>This export requires your local Seven vault key, but no vault is configured on this device.</AlertBox>
            ) : (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void handleVaultUnlock()
                }}
              >
                <div className="flex items-center gap-2 font-label text-[10.5px] font-bold caps-18 text-accent-soft">
                  <Lock className="h-3.5 w-3.5" />
                  Unlock your vault to inspect and import
                </div>
                <div className="flex gap-2">
                  <Input
                    autoFocus
                    type="password"
                    value={vaultPassphrase}
                    onChange={(e) => setVaultPassphrase(e.target.value)}
                    placeholder="Vault passphrase"
                  />
                  <Button type="submit" variant="primary" disabled={busy || !vaultPassphrase}>
                    Unlock vault
                  </Button>
                </div>
                {unlockError && <AlertBox>{unlockError}</AlertBox>}
              </form>
            )}
          </div>
        )}

        {!peek.locked && !peek.error && peek.items.length > 0 && (
          <div className="flex flex-col gap-2">
            {conflicts.length > 0 && (
              <div className="flex flex-col gap-2 border border-warn/55 bg-warn/10 p-3 font-ui">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" />
                    <div className="flex flex-col gap-0.5">
                      <span className="text-[12px] font-semibold text-ink">
                        {conflicts.length === 1
                          ? '1 item in this import already exists in your library'
                          : `${conflicts.length} items in this import already exist in your library`}
                      </span>
                      <span className="text-[11px] text-dim">
                        Choose per item below: <strong className="text-ink">Import as 2nd copy</strong> (keep both),{' '}
                        <strong className="text-ink">Overwrite original</strong> (update existing), or{' '}
                        <strong className="text-ink">Don&apos;t import</strong> (skip).
                      </span>
                    </div>
                  </div>
                </div>
                {conflicts.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-warn/25 pt-2 text-[11px]">
                    <span className="text-dim">Set all {conflicts.length} existing items to:</span>
                    <Button size="sm" variant="secondary" onClick={() => applyAllConflicts('copy')}>
                      Import as 2nd copy
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => applyAllConflicts('replace')}>
                      Overwrite original
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => applyAllConflicts('skip')}>
                      Don&apos;t import
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-[10.5px] font-bold caps-18 text-accent-soft">
                Primary &amp; Linked Content ({mainItems.length} {mainItems.length === 1 ? 'item' : 'items'})
              </span>
              <span className="font-data text-[10.5px] text-dim">
                {[
                  actionCounts.copies > 0 ? `${actionCounts.copies} new/copy` : '',
                  actionCounts.replaces > 0 ? `${actionCounts.replaces} overwrite` : '',
                  actionCounts.skipped > 0 ? `${actionCounts.skipped} skipped` : ''
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </div>

            <div className="max-h-[42vh] overflow-y-auto border border-line/60 tone-panel-30 divide-y divide-line/30">
              {mainItems.map((item) => {
                const blocked = !item.importable || item.missingModule
                const currentMode = resolutions[item.index] ?? item.resolution
                const tone = kindToneStyle(item.kind)
                const subtitleParts = [item.label]
                if (item.isDependency) subtitleParts.push('linked dependency')
                if (blocked) subtitleParts.push(item.missingModule ? 'module unavailable' : 'read-only kind')
                const outcome = resolutionOutcome(item, currentMode)

                return (
                  <ListRow
                    key={`${item.index}:${item.kind ?? 'unknown'}:${item.id}`}
                    active={!blocked && currentMode !== 'skip'}
                    onClick={() => {}}
                    title={
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className={`border px-1.5 py-0.5 font-label text-[9px] font-bold caps-10 ${tone.badge}`}>
                          {item.label}
                        </span>
                        <span>{showName(item.title)}</span>
                        {item.exists && !blocked && <StatusBadge tone="warn">Already exists</StatusBadge>}
                      </span>
                    }
                    subtitle={subtitleParts.join(' · ')}
                  >
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                      {blocked ? (
                        <StatusBadge tone="warn">{item.missingModule ? 'Missing module' : 'Cannot import'}</StatusBadge>
                      ) : (
                        <>
                          <Segmented
                            value={currentMode}
                            options={itemOptions(item)}
                            onChange={(nextMode) => setResolutions((prev) => ({ ...prev, [item.index]: nextMode }))}
                          />
                          <span className={`text-[10.5px] ${outcome.tone}`}>{outcome.text}</span>
                        </>
                      )}
                    </div>
                  </ListRow>
                )
              })}
            </div>

            {coreItems.length > 0 && (
              <div className="border border-line/50 tone-well-45">
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <button
                    type="button"
                    onClick={() => setCoreOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-left text-[12px] text-dim hover:text-ink cursor-pointer"
                  >
                    {coreOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                    <span>
                      <strong className="text-ink">{coreItems.length}</strong> built-in core rule definitions (Stats, Slots, Damage Types, Checks)
                    </span>
                  </button>
                  {coreItems.some((c) => c.exists) && (
                    <Button size="sm" variant="ghost" onClick={skipAllExistingCore}>
                      Skip existing core defs
                    </Button>
                  )}
                </div>
                {coreOpen && (
                  <div className="max-h-56 overflow-y-auto border-t border-line/35 divide-y divide-line/25">
                    {coreItems.map((item) => {
                      const blocked = !item.importable || item.missingModule
                      const currentMode = resolutions[item.index] ?? item.resolution
                      return (
                        <div key={`${item.index}:${item.kind}:${item.id}`} className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11.5px]">
                          <span className="truncate text-ink">
                            <span className="text-dim">{item.label}:</span> {showName(item.title)}
                          </span>
                          {!blocked && (
                            <Segmented
                              value={currentMode}
                              options={itemOptions(item)}
                              onChange={(nextMode) => setResolutions((prev) => ({ ...prev, [item.index]: nextMode }))}
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {needsTargetWorld && !peek.locked && shownText === null && (
          <div className="flex flex-col gap-1.5 border border-line/60 tone-panel-40 p-3">
            <div className="font-label text-[10.5px] font-bold caps-18 text-accent-soft">Destination world</div>
            {worlds.length > 0 ? (
              <BrowsePick
                value={targetWorld || null}
                placeholder="Choose destination world…"
                clearable={false}
                onChange={(v) => v && setTargetWorld(v)}
                options={worlds.map((w) => ({ value: w.id, label: w.name, group: 'Worlds' }))}
              />
            ) : (
              <AlertBox>Create a world first before importing world factions, places, lore, events, or NPCs.</AlertBox>
            )}
          </div>
        )}

        {where && hasLooseFiles && !peek.locked && shownText === null && peek.items.length > 0 && (
          <SaveLocationFields
            value={where}
            onChange={setWhere}
            rememberLabel="Put imported files here from now on"
            hint="Attached files and assets from this import go in a folder here. Pages and character sheets go straight into your library."
          />
        )}

        {canKeepPicture && !peek.locked && shownText === null && (
          <div className="pt-1">
            <Toggle checked={keepPicture} onChange={setKeepPicture} label="Keep the picture in Files too" />
          </div>
        )}

        {shownText !== null && <Textarea value={shownText} readOnly rows={8} mono className="mt-1" />}
      </div>
    </Modal>
  )
}
