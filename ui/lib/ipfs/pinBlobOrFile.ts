import toast from 'react-hot-toast'
import { IPFS_GATEWAY } from '../../const/config'
import { compressImageForUpload } from '../utils/images'

interface PinResponse {
  cid: string
  url: string
}

type PinOptions = {
  /** Skips the error toasts, for screens that show the rejection themselves. */
  silent?: boolean
  /** Privy token. Lets a pin work before the NextAuth session cookie exists. */
  accessToken?: string | null
}

export async function pinBlobOrFile(
  blob: Blob | File,
  pinUrl: string = '/api/ipfs/pin',
  { silent = false, accessToken }: PinOptions = {}
): Promise<PinResponse> {
  const notify = (message: string) => {
    if (!silent) toast.error(message, { duration: 10000 })
  }

  try {
    // Compress images that exceed Vercel's 4.5 MB payload limit
    const fileToUpload = await compressImageForUpload(blob)

    const imageFormData = new FormData()
    imageFormData.append('file', fileToUpload)

    const pin = await fetch(pinUrl, {
      method: 'POST',
      credentials: 'include',
      ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
      body: imageFormData,
    })

    if (pin.status === 401) {
      console.error('❌ Authentication failed (401)')
      notify('Authentication failed. Please try logging in again.')
      return Promise.reject(new Error('Authentication failed (401). Please try logging in again.'))
    }

    if (!pin.ok) {
      const errorText = await pin.text()
      console.error('❌ API error:', pin.status, errorText)
      notify(`Upload failed: ${pin.status} ${errorText}`)
      return Promise.reject(new Error(`HTTP ${pin.status}: ${errorText}`))
    }

    const response = await pin.json()

    const { cid } = response
    if (!cid) {
      console.error('❌ No CID in response:', response)
      notify('No CID returned from IPFS upload')
      return Promise.reject(new Error('No CID in response'))
    }

    const url = `${IPFS_GATEWAY}${cid}`

    return { cid, url }
  } catch (err: any) {
    console.error('❌ pinBlobOrFile failed:', err)
    notify(`Error pinning file to IPFS: ${err.message}`)
    return Promise.reject(err)
  }
}
