import { FRAME_BOUNDS } from '@shared/themeLook'
import { Segmented } from '../../ui'
import { BORDER_PLACEMENTS, detectBorderPlacement, outsetForPlacement } from './EdgeTiling'
import { PictureTune } from './PictureTune'
import { SidesField, type Sides } from './SidesField'
import { SliceView } from './SliceView'
import { InspectorSection, PropRow } from './InspectorSection'
import { withKey, type SectionProps } from './edit'

const ZERO_SIDES: Sides = [0, 0, 0, 0]

export function PanelFrameEditor({ draft, set }: Pick<SectionProps, 'draft' | 'set'>) {
  const images = draft.images
  const frame = images.frame
  const outset = frame?.outset ?? ZERO_SIDES
  const placement = frame ? detectBorderPlacement(frame.width, outset) : 'centered'
  return (
    <div className="flex flex-col gap-1.5">
      <PictureTune
        label="Frame image"
        value={frame?.image}
        options={{ what: 'a frame picture' }}
        onChange={(image) =>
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
        }
      />
      {frame && (
        <div className="flex flex-wrap items-start gap-3 border-l border-line/30 pl-2">
          <SliceView
            asset={frame.image}
            slice={frame.slice}
            onChange={(slice) => set({ images: { ...images, frame: { ...frame, slice } } })}
          />
          <div className="flex min-w-56 flex-1 flex-col gap-1.5">
            <PropRow label="Placement" hint="Outside draws around the panel instead of pushing over content.">
              <Segmented
                value={placement}
                options={BORDER_PLACEMENTS}
                onChange={(p) => set({ images: { ...images, frame: { ...frame, outset: outsetForPlacement(frame.width, p) } } })}
              />
            </PropRow>
            <PropRow label="Slice (px)" hint="Corner size in the source image.">
              <SidesField value={frame.slice} min={FRAME_BOUNDS.slice.min} max={FRAME_BOUNDS.slice.max} onChange={(slice) => set({ images: { ...images, frame: { ...frame, slice } } })} />
            </PropRow>
            <PropRow label="Width (px)">
              <SidesField value={frame.width} min={FRAME_BOUNDS.width.min} max={FRAME_BOUNDS.width.max} onChange={(width) => set({ images: { ...images, frame: { ...frame, width } } })} />
            </PropRow>
            <PropRow label="Outset (px)" hint="Pushes border outward so it doesn't crowd inner padding.">
              <SidesField value={outset} min={FRAME_BOUNDS.width.min} max={FRAME_BOUNDS.width.max} onChange={(nextOutset) => set({ images: { ...images, frame: { ...frame, outset: nextOutset } } })} />
            </PropRow>
          </div>
        </div>
      )}
    </div>
  )
}

export function TexturesSection({ draft, set }: SectionProps) {
  const images = draft.images
  return (
    <InspectorSection title="Textures & divider" hint="Small repeating tiles under theme colours.">
      <PictureTune label="Ground" hint="Behind everything." value={images.ground} options={{ what: 'a ground texture' }} onChange={(id) => set({ images: withKey(images, 'ground', id) })} />
      <PictureTune label="Surfaces" hint="On panels, cards and records." value={images.surface} options={{ what: 'a surface texture' }} onChange={(id) => set({ images: withKey(images, 'surface', id) })} />
      <PictureTune label="Divider" hint="Repeated along rules in documents." value={images.divider} options={{ what: 'a divider picture' }} onChange={(id) => set({ images: withKey(images, 'divider', id) })} />
    </InspectorSection>
  )
}

export function PanelFrameSection({ draft, set }: SectionProps) {
  return (
    <InspectorSection title="Panel frame" hint="9-slice image border for panels. Use Outside or Centered so borders don't crush content.">
      <PanelFrameEditor draft={draft} set={set} />
    </InspectorSection>
  )
}

export function PicturesPage(props: SectionProps) {
  return (
    <>
      <TexturesSection {...props} />
      <PanelFrameSection {...props} />
    </>
  )
}
