import { ethers } from 'ethers'
import { useEffect, useState } from 'react'
import { formatNumberWithCommasAndDecimals } from '../../lib/utils/numbers'
import { formatWeek, lockPower, msToWeek } from '@/lib/tokens/lockForm'
import styles from './Lock.module.css'

type LockDataProps = {
  hasLock: boolean | undefined
  VMOONEYLock: any
}

/** What the wallet has locked now. vMOONEY counts down as the page is open. */
export function LockData({ hasLock, VMOONEYLock }: LockDataProps) {
  const [now, setNow] = useState(() => Date.now())

  // Skip re-renders entirely while the tab is hidden.
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.hidden) return
      setNow(Date.now())
    }, 1000)
    return () => clearInterval(interval)
  }, [])

  if (!hasLock || !VMOONEYLock) return null

  const amount = parseFloat(ethers.utils.formatEther(VMOONEYLock[0]))
  const until = Number(VMOONEYLock[1])
  const { vMooney, votes } = lockPower(amount, until, now / 1000)

  return (
    <section id="lock-data">
      <h2 className={styles.heading}>Your lock</h2>
      <dl className={styles.facts}>
        <div>
          <dt>Locked MOONEY</dt>
          <dd id="lock-data-locked-mooney">{formatNumberWithCommasAndDecimals(amount, 2)}</dd>
        </div>
        <div>
          <dt>vMOONEY now</dt>
          <dd id="lock-data-vmooney-balance">{formatNumberWithCommasAndDecimals(vMooney, 4)}</dd>
        </div>
        <div>
          <dt>Voting power</dt>
          <dd id="lock-data-votes">{formatNumberWithCommasAndDecimals(votes, 2)}</dd>
        </div>
        <div>
          <dt>{until * 1000 > now ? 'Unlocks' : 'Unlocked'}</dt>
          <dd id="lock-data-expires">{formatWeek(msToWeek(until * 1000))}</dd>
        </div>
      </dl>
    </section>
  )
}
