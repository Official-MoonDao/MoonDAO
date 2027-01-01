import { Storage, type Bucket } from '@google-cloud/storage'

function initStorageBucket(): Bucket | null {
  try {
    if (!process.env.GCS_CREDENTIALS) {
      throw new Error('GCS_CREDENTIALS environment variable is not set')
    }
    const credentials = JSON.parse(
      Buffer.from(process.env.GCS_CREDENTIALS, 'base64').toString('utf-8')
    )
    if (!process.env.GCS_BUCKET_NAME) {
      throw new Error('GCS_BUCKET_NAME environment variable is not set')
    }
    return new Storage({ credentials }).bucket(process.env.GCS_BUCKET_NAME)
  } catch (initError) {
    console.error('❌ GCS initialization failed:', initError)
    return null
  }
}

/** The app's upload bucket, or null when storage is not configured. Server only. */
export const storageBucket = initStorageBucket()
