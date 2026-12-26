import Link from 'next/link'
import { useTotalMooneyBalance } from '@/lib/tokens/hooks/useTotalMooneyBalance'
import { useTotalVP } from '@/lib/tokens/hooks/useTotalVP'

function whole(n: number): string {
  return Math.floor(n).toLocaleString('en-US')
}

/** The wallet in one line. Nothing at all for someone who holds no MOONEY. */
export default function WalletLine({ address }: { address: string }) {
  const { walletVP, isLoading, isError } = useTotalVP(address)
  const { balance } = useTotalMooneyBalance(address)
  const votingPower = Number(walletVP) || 0
  const mooney = Number(balance) || 0
  // Waits for voting power, so a holder never sees the prompt to lock.
  if (isLoading || (votingPower < 1 && mooney < 1)) return null

  return (
    <p className="flex flex-wrap gap-x-3 text-sm text-white/60">
      {votingPower >= 1 && <span>{whole(votingPower)} voting power</span>}
      {mooney >= 1 && <span>{whole(mooney)} MOONEY</span>}
      {votingPower >= 1 ? (
        <Link href="/fees" className="text-blue-300 hover:text-blue-200">
          Weekly check-in
        </Link>
      ) : (
        !isError && (
          <Link href="/lock" className="text-blue-300 hover:text-blue-200">
            Lock it to vote
          </Link>
        )
      )}
    </p>
  )
}
