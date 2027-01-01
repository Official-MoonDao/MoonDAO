import { ChevronDownIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'
import toast from 'react-hot-toast'
import { usePrivy } from '@/lib/wallet/hooks'
import form from '../layout/Form.module.css'
import styles from './Wallet.module.css'

type LinkedAccount = {
  type?: string
  walletClientType?: string
  subject?: string
  address?: string
  number?: string
}

type Method = {
  name: string
  /** What Privy calls this kind of account. */
  types: string[]
  link: () => unknown
  unlink: (id: string) => Promise<unknown>
  /** What Privy needs to remove it. */
  id: (account: LinkedAccount) => string | undefined
}

const bySubject = (account: LinkedAccount) => account.subject

export function LinkAccounts({ user }: { user: { linkedAccounts?: unknown[] } | null }) {
  const [open, setOpen] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  const privy = usePrivy()

  const methods: Method[] = [
    {
      name: 'Discord',
      types: ['discord_oauth', 'discord'],
      link: privy.linkDiscord,
      unlink: privy.unlinkDiscord,
      id: bySubject,
    },
    {
      name: 'Another wallet',
      types: ['wallet'],
      link: privy.linkWallet,
      unlink: privy.unlinkWallet,
      id: (account) => account.address,
    },
    {
      name: 'Text message',
      types: ['phone'],
      link: privy.linkPhone,
      unlink: privy.unlinkPhone,
      id: (account) => account.number,
    },
    {
      name: 'Google',
      types: ['google_oauth', 'google'],
      link: privy.linkGoogle,
      unlink: privy.unlinkGoogle,
      id: bySubject,
    },
    {
      name: 'GitHub',
      types: ['github_oauth', 'github'],
      link: privy.linkGithub,
      unlink: privy.unlinkGithub,
      id: bySubject,
    },
  ]

  // The wallet we made for them isn't a way to sign in.
  const accounts = ((user?.linkedAccounts ?? []) as LinkedAccount[]).filter(
    (account) => account.walletClientType !== 'privy'
  )
  const isOnlyMethod = accounts.length <= 1

  async function remove(method: Method, account: LinkedAccount) {
    const id = method.id(account)
    if (!id) {
      toast.error(`Could not remove ${method.name}. Reload the page and try again.`)
      return
    }
    setRemoving(method.name)
    try {
      await method.unlink(id)
      toast.success(`${method.name} removed.`)
    } catch (error) {
      console.error('Failed to unlink account:', error)
      toast.error(`Could not remove ${method.name}. Try again.`)
    } finally {
      setRemoving(null)
    }
  }

  return (
    <div className={styles.fold}>
      <button
        type="button"
        className={styles.foldButton}
        aria-expanded={open}
        aria-controls="wallet-sign-in-methods"
        onClick={() => setOpen(!open)}
      >
        Ways to sign in
        <ChevronDownIcon width={18} height={18} strokeWidth={2.2} aria-hidden />
      </button>
      {open && (
        <ul id="wallet-sign-in-methods" className={styles.lines}>
          {methods.map((method) => {
            const account = accounts.find(({ type }) => type && method.types.includes(type))
            return (
              <li key={method.name}>
                <span className={styles.lineName}>{method.name}</span>
                {!account ? (
                  <button
                    type="button"
                    className={form.small}
                    aria-label={`Add ${method.name}`}
                    onClick={() => method.link()}
                  >
                    Add
                  </button>
                ) : isOnlyMethod ? (
                  <span className={styles.lineNote}>Your only way in</span>
                ) : (
                  <button
                    type="button"
                    className={form.small}
                    aria-label={`Remove ${method.name}`}
                    disabled={removing !== null}
                    onClick={() => void remove(method, account)}
                  >
                    {removing === method.name ? 'Removing…' : 'Remove'}
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
