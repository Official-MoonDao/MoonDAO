// Team Image Generator
import html2canvas from 'html2canvas-pro'
import { useEffect, useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import FileInput from '../layout/FileInput'
import IPFSRenderer from '../layout/IPFSRenderer'
import home from '../home/citizen/CitizenHome.module.css'
import form from '../layout/Form.module.css'
import styles from './TeamImageGenerator.module.css'

/** Width and height of the saved picture. */
const SIZE = 400

/** The flag on screen, as a file. */
async function takePicture(flag: HTMLElement): Promise<File> {
  // The flag is narrower than the picture on a phone, so scale it up to fill it.
  const width = flag.offsetWidth
  const canvas = await html2canvas(flag, { width, height: width, scale: SIZE / width })
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('The picture came out empty')
  return new File([blob], 'teamPic.png', { type: 'image/png' })
}

function Flag({ image }: { image: string }) {
  return (
    <div className={styles.picture}>
      <div
        id="teamPic"
        className={styles.flag}
        style={{ backgroundImage: "url('/moondao-team-flag.png')" }}
      >
        <div
          id="user-image"
          className={styles.print}
          style={{ backgroundImage: `url('${image}')` }}
        />
      </div>
    </div>
  )
}

/** Picks a team's picture and hands it over as it will be shown. */
export function ImageGenerator({ currImage, setImage, nextStage }: any) {
  const [inputImage, setInputImage] = useState<File>()
  const [isReplacing, setIsReplacing] = useState(false)
  const [isSaving, setIsSaving] = useState(false)

  const inputImageUrl = useMemo(
    () => (inputImage ? URL.createObjectURL(inputImage) : undefined),
    [inputImage]
  )

  useEffect(() => {
    return () => {
      if (inputImageUrl) URL.revokeObjectURL(inputImageUrl)
    }
  }, [inputImageUrl])

  function handleNewFile(file: File | undefined) {
    setInputImage(file)
    if (file) setIsReplacing(false)
  }

  async function submitImage() {
    if (inputImage) {
      const flag = document.getElementById('teamPic')
      if (!flag) return console.error('teamPic is not defined')

      setIsSaving(true)
      try {
        setImage(await takePicture(flag))
      } catch (error) {
        console.error('Failed to make the team picture:', error)
        toast.error("The picture didn't work. Try again, or choose another one.")
        setIsSaving(false)
        return
      }
      setIsSaving(false)
    }
    nextStage()
  }

  // Uploading a replacement for an existing image
  const showUploader = !inputImage && (!currImage || isReplacing)

  if (showUploader) {
    return (
      <div className={styles.stack}>
        <FileInput
          file={inputImage}
          setFile={handleNewFile}
          noBlankImages
          accept="image/png, image/jpeg, image/webp, image/gif"
          acceptText="PNG, JPEG, WebP or GIF"
        />
        {currImage ? (
          <button type="button" className={form.quiet} onClick={() => setIsReplacing(false)}>
            Keep the current picture
          </button>
        ) : (
          <Flag image="/assets/image-placeholder.svg" />
        )}
      </div>
    )
  }

  return (
    <div className={styles.stack}>
      {inputImage && inputImageUrl ? (
        <Flag image={inputImageUrl} />
      ) : (
        <div className={styles.picture}>
          <div id="teamPic" className={styles.current}>
            <IPFSRenderer
              src={currImage}
              width={SIZE}
              height={SIZE}
              alt="Your team's picture now"
            />
          </div>
        </div>
      )}
      <div className={`${form.actions} ${styles.actions}`}>
        <button
          type="button"
          className={home.ghost}
          disabled={isSaving}
          onClick={() => {
            if (inputImage) {
              setInputImage(undefined)
            } else {
              setIsReplacing(true)
            }
          }}
        >
          Change picture
        </button>
        <button type="button" className={home.button} disabled={isSaving} onClick={submitImage}>
          {isSaving ? 'Saving the picture…' : 'Continue'}
        </button>
      </div>
    </div>
  )
}
