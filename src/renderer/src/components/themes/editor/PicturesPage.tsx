import { useState } from 'react'
import { FRAME_BOUNDS } from '@shared/themeLook'
import { Segmented, type VectorLinkMode } from '../../ui'
import { inferVectorLinkMode } from '../../ui/VectorField'
import { PictureField } from '../../pictures/PictureField'
import { BORDER_PLACEMENTS, detectBorderPlacement, outsetForPlacement } from './EdgeTiling'
import { SidesField, type Sides } from './SidesField'
import { SliceView } from './SliceView'
import { InspectorSection, PropRow } from './InspectorSection'
import { matchesSectionQuery } from './searchIndex'
import { withKey, type SectionProps } from './edit'

const ZERO_SIDES: Sides = [0, 0, 0, 0]

export function PanelFrameEditor({
  draft,
  set,
  readOnly = false
}: Pick<SectionProps, 'draft' | 'set' | 'readOnly'>) {
  const images = draft.images
  const frame = images.frame
  const outset = frame?.outset ?? ZERO_SIDES
  const placement = frame ? detectBorderPlacement(frame.width, outset) : 'centered'
  const [sliceMode, setSliceMode] = useState<VectorLinkMode>(() => inferVectorLinkMode(frame?.slice ?? [30, 30, 30, 30], true, true))

  const setFrameImage = (image: string | null) =>
    !readOnly &&
    set({
      images: {
        ...images,
        frame: image
          ? {
              slice: frame?.slice ?? [30, 30, 30, 30],
              width: frame?.width ?? [12, 12, 12, 12],
              outset: frame?.outset ?? [6, 6, 6, 6],
              image
            }
          : undefined
      }
    })

  if (!frame) {
    return (
      <div className="flex max-w-sm flex-col items-center justify-center gap-2 border border-dashed border-line/50 tone-panel-40 p-5">
        <span className="font-ui text-[11.5px] text-dim">No 9-slice panel frame set</span>
        <PictureField
          compact
          label="Pick frame image"
          disabled={readOnly}
          value={null}
          options={{ what: 'a frame picture' }}
          onChange={setFrameImage}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-start gap-4">
      <div className="flex w-56 shrink-0 flex-col gap-1.5">
        <SliceView
          asset={frame.image}
          slice={frame.slice}
          linkMode={sliceMode}
          onLinkModeChange={setSliceMode}
          disabled={readOnly}
          className="max-w-none"
          onChange={(slice) => !readOnly && set({ images: { ...images, frame: { ...frame, slice } } })}
        />
        <PictureField
          compact
          label="Frame image"
          disabled={readOnly}
          value={frame.image}
          options={{ what: 'a frame picture' }}
          onChange={setFrameImage}
        />
      </div>

      <div className="flex min-w-[240px] max-w-md flex-1 flex-col gap-2">
        <PropRow label="Placement" hint="Where the frame sits relative to the panel border.">
          <Segmented
            value={placement}
            options={BORDER_PLACEMENTS}
            onChange={(p) => !readOnly && set({ images: { ...images, frame: { ...frame, outset: outsetForPlacement(frame.width, p) } } })}
          />
        </PropRow>
        <PropRow label="Slice (px)" hint="Corner inset in source pixels (also draggable on the preview).">
          <SidesField
            value={frame.slice}
            description="Corner slice"
            mode={sliceMode}
            onModeChange={setSliceMode}
            min={FRAME_BOUNDS.slice.min}
            max={FRAME_BOUNDS.slice.max}
            onChange={(slice) => !readOnly && set({ images: { ...images, frame: { ...frame, slice } } })}
          />
        </PropRow>
        <PropRow label="Width (px)" hint="Rendered frame thickness.">
          <SidesField
            value={frame.width}
            description="Frame width"
            min={FRAME_BOUNDS.width.min}
            max={FRAME_BOUNDS.width.max}
            onChange={(width) => !readOnly && set({ images: { ...images, frame: { ...frame, width } } })}
          />
        </PropRow>
        <PropRow label="Outset (px)" hint="How far the frame extends outside the panel.">
          <SidesField
            value={outset}
            description="Frame outset"
            min={FRAME_BOUNDS.width.min}
            max={FRAME_BOUNDS.width.max}
            onChange={(nextOutset) => !readOnly && set({ images: { ...images, frame: { ...frame, outset: nextOutset } } })}
          />
        </PropRow>
      </div>
    </div>
  )
}

export function TexturesSection({ draft, set, readOnly = false, query }: SectionProps) {
  if (!matchesSectionQuery(query, 'textures divider ground surface tile pattern image')) return null
  const images = draft.images
  return (
    <InspectorSection title="Textures & divider" hint="Small repeating tiles under theme colours. Click any tile to pick, upload, or generate.">
      <div className="flex flex-wrap gap-1.5">
        <div data-setting="Ground texture" data-changed={images.ground !== undefined}>
          <PictureField
            compact
            label="Ground"
            disabled={readOnly}
            value={images.ground ?? null}
            options={{ what: 'a ground texture' }}
            onChange={(id) => !readOnly && set({ images: withKey(images, 'ground', id ?? undefined) })}
          />
        </div>
        <div data-setting="Surface texture" data-changed={images.surface !== undefined}>
          <PictureField
            compact
            label="Surfaces"
            disabled={readOnly}
            value={images.surface ?? null}
            options={{ what: 'a surface texture' }}
            onChange={(id) => !readOnly && set({ images: withKey(images, 'surface', id ?? undefined) })}
          />
        </div>
        <div data-setting="Divider picture" data-changed={images.divider !== undefined}>
          <PictureField
            compact
            label="Divider"
            disabled={readOnly}
            value={images.divider ?? null}
            options={{ what: 'a divider picture' }}
            onChange={(id) => !readOnly && set({ images: withKey(images, 'divider', id ?? undefined) })}
          />
        </div>
      </div>
    </InspectorSection>
  )
}

export function PanelFrameSection({ draft, set, readOnly = false, query }: SectionProps) {
  if (!matchesSectionQuery(query, 'panel frame 9-slice border image slice width outset')) return null
  return (
    <InspectorSection title="Panel frame" hint="9-slice image border for panels.">
      <PanelFrameEditor draft={draft} set={set} readOnly={readOnly} />
    </InspectorSection>
  )
}

export function PicturesPage(props: SectionProps) {
  return (
    <>
      <PanelFrameSection {...props} />
      <TexturesSection {...props} />
    </>
  )
}
