import { useEffect, useState } from 'react'
import styles from './Referral.module.css'

/** A citizen's invite link as a QR code they can show or download. */
export default function InviteQrCode({ link, name }: { link: string; name: string }) {
  const [image, setImage] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!link) return
    let cancelled = false
    setFailed(false)
    import('qrcode')
      // Large, so the downloaded file prints cleanly on a flyer or badge.
      .then(({ default: QRCode }) =>
        QRCode.toDataURL(link, { width: 1024, margin: 2, errorCorrectionLevel: 'M' })
      )
      .then((url) => {
        if (!cancelled) setImage(url)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [link])

  return (
    <div className={styles.code}>
      <div className={styles.square}>
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={`QR code for ${name}'s invite link`} />
        ) : (
          <span role="status">
            {failed ? 'The QR code could not be made. Your link still works.' : 'Making your code…'}
          </span>
        )}
      </div>
      {image && (
        <a href={image} download="moondao-invite-qr.png" className={styles.quiet}>
          Download QR code
        </a>
      )}
    </div>
  )
}
