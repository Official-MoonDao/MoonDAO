import { PrivyProvider } from '@privy-io/react-auth'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ErrorBoundary } from 'react-error-boundary'
import { ThirdwebProvider } from 'thirdweb/react'
import CitizenProvider from '@/lib/citizen/CitizenProvider'
import JuiceProviders from '@/lib/juicebox/JuiceProviders'
import { PrivyThirdwebV5Provider } from '@/lib/privy/PrivyThirdwebV5Provider'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import WalletBridge from '@/lib/wallet/WalletBridge'
import { WalletStateProvider } from '@/lib/wallet/WalletStateProvider'
import { CYPRESS_CHAIN_V5 } from './config'

const queryClient = new QueryClient()

function ErrorFallback({ error }: { error: Error }) {
  return (
    <div role="alert">
      <p>Something went wrong:</p>
      <pre>{error.message}</pre>
    </div>
  )
}

export default function TestnetProviders({ citizen = false, children }: any) {
  return (
    <ErrorBoundary FallbackComponent={ErrorFallback}>
      <QueryClientProvider client={queryClient}>
        <ChainContextV5.Provider
          value={{
            selectedChain: CYPRESS_CHAIN_V5,
            setSelectedChain: () => {},
          }}
        >
          <PrivyWalletContext.Provider
            value={{
              selectedWallet: 0,
              setSelectedWallet: () => {},
            }}
          >
            <PrivyProvider
              appId={process.env.NEXT_PUBLIC_PRIVY_APP_ID as string}
              config={{
                loginMethods: ['email', 'wallet'],
                // Privy v3 reads config.embeddedWallets.ethereum internally;
                // omitting embeddedWallets makes that read throw
                // ("Cannot read properties of undefined (reading 'ethereum')").
                // Mirror the app's _app.tsx config so wallet-dependent
                // components render in component tests.
                embeddedWallets: {
                  ethereum: {
                    createOnLogin: 'users-without-wallets',
                  },
                },
                appearance: {
                  theme: 'light',
                  accentColor: '#000000',
                },
              }}
            >
              <ThirdwebProvider>
                <WalletBridge />
                <PrivyThirdwebV5Provider selectedChain={CYPRESS_CHAIN_V5}>
                  <WalletStateProvider>
                    <CitizenProvider
                      selectedChain={CYPRESS_CHAIN_V5}
                      mock={citizen}
                    >
                      {children}
                    </CitizenProvider>
                  </WalletStateProvider>
                </PrivyThirdwebV5Provider>
              </ThirdwebProvider>
            </PrivyProvider>
          </PrivyWalletContext.Provider>
        </ChainContextV5.Provider>
      </QueryClientProvider>
    </ErrorBoundary>
  )
}
