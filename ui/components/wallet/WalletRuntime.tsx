// Privy and thirdweb, with everything that has to run beside them. Pages never import
// this: `startWalletRuntime` downloads it when someone signs in or already is.
import { PrivyProvider } from '@privy-io/react-auth'
import { DEPLOYED_ORIGIN } from 'const/config'
import { ThirdwebProvider } from 'thirdweb/react'
import { PrivyThirdwebV5Provider } from '@/lib/privy/PrivyThirdwebV5Provider'
import { WalletChainSync } from '@/lib/privy/WalletChainSync'
import { privyDefaultChain } from '@/lib/privy/privyDefaultChain'
import { loginMethodsFor } from '@/lib/utils/inAppBrowser'
import WalletBridge from '@/lib/wallet/WalletBridge'
import type { WalletRuntimeProps } from '@/lib/wallet/loadWalletRuntime'
import EmbeddedWalletWatcher from '@/components/privy/EmbeddedWalletWatcher'
import GuestUpgradeWatcher from '@/components/privy/GuestUpgradeWatcher'

export default function WalletRuntime({ selectedChain }: WalletRuntimeProps) {
  return (
    <PrivyProvider
      appId={process.env.NEXT_PUBLIC_PRIVY_APP_ID as string}
      config={{
        loginMethods: loginMethodsFor(navigator.userAgent),
        // Auto-provision an embedded wallet for users who sign up without
        // one (e.g. via SMS/social on a magic-link invite) so they have an
        // address to receive their sponsored citizen mint. This only covers
        // Privy's own window; EmbeddedWalletWatcher covers our sign-in screen.
        embeddedWallets: {
          ethereum: {
            createOnLogin: 'users-without-wallets',
          },
        },
        // Privy's fallback is Ethereum mainnet. Embedded wallets then
        // switch onto the app chain before thirdweb can attach them.
        defaultChain: privyDefaultChain(),
        appearance: {
          theme: '#252c4d',
          showWalletLoginFirst: false,
          logo: '/Original_White.png',
          accentColor: '#d85c4c',
        },
        legal: {
          termsAndConditionsUrl: `${DEPLOYED_ORIGIN}/terms-of-service`,
          privacyPolicyUrl: `${DEPLOYED_ORIGIN}/privacy-policy`,
        },
        fundingMethodConfig: {
          moonpay: {
            paymentMethod: 'credit_debit_card',
            uiConfig: {
              accentColor: '#696FFD',
              theme: 'dark',
            },
          },
        },
      }}
    >
      <ThirdwebProvider>
        <WalletBridge />
        <WalletChainSync />
        <EmbeddedWalletWatcher />
        <PrivyThirdwebV5Provider selectedChain={selectedChain}>
          <GuestUpgradeWatcher />
        </PrivyThirdwebV5Provider>
      </ThirdwebProvider>
    </PrivyProvider>
  )
}
