import { useEffect, useState } from 'react'
import type { CellPreview } from '@shared/game/subdivision'
import { MapCells } from '@shared/game/cells/MapCells'
import type { MapData } from '@shared/maps'
import { engine } from '../../lib/ipc'
import { failed } from '../../lib/notify'
import { Button } from '../ui'
import { CellLossesChip, TEMPLATE_LOSS_NOTE } from './tools/cellTools'

/** Reviewing a file's cells on the canvas before importing it over a map: the file read over the map as it is then (`latest`), with its cells. */
export function useImportCellReview(latest: () => MapData, file: string | null) {
  const [preview, setPreview] = useState<CellPreview | null>(null)
  useEffect(() => {
    if (!file) return
    let live = true
    setPreview(null)
    engine('maps.previewCells', { map: latest(), file }).then(
      (result) => {
        if (live) setPreview(result)
      },
      failed('Could not read the map file')
    )
    return () => {
      live = false
    }
    // The map is read once per file; edits to the open map don't re-read the file.
  }, [file])
  return { file, preview }
}

export type ImportCellReview = ReturnType<typeof useImportCellReview>

/** The import review's controls: the file, its cells, what goes with the map's old cells, Import map and Cancel. */
export function ImportCellReviewBar({ review, onImported, onCancel }: { review: ImportCellReview; onImported(map: MapData): void; onCancel(): void }) {
  const [busy, setBusy] = useState(false)
  const { file, preview } = review
  if (!file) return null
  const name = file.split(/[\\/]/).pop() ?? file
  const importIt = async () => {
    if (!preview || busy) return
    setBusy(true)
    try {
      onImported(await engine('maps.import', { path: file, map: preview.map.id, subdivision: preview.subdivision }))
    } catch (err) {
      failed('Could not import the map')(err)
      setBusy(false)
    }
  }
  return (
    <>
      <span className="truncate font-data text-[11px] font-semibold text-accent">Importing {name}</span>
      {!preview ? (
        <span className="font-data text-[11px] text-faint">Reading…</span>
      ) : (
        <>
          <span className="font-data text-[11px] text-dim">{MapCells.from(preview.subdivision).count} cells</span>
          <CellLossesChip losses={preview.conflicts} note={TEMPLATE_LOSS_NOTE} />
        </>
      )}
      <Button size="sm" variant="primary" disabled={!preview || busy} onClick={() => void importIt()}>
        Import map
      </Button>
      <Button size="sm" variant="ghost" disabled={busy} onClick={onCancel}>
        Cancel
      </Button>
    </>
  )
}
