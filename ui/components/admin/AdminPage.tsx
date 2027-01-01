import { useRouter } from 'next/router'
import { ReactNode } from 'react'
import { useIsExecutive } from '@/lib/operator/useIsExecutive'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { useChainDefault } from '@/lib/thirdweb/hooks/useChainDefault'
import DirectoryShell from '../directory/DirectoryShell'
import WebsiteHead from '../layout/Head'
import { NoticeFooter } from '../layout/NoticeFooter'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './Admin.module.css'

type AdminPageProps = {
  title: string
  intro: string
  /** For the browser tab and link previews. */
  description: string
  /** What someone signed out is asked to do. */
  signIn: string
  /** Who may see the page, for someone who may not. */
  notAllowed: string
  children: ReactNode
}

/**
 * Frame and gate for the team's pages: the `OPERATORS` allowlist, checked on the server.
 * The gate only hides the page. The API behind each one checks again.
 */
export default function AdminPage({
  title,
  intro,
  description,
  signIn,
  notAllowed,
  children,
}: AdminPageProps) {
  useChainDefault()
  const router = useRouter()
  const { authenticated, login } = usePrivyAccount()
  const { isExecutive, status, lastError } = useIsExecutive()

  const renderBody = () => {
    if (!authenticated) {
      return (
        <div className={styles.gate}>
          <p>{signIn}</p>
          <button type="button" className={home.button} onClick={() => login()}>
            Sign in
          </button>
        </div>
      )
    }
    if (status === 'loading' || status === 'idle') {
      return (
        <p className={styles.gate} role="status">
          Checking your access…
        </p>
      )
    }
    if (status === 'error') {
      return (
        <div className={styles.gate} role="alert">
          <p>
            Your access could not be checked{lastError ? ` (${lastError})` : ''}. This does not mean
            you don’t have it.
          </p>
          <button type="button" className={home.ghost} onClick={() => router.reload()}>
            Reload the page
          </button>
        </div>
      )
    }
    if (!isExecutive) return <p className={styles.gate}>{notAllowed}</p>
    return children
  }

  return (
    <>
      <WebsiteHead title={title} description={description} />
      <DirectoryShell title={title} intro={intro} artwork="/assets/home-print/map-lines.webp">
        {renderBody()}
      </DirectoryShell>
      <NoticeFooter isFullwidth />
    </>
  )
}
