import { useRouter } from 'next/router'
import { useContext, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import PrivyWalletContext from '../../lib/privy/privy-wallet-context'
import { usePrivyAccount } from '@/lib/privy/usePrivyAccount'
import { addNetworkToWallet } from '@/lib/thirdweb/addNetworkToWallet'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import { useLogin, useWallets } from '@/lib/wallet/hooks'
import { warmUpWallet } from '@/lib/wallet/loadWalletRuntime'
import { LoadingSpinner } from '../layout/LoadingSpinner'
import home from '../home/citizen/CitizenHome.module.css'

/*
Button States:
0 = Connect Wallet
1 = Switch Network
2 = Action
*/

type PrivyWeb3BtnProps = {
  id?: string
  dataTestId?: string
  label: any
  type?: string
  action: Function
  /** Disables every state of the button (Connect / Switch Network /
   *  Action). Use sparingly — usually only for hard "this whole
   *  surface is read-only" cases, since it also blocks the
   *  Switch Network affordance for wrong-network users. For
   *  per-form validation prefer `actionDisabled`. */
  isDisabled?: boolean
  /** Disables only the Action state (state 2). Connect Wallet
   *  and Switch Network remain clickable so a wrong-network user
   *  can still resolve their network *before* the form is
   *  considered submittable. */
  actionDisabled?: boolean
  className?: string
  onSuccess?: Function
  onError?: Function
  skipNetworkCheck?: boolean
  requiredChain?: any
  v5?: boolean
  noPadding?: boolean
  /** Drops the site's button look, so `className` can bring its own. */
  noGradient?: boolean
  showSignInLabel?: boolean
  /** Custom label shown when the user is signed out (state 0). Takes
   *  precedence over `showSignInLabel`. e.g. "Sign In to Buy MOONEY". */
  signInLabel?: string
  /** When set, shown next to the spinner while the action is running (e.g. transaction steps). */
  loadingLabel?: string
}

function Button({
  id,
  dataTestId,
  type = 'button',
  className,
  onClick,
  onPointerEnter,
  isDisabled,
  children,
  noPadding = false,
  noGradient = false,
}: any) {
  const look = noGradient ? `${noPadding ? '' : 'px-5 py-3'} text-lg text-white` : home.button
  return (
    <button
      id={id}
      data-testid={dataTestId}
      type={type}
      className={`${look} disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
      onClick={onClick}
      onPointerEnter={onPointerEnter}
      disabled={isDisabled}
    >
      {children}
    </button>
  )
}

export function PrivyWeb3Button({
  id,
  dataTestId,
  label,
  type = 'button',
  action,
  isDisabled = false,
  actionDisabled = false,
  className = '',
  onSuccess,
  onError,
  skipNetworkCheck = false,
  requiredChain,
  v5 = false,
  noPadding = false,
  noGradient = false,
  showSignInLabel = false,
  signInLabel,
  loadingLabel,
}: PrivyWeb3BtnProps) {
  const router = useRouter()
  const { selectedChain, setSelectedChain } = useContext(ChainContextV5)
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { user, authenticated } = usePrivyAccount()
  const { login } = useLogin({
    onComplete: ({ user, wasAlreadyAuthenticated }) => {
      const isLoggingInViaWeb3Button = router.query.loggingInViaWeb3Button === 'true'
      if (user && !wasAlreadyAuthenticated && isLoggingInViaWeb3Button) {
        const { loggingInViaWeb3Button, ...restQuery } = router.query
        router.replace(
          {
            query: restQuery,
          },
          undefined,
          { shallow: true }
        )
        action && action()
      }
    },
    onError(error) {
      const { loggingInViaWeb3Button, ...restQuery } = router.query
      router.replace(
        {
          query: restQuery,
        },
        undefined,
        { shallow: true }
      )
    },
  })
  const { wallets } = useWallets()

  const [isLoading, setIsLoading] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const isProcessingRef = useRef(false)

  const [btnState, setBtnState] = useState(0)

  useEffect(() => {
    const chainId = selectedChain?.id
    const requiredChainId = requiredChain?.id

    if (!user || user.isGuest) {
      setBtnState(0)
    } else if (!skipNetworkCheck && chainId !== +wallets[selectedWallet]?.chainId.split(':')[1]) {
      setBtnState(1)
    } else if (
      !skipNetworkCheck &&
      requiredChain &&
      requiredChainId !== +wallets[selectedWallet]?.chainId.split(':')[1]
    ) {
      setBtnState(1)
    } else {
      setBtnState(2)
    }

    if (process.env.NEXT_PUBLIC_TEST_ENV === 'true') {
      setBtnState(2)
    }
  }, [
    wallets,
    selectedChain,
    selectedWallet,
    user,
    authenticated,
    skipNetworkCheck,
    requiredChain,
    v5,
  ])

  return (
    <>
      {btnState === 0 && (
        <Button
          id={id}
          dataTestId={dataTestId}
          className={className}
          onPointerEnter={warmUpWallet}
          onClick={async () => {
            await router.replace(
              {
                query: {
                  ...router.query,
                  loggingInViaWeb3Button: true,
                },
              },
              undefined,
              { shallow: true }
            )
            login()
          }}
          noPadding={noPadding}
          noGradient={noGradient}
        >
          {signInLabel ? signInLabel : showSignInLabel ? 'Sign In' : label}
        </Button>
      )}
      {btnState === 1 && (
        <Button
          id={id}
          dataTestId={dataTestId}
          type="button"
          className={className}
          onClick={async () => {
            if (isProcessingRef.current || isProcessing) {
              return
            }
            isProcessingRef.current = true
            flushSync(() => {
              setIsProcessing(true)
              setIsLoading(true)
            })
            try {
              const targetChain = requiredChain || selectedChain
              if (requiredChain) {
                setSelectedChain(requiredChain)
              }

              const success = await addNetworkToWallet(targetChain)
              if (success) {
                await wallets[selectedWallet]?.switchChain(targetChain?.id)

                const maxAttempts = 50
                const pollInterval = 100
                let attempts = 0

                while (attempts < maxAttempts) {
                  await new Promise((resolve) => setTimeout(resolve, pollInterval))
                  const currentChainId = +wallets[selectedWallet]?.chainId?.split(':')[1]
                  if (currentChainId === targetChain.id) {
                    break
                  }
                  attempts++
                }
              }
            } catch (err: any) {
              console.error('Error switching network:', err.message)
            } finally {
              setIsLoading(false)
              setIsProcessing(false)
              isProcessingRef.current = false
            }
          }}
          isDisabled={isDisabled || isLoading || isProcessing}
          noPadding={noPadding}
          noGradient={noGradient}
        >
          {isLoading ? (
            <div className="w-full flex justify-center items-center gap-2">
              <LoadingSpinner width="w-5" height="h-5" />
              {loadingLabel ? (
                <span className="whitespace-normal text-center text-base font-medium leading-snug">
                  {loadingLabel}
                </span>
              ) : null}
            </div>
          ) : (
            'Switch Network'
          )}
        </Button>
      )}
      {btnState === 2 && (
        <Button
          id={id}
          dataTestId={dataTestId}
          type={type}
          className={className}
          onClick={async () => {
            if (isProcessingRef.current || isProcessing) {
              return
            }
            isProcessingRef.current = true
            flushSync(() => {
              setIsProcessing(true)
              setIsLoading(true)
            })
            try {
              await action()
              onSuccess && onSuccess()
            } catch (err: any) {
              console.log(err.message)
              onError && onError()
            } finally {
              setIsLoading(false)
              setIsProcessing(false)
              isProcessingRef.current = false
            }
          }}
          isDisabled={isDisabled || actionDisabled || isLoading || isProcessing}
          noPadding={noPadding}
          noGradient={noGradient}
        >
          {isLoading ? (
            <div className="w-full flex justify-center items-center gap-2">
              <LoadingSpinner width="w-5" height="h-5" />
              {loadingLabel ? (
                <span className="whitespace-normal text-center text-base font-medium leading-snug">
                  {loadingLabel}
                </span>
              ) : null}
            </div>
          ) : (
            label
          )}
        </Button>
      )}
    </>
  )
}
