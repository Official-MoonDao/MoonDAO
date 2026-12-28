import { useEffect, useState } from 'react'

/** An object URL for `file`, revoked when the file changes or the component unmounts. */
export function useObjectUrl(file?: Blob): string | undefined {
  const [url, setUrl] = useState<string>()

  useEffect(() => {
    if (!file) return
    const nextUrl = URL.createObjectURL(file)
    setUrl(nextUrl)
    return () => {
      URL.revokeObjectURL(nextUrl)
      setUrl(undefined)
    }
  }, [file])

  return url
}
