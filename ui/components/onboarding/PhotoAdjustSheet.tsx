import { useState } from 'react'
import type { SquareCropArea } from '@/lib/onboarding/cropGeometry'
import { useObjectUrl } from '@/lib/onboarding/useObjectUrl'
import SiteDialog from '@/components/layout/SiteDialog'
import ImageCropper from './ImageCropper'
import FlowButton from './flow/FlowButton'
import styles from './Pass.module.css'

interface PhotoAdjustSheetProps {
  photo: File
  initialCrop?: SquareCropArea
  onDone: (crop?: SquareCropArea) => void
  onRemove: () => void
  onClose: () => void
}

export default function PhotoAdjustSheet({
  photo,
  initialCrop,
  onDone,
  onRemove,
  onClose,
}: PhotoAdjustSheetProps) {
  const [crop, setCrop] = useState(initialCrop)
  const imageUrl = useObjectUrl(photo)

  return (
    <SiteDialog
      id="adjust-photo"
      title="Adjust photo"
      intro="Drag to move it. Drag a corner to resize it."
      onClose={onClose}
      footer={
        <div className={styles.sheetActions}>
          <FlowButton variant="small" onClick={onRemove}>
            Remove photo
          </FlowButton>
          <FlowButton onClick={() => onDone(crop)}>Done</FlowButton>
        </div>
      }
    >
      {/* Room for the corner handles, which stick out over the edge. */}
      <div className={styles.crop}>
        {imageUrl && <ImageCropper imageUrl={imageUrl} crop={crop} onChange={setCrop} />}
      </div>
    </SiteDialog>
  )
}
