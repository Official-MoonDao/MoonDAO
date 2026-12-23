import toast from 'react-hot-toast'
import { IPFS_GATEWAY } from '../../const/config'
import { compressImageForUpload } from '../utils/images'

interface PinResponse {
  cid: string
  url: string
}

// Callers show these as they are. What the server said goes to the console.
const SIGN_IN_AGAIN = 'Your session expired. Sign in again, then retry the upload.'
const UPLOAD_FAILED = 'The upload did not go through. Try again.'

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

  const fail = (message: string): never => {
    notify(message)
    throw new Error(message)
  }

  let pin: Response
  let body: any
  try {
    // Compress images that exceed Vercel's 4.5 MB payload limit
    const fileToUpload = await compressImageForUpload(blob)

    const imageFormData = new FormData()
    imageFormData.append('file', fileToUpload)

    pin = await fetch(pinUrl, {
      method: 'POST',
      credentials: 'include',
      ...(accessToken ? { headers: { Authorization: `Bearer ${accessToken}` } } : {}),
      body: imageFormData,
    })
    body = pin.ok ? await pin.json() : await pin.text()
  } catch (err) {
    console.error('pinBlobOrFile failed:', err)
    return fail(UPLOAD_FAILED)
  }

  if (!pin.ok) {
    console.error('pinBlobOrFile: API error', pin.status, body)
    return fail(pin.status === 401 ? SIGN_IN_AGAIN : UPLOAD_FAILED)
  }

  const cid = body?.cid
  if (!cid) {
    console.error('pinBlobOrFile: no CID in response', body)
    return fail(UPLOAD_FAILED)
  }

  return { cid, url: `${IPFS_GATEWAY}${cid}` }
}
