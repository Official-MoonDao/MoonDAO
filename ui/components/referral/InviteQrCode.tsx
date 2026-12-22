import { useEffect, useState } from 'react'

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
    <div className="flex flex-col items-center gap-3">
      <div className="flex aspect-square w-48 items-center justify-center overflow-hidden rounded-2xl bg-white p-1">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={`QR code for ${name}'s invite link`} className="h-full w-full" />
        ) : (
          <span className="px-4 text-center text-sm text-slate-600">
            {failed ? 'The QR code could not be made. Your link still works.' : 'Making your code'}
          </span>
        )}
      </div>
      {image && (
        <a
          href={image}
          download="moondao-invite-qr.png"
          className="rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-white/20"
        >
          Download QR code
        </a>
      )}
    </div>
  )
}
