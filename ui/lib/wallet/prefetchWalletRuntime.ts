/**
 * Never called. When this file loads, webpack asks the browser to download the wallet
 * code in its spare time. It isn't run, so it costs the page nothing until it is needed.
 */
export const walletRuntime = () =>
  import(/* webpackPrefetch: true */ '@/components/wallet/WalletRuntime')
