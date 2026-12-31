import VestingABI from 'const/abis/Vesting.json'
import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import { prepareContractCall, readContract, sendAndConfirmTransaction } from 'thirdweb'
import useContract from '@/lib/thirdweb/hooks/useContract'
import { useActiveAccount } from '@/lib/wallet/hooks'
import home from '@/components/home/citizen/CitizenHome.module.css'
import { PrivyWeb3Button } from '../privy/PrivyWeb3Button'
import styles from './Mission.module.css'

function formatTokenAmount(amount: bigint, decimals: number, maxFractionDigits: number): string {
  if (amount === 0n) return '0'

  const negative = amount < 0n
  const absAmount = negative ? -amount : amount
  const base = 10n ** BigInt(decimals)
  const integerPart = absAmount / base
  const fractionalPart = absAmount % base

  if (fractionalPart === 0n) {
    return (negative ? '-' : '') + integerPart.toString()
  }

  let fractionStr = fractionalPart.toString().padStart(decimals, '0')
  const limitedFraction = fractionStr.slice(0, maxFractionDigits)
  const trimmedFraction = limitedFraction.replace(/0+$/, '')

  // If the value is smaller than 10^-maxFractionDigits but non-zero,
  // show the minimal positive representable value instead of "0".
  if (integerPart === 0n && !trimmedFraction && absAmount > 0n) {
    const minimal = '0.' + '0'.repeat(maxFractionDigits - 1) + '1'
    return (negative ? '-' : '') + minimal
  }

  return (
    (negative ? '-' : '') + integerPart.toString() + (trimmedFraction ? '.' + trimmedFraction : '')
  )
}

export default function VestingCard({
  address,
  chain,
  tokenSymbol,
  isTeam = false,
}: {
  address: string
  chain: any
  tokenSymbol: string
  isTeam?: boolean
}) {
  const account = useActiveAccount()
  const vestingContract = useContract({
    chain,
    address: String(address),
    abi: VestingABI as any,
  })
  const [withdrawable, setWithdrawable] = useState<string>('0')
  const [total, setTotal] = useState<string>('0')
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [reloads, setReloads] = useState(0)
  const refresh = () => setReloads((n) => n + 1)

  useEffect(() => {
    async function fetchData() {
      if (!address || !vestingContract) return
      setIsLoading(true)
      setLoadFailed(false)
      try {
        const [vested, withdrawn, totalReceived] = await Promise.all([
          readContract({
            contract: vestingContract,
            method: 'vestedAmount' as string,
            params: [],
          }),
          readContract({
            contract: vestingContract,
            method: 'totalWithdrawn' as string,
            params: [],
          }),
          readContract({
            contract: vestingContract,
            method: 'totalReceived' as string,
            params: [],
          }),
        ])
        const available = BigInt(String(vested)) - BigInt(String(withdrawn))
        setWithdrawable(formatTokenAmount(available, 18, 6))
        setTotal(formatTokenAmount(BigInt(String(totalReceived)), 18, 4))
      } catch (error) {
        console.error('Error fetching vesting data:', error)
        setLoadFailed(true)
      } finally {
        setIsLoading(false)
      }
    }
    fetchData()
  }, [address, chain, vestingContract, reloads])

  const handleWithdraw = async () => {
    if (!vestingContract || !account) return
    try {
      const tx = prepareContractCall({
        contract: vestingContract,
        method: 'withdraw' as string,
        params: [],
      })
      await sendAndConfirmTransaction({ transaction: tx, account })
      toast.success('Vested tokens withdrawn to your wallet!')
    } catch (error) {
      console.error(error)
      toast.error('Withdrawal failed — tokens may not have vested yet.')
    }
  }

  const name = isTeam ? 'Mission team' : 'MoonDAO treasury'

  if (isLoading || loadFailed) {
    return (
      <p className={styles.notice} role="status">
        {isLoading ? 'Loading the' : 'We couldn’t load the'} {name} tokens
        {isLoading ? '…' : '. Refresh the page to try again.'}
      </p>
    )
  }

  return (
    <div className={styles.panel}>
      <h3 className={styles.rowTitle}>{name}</h3>
      <div>
        <p className={styles.line}>
          <span>Released, not withdrawn yet</span>
          <strong>
            {withdrawable} {tokenSymbol}
          </strong>
        </p>
        <p className={styles.line}>
          <span>Total</span>
          <strong>
            {total} {tokenSymbol}
          </strong>
        </p>
      </div>
      <PrivyWeb3Button
        action={handleWithdraw}
        label="Withdraw"
        noGradient
        noPadding
        className={`${home.ghost} ${styles.full}`}
        isDisabled={!vestingContract || Number(withdrawable) === 0}
        onSuccess={refresh}
      />
    </div>
  )
}
