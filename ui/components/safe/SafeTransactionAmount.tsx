import ERC20ABI from 'const/abis/ERC20.json'
import { DEFAULT_CHAIN_V5 } from 'const/defaultChain'
import { useRef } from 'react'
import {
  decodedTokenTransfer,
  formatTokenAmount,
  getTransactionDisplayValue,
  isEthTransfer,
  isTokenTransfer,
  resolveTokenHint,
  SafeTxLike,
  TokenBalanceHint,
} from '@/lib/safe/safeTransactionActions'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useRead from '@/lib/thirdweb/hooks/useRead'

type SafeTransactionAmountProps = {
  transaction: SafeTxLike & { safeTxHash?: string }
  tokenBalances?: TokenBalanceHint[] | null
}

function useErc20Meta(address: string | undefined, enabled: boolean) {
  const tokenContract = useContract({
    address: enabled && address ? address : '',
    chain: DEFAULT_CHAIN_V5,
    abi: ERC20ABI,
  })
  const { data: symbol, isLoading: symbolLoading } = useRead({
    contract: enabled ? tokenContract : undefined,
    method: 'symbol',
    params: [],
  })
  const { data: decimals, isLoading: decimalsLoading } = useRead({
    contract: enabled ? tokenContract : undefined,
    method: 'decimals',
    params: [],
  })

  // useRead starts with isLoading=false, then flips true once the contract
  // exists. Only treat a missing result as "read finished" after that flip.
  const sawLoading = useRef(false)
  if (symbolLoading || decimalsLoading) sawLoading.current = true
  const settled = sawLoading.current && !symbolLoading && !decimalsLoading

  return {
    symbol: typeof symbol === 'string' && symbol ? symbol : undefined,
    decimals: decimals != null ? Number(decimals) : undefined,
    settled,
  }
}

/** "250.5 USDC", to go after "Send". */
export default function SafeTransactionAmount({
  transaction,
  tokenBalances,
}: SafeTransactionAmountProps) {
  const tokenTransfer = isTokenTransfer(transaction)
  const hint = resolveTokenHint(transaction, tokenBalances)
  const chain = useErc20Meta(transaction.to, tokenTransfer && !hint)
  const testId = transaction.safeTxHash
    ? `transaction-value-${transaction.safeTxHash}`
    : 'transaction-value'

  if (isEthTransfer(transaction)) {
    return <span data-testid={testId}>{formatTokenAmount(transaction.value, 18)} ETH</span>
  }

  const decimals = hint?.decimals ?? chain.decimals
  const symbol = hint?.symbol || chain.symbol || 'tokens'
  const display = getTransactionDisplayValue(
    transaction,
    decimals != null ? { decimals, symbol } : undefined
  )
  if (display) {
    return (
      <span data-testid={testId}>
        {display.amount} {display.symbol}
      </span>
    )
  }

  // Without its decimals the amount can only be a guess, and a signer would act on it.
  const transfer = decodedTokenTransfer(transaction)
  if (!transfer) return <span data-testid={testId}>tokens (the amount can&rsquo;t be read)</span>
  if (!chain.settled) return <span aria-label="tokens, loading the amount">…</span>
  const token = chain.symbol || 'an unknown token'
  return (
    <span data-testid={testId}>
      {/* The same call moves an amount of a token, or the one NFT with that number. */}
      {transfer.method === 'transferFrom'
        ? `${token}: number ${transfer.amount}, or that many units`
        : `${transfer.amount} units of ${token}`}
    </span>
  )
}
