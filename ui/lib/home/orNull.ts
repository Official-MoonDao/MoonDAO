const TIMEOUT_MS = 10_000

/** Resolves to null when a read fails or hangs, so one slow source cannot hold up the page. */
export async function orNull<T>(read: Promise<T>, label: string): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('timed out')), TIMEOUT_MS)
  })
  try {
    return await Promise.race([read, timeout])
  } catch (error) {
    console.error(`Homepage: ${label} unavailable`, error)
    return null
  } finally {
    clearTimeout(timer)
  }
}
