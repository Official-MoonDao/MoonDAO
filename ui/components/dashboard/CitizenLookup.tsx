import { useContext } from 'react'
import CitizenContext from '@/lib/citizen/citizen-context'
import DirectoryShell from '@/components/directory/DirectoryShell'
import home from '@/components/home/citizen/CitizenHome.module.css'

type CitizenLookupProps = {
  /** The page's own title, so it doesn't change once the answer is in. */
  title: string
  artwork: string
  focus?: string
}

/**
 * For pages only Citizens can use, while we find out if the visitor is one, and
 * when we couldn't. A lookup that failed must not read as "you're not a Citizen".
 */
export default function CitizenLookup({ title, artwork, focus }: CitizenLookupProps) {
  const { lookupFailed, isLoading, retryLookup } = useContext(CitizenContext)
  return (
    <DirectoryShell title={title} artwork={artwork} focus={focus}>
      {lookupFailed && !isLoading ? (
        <div role="alert">
          <p className="mb-5 max-w-[46ch]">
            We couldn&apos;t check your Citizenship. This is usually brief, and nothing is lost.
          </p>
          <button
            type="button"
            className={home.button}
            onClick={() => (retryLookup ? void retryLookup() : window.location.reload())}
          >
            Try again
          </button>
        </div>
      ) : (
        <p role="status">Checking your Citizenship…</p>
      )}
    </DirectoryShell>
  )
}
