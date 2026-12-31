import { UNISWAP_V4_ROUTER_ADDRESSES } from 'const/config'
import { BigNumber, ethers } from 'ethers'
import { useCallback, useContext } from 'react'
import { eth_call, getRpcClient } from 'thirdweb/rpc'
import { estimateGasWithAPI } from '@/lib/onboarding/shared-utils'
import { getWalletEthersProvider } from '@/lib/privy/getWalletEthersProvider'
import PrivyWalletContext from '@/lib/privy/privy-wallet-context'
import type { Chain } from '@/lib/rpc/chains'
import { getChainSlug } from '@/lib/thirdweb/chain'
import client from '@/lib/thirdweb/client'
import {
  bestMooneyQuote,
  buildMooneySwap,
  MooneyPool,
  MooneyQuote,
} from '@/lib/uniswap/mooneyRoutes'
import { useWallets } from '@/lib/wallet/hooks'

// How far the price may move between the quote and the swap.
const SLIPPAGE_PERCENT = 5

function minimumOut(amountOut: BigNumber) {
  return amountOut.mul(100 - SLIPPAGE_PERCENT).div(100)
}

const inAnHour = () => Math.floor(Date.now() / 1000) + 3600

/** Swaps ETH for MOONEY on `chain`, through whichever pool gives the most. */
export function useMooneySwap(chain: Chain) {
  const chainSlug = getChainSlug(chain)
  const { selectedWallet } = useContext(PrivyWalletContext)
  const { wallets } = useWallets()

  // Quotes come from the chain on screen, not from the wallet, which may be on
  // another network or not connected yet.
  const quote = useCallback(
    async (amountIn: string): Promise<MooneyQuote | null> => {
      const request = getRpcClient({ client, chain })
      return bestMooneyQuote(chainSlug, ethers.utils.parseEther(amountIn), (to, data) =>
        eth_call(request, { to: to as `0x${string}`, data: data as `0x${string}` })
      )
    },
    [chain, chainSlug]
  )

  const swap = useCallback(
    async (amountIn: string, pool: MooneyPool, amountOut: BigNumber) => {
      const provider = await getWalletEthersProvider(wallets[selectedWallet])
      if (!provider) throw new Error('No wallet connected')
      const tx = await provider
        .getSigner()
        .sendTransaction(
          buildMooneySwap(
            chainSlug,
            pool,
            ethers.utils.parseEther(amountIn),
            minimumOut(amountOut),
            inAnHour()
          )
        )
      return tx.wait()
    },
    [chainSlug, wallets, selectedWallet]
  )

  const estimateGas = useCallback(
    async (amountIn: string, pool: MooneyPool, amountOut: BigNumber): Promise<bigint> => {
      const { to, data, value } = buildMooneySwap(
        chainSlug,
        pool,
        ethers.utils.parseEther(amountIn),
        minimumOut(amountOut),
        inAnHour()
      )
      return estimateGasWithAPI({
        chainId: chain.id,
        // Required by the type. The API estimates from a treasury address instead.
        from: ethers.constants.AddressZero,
        to,
        data,
        value: value.toHexString(),
      })
    },
    [chain, chainSlug]
  )

  return { quote, swap, estimateGas, isSupported: !!UNISWAP_V4_ROUTER_ADDRESSES[chainSlug] }
}
