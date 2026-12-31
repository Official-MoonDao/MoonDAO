import { LOCK_FILM_UPLOAD_DATE, LOCK_FILM_VIMEO_ID, lockFilm } from 'const/lockPageContent'
import { BigNumber, ethers } from 'ethers'
import { useRouter } from 'next/router'
import { useContext, useEffect, useMemo, useState } from 'react'
import React from 'react'
import { toast } from 'react-hot-toast'
import { approveToken } from '../lib/tokens/approve'
import { formatAmount, lockWeeks, msToWeek, weekAfter, weekToMs } from '../lib/tokens/lockForm'
import { createLock, increaseLock, withdrawLock } from '../lib/tokens/ve-token'
import { dateOut } from '../lib/utils/dates'
import { getChainSlug } from '@/lib/thirdweb/chain'
import ChainContextV5 from '@/lib/thirdweb/chain-context-v5'
import useContract from '@/lib/thirdweb/hooks/useContract'
import useRead from '@/lib/thirdweb/hooks/useRead'
import { serializeJsonLd } from '@/lib/utils/jsonLd'
import { useActiveAccount } from '@/lib/wallet/hooks'
import Head from '../components/layout/Head'
import styles from '../components/lock/Lock.module.css'
import { LockData } from '../components/lock/LockData'
import LockForm, { LockMode } from '../components/lock/LockForm'
import LockGuide from '../components/lock/LockGuide'
import { PrivyWeb3Button } from '../components/privy/PrivyWeb3Button'
import { AllowanceWarning } from '../components/thirdweb/AllowanceWarning'
import DirectoryShell from '@/components/directory/DirectoryShell'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import trade from '@/components/mooney/MooneyTrade.module.css'
import RetroactiveRewards from '@/components/tokens/RetroactiveRewards'
import ERC20ABI from '../const/abis/ERC20.json'
import VotingEscrowABI from '../const/abis/VotingEscrow.json'
import { DEPLOYED_ORIGIN, MOONEY_ADDRESSES, VMOONEY_ADDRESSES } from '../const/config'

// Safely parse a user-typed amount to wei. Returns null for intermediate
// states like '', '.' or '1.' so callers don't crash on parseEther.
function safeParseEther(value?: string) {
  if (!value) return null
  const normalized = value.endsWith('.') ? value.slice(0, -1) : value
  if (normalized === '' || isNaN(parseFloat(normalized))) return null
  try {
    return ethers.utils.parseEther(normalized)
  } catch {
    return null
  }
}

export default function Lock() {
  const router = useRouter()
  const { selectedChain }: any = useContext(ChainContextV5)
  const chainSlug = getChainSlug(selectedChain)
  const account = useActiveAccount()
  const address = account?.address

  const [refresh, setRefresh] = useState(false)

  const mooneyContract = useContract({
    address: MOONEY_ADDRESSES[chainSlug],
    abi: ERC20ABI,
    chain: selectedChain,
  })

  const vMooneyContract: any = useContract({
    address: VMOONEY_ADDRESSES[chainSlug],
    abi: VotingEscrowABI,
    chain: selectedChain,
  })

  const { data: MOONEYBalance } = useRead({
    contract: mooneyContract,
    method: 'balanceOf',
    params: [address],
    deps: [refresh],
  })
  const { data: VMOONEYLock, isLoading: VMOONEYLockLoading } = useRead({
    contract: vMooneyContract,
    method: 'locked',
    params: [address],
    deps: [refresh],
  })

  const [hasExpired, setHasExpired] = useState<boolean>()
  useEffect(() => {
    !VMOONEYLockLoading &&
      setHasExpired(
        VMOONEYLock &&
          VMOONEYLock[1] != 0 &&
          ethers.BigNumber.from(+new Date()).gte(BigNumber.from(VMOONEYLock[1]).mul(1000))
      )
  }, [VMOONEYLock, VMOONEYLockLoading, address])

  const [lockAmount, setLockAmount] = useState<string>('')
  //reset lock amount on chain or wallet switch
  useEffect(() => {
    setLockAmount('')
    setLockMode('add')
  }, [selectedChain, address])

  const oneWeekOut = dateOut(new Date(), { days: 7 })

  // Unlock dates count from the time in the browser, not from when the page was built.
  const [now, setNow] = useState(0)
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000))
    tick()
    const timer = setInterval(tick, 60_000)
    return () => clearInterval(timer)
  }, [])

  // Milliseconds, always on a date the contract keeps as it is.
  const [lockTime, setLockTime] = useState({ value: ethers.BigNumber.from(+oneWeekOut) })
  const chooseWeek = (week: number) => setLockTime({ value: BigNumber.from(weekToMs(week)) })

  const [canIncrease, setCanIncrease] = useState({ amount: true, time: true })
  // For an existing lock the contract can only do one thing per tx (add amount OR
  // extend time), so we make the user pick one explicitly instead of showing both.
  const [lockMode, setLockMode] = useState<LockMode>('add')

  // Signed out, the form is a calculator. Its numbers are never used for a lock.
  const [trial, setTrial] = useState<{ amount: string; week?: number }>({ amount: '' })

  const { data: tokenAllowance } = useRead({
    contract: mooneyContract,
    method: 'allowance',
    params: [address, VMOONEY_ADDRESSES[chainSlug]],
    deps: [refresh],
  })

  const hasLock = useMemo(() => {
    return (
      selectedChain &&
      address &&
      !VMOONEYLockLoading &&
      VMOONEYLock &&
      VMOONEYLock[0] &&
      !BigNumber.from(VMOONEYLock[0]).isZero()
    )
  }, [VMOONEYLock, VMOONEYLockLoading, address, selectedChain])

  const weeks = lockWeeks(now, hasLock && VMOONEYLock ? Number(VMOONEYLock[1]) : 0)

  //Current lock
  useEffect(() => {
    if (hasLock && VMOONEYLock && (!lockAmount || lockAmount === '0')) {
      setLockAmount(ethers.utils.formatEther(VMOONEYLock[0]))
    }
  }, [hasLock, VMOONEYLock, selectedChain, address])

  // Start from the nearest date on offer, and never fall behind it.
  useEffect(() => {
    if (!now) return
    if (hasLock && lockMode === 'add') {
      // Keep the existing lock end so we don't accidentally extend the duration.
      setLockTime({ value: BigNumber.from(VMOONEYLock[1]).mul(1000) })
    } else if (msToWeek(lockTime.value.toNumber()) < weeks.first) {
      chooseWeek(weeks.first)
    }
  }, [now, hasLock, lockMode, VMOONEYLock, weeks.first])

  useEffect(() => {
    const maxLockTime = dateOut(new Date(), { days: 1460 }) // 4 years minus 1 day from now
    if (hasLock && VMOONEYLock) {
      setCanIncrease({
        amount: !!(
          lockAmount &&
          lockAmount !== '0' &&
          VMOONEYLock &&
          safeParseEther(lockAmount)?.gt(VMOONEYLock[0])
        ),
        time:
          lockTime.value.gt(BigNumber.from(VMOONEYLock[1]).mul(1000)) && // New time must be greater than current lock end
          lockTime.value.lte(BigNumber.from(+maxLockTime)), // New time must be within max lock time
      })
    } else {
      setCanIncrease({
        amount: !!(lockAmount && lockAmount !== '' && lockAmount !== '0'),
        time:
          lockTime.value.gt(ethers.BigNumber.from(+oneWeekOut)) &&
          lockTime.value.lte(BigNumber.from(+maxLockTime)),
      })
    }
  }, [hasLock, lockAmount, lockTime, VMOONEYLock, address])

  const currentLockedAmount =
    hasLock && VMOONEYLock ? parseFloat(ethers.utils.formatEther(VMOONEYLock[0])) : 0
  // Max amount the user can lock in total (already-locked + wallet balance).
  // Compared in wei via BigNumber so the gate is exact — parseFloat would drop
  // low-order wei for large balances and under-report a marginally-over amount.
  const maxAmountBN = MOONEYBalance
    ? hasLock && VMOONEYLock
      ? BigNumber.from(VMOONEYLock[0]).add(MOONEYBalance)
      : BigNumber.from(MOONEYBalance.toString())
    : undefined

  const lockAmountBN = safeParseEther(lockAmount)

  const isOverBalance =
    maxAmountBN !== undefined && lockAmountBN !== null && lockAmountBN.gt(maxAmountBN)

  function selectMode(mode: LockMode) {
    if (mode === lockMode) return
    setLockMode(mode)
    // Keep the current amount so we don't accidentally add more MOONEY.
    if (mode === 'extend' && VMOONEYLock) {
      setLockAmount(ethers.utils.formatEther(VMOONEYLock[0]))
    }
  }

  const walletBalance =
    address && MOONEYBalance !== undefined
      ? parseFloat(ethers.utils.formatEther(MOONEYBalance.toString()))
      : undefined
  const nothingToLock = Boolean(address) && !hasLock && walletBalance === 0

  return (
    <>
      <Head
        title="Lock $MOONEY"
        description="Lock MOONEY to get voting power in MoonDAO. The longer you lock, the more say you have."
      >
        {LOCK_FILM_VIMEO_ID && (
          <script
            type="application/ld+json"
            key="lock-film-jsonld"
            dangerouslySetInnerHTML={{
              __html: serializeJsonLd({
                '@context': 'https://schema.org',
                '@type': 'VideoObject',
                name: lockFilm.name,
                description: lockFilm.description,
                thumbnailUrl: `${DEPLOYED_ORIGIN}${lockFilm.poster}`,
                ...(LOCK_FILM_UPLOAD_DATE && { uploadDate: LOCK_FILM_UPLOAD_DATE }),
                duration: lockFilm.duration,
                embedUrl: `https://player.vimeo.com/video/${LOCK_FILM_VIMEO_ID}`,
              }),
            }}
          />
        )}
      </Head>
      <DirectoryShell
        title="Lock MOONEY"
        intro="Locked MOONEY is your vote. The longer you lock, the more say you have."
        artwork="/assets/home-print/map-lines.webp"
      >
        <div className={styles.columns}>
          <div className={styles.main} id="lock-card">
            <RetroactiveRewards />
            <LockData hasLock={hasLock} VMOONEYLock={VMOONEYLock} />
            {hasExpired ? (
              <section className={trade.card}>
                <div className={styles.pad}>
                  <h2 className={styles.heading}>Your lock has ended</h2>
                  <p className={styles.note}>
                    Withdraw your {formatAmount(currentLockedAmount)} MOONEY to move it or to lock
                    it again.
                  </p>
                </div>
                <PrivyWeb3Button
                  v5
                  noGradient
                  noPadding
                  className={trade.action}
                  label="Withdraw"
                  action={async () => {
                    if (!account) throw new Error('No account connected')
                    try {
                      const receipt = await withdrawLock({
                        account,
                        votingEscrowContract: vMooneyContract,
                      })
                      if (receipt) {
                        toast.success('Locked MOONEY withdrawn to your wallet.')
                        setTimeout(() => {
                          router.reload()
                        }, 3000)
                      }
                    } catch (error) {
                      toast.error('Withdrawal failed — lock may not have expired yet.')
                    }
                  }}
                />
              </section>
            ) : address ? (
              <LockForm
                amount={lockAmount}
                onAmount={setLockAmount}
                week={msToWeek(lockTime.value.toNumber())}
                weeks={weeks}
                onWeek={chooseWeek}
                now={now}
                disabled={(!MOONEYBalance || +MOONEYBalance.toString() === 0) && !hasLock}
                balance={walletBalance}
                onMax={() =>
                  setLockAmount(
                    VMOONEYLock
                      ? ethers.utils.formatEther(
                          BigNumber.from(VMOONEYLock[0]).add(MOONEYBalance || 0)
                        )
                      : ethers.utils.formatEther(MOONEYBalance?.toString() || '0')
                  )
                }
                locked={
                  hasLock && VMOONEYLock
                    ? {
                        amount: currentLockedAmount,
                        until: Number(VMOONEYLock[1]),
                        mode: lockMode,
                        onMode: selectMode,
                      }
                    : undefined
                }
              >
                {nothingToLock && (
                  <div className={trade.notice}>
                    <p>
                      There&apos;s no MOONEY in this wallet on {selectedChain?.name}. Pick another
                      network, or get some first.
                    </p>
                  </div>
                )}
                {nothingToLock ? (
                  <CitizenButton href="/get-mooney">Get MOONEY</CitizenButton>
                ) : (
                  <PrivyWeb3Button
                    v5
                    noGradient
                    noPadding
                    signInLabel="Sign in to lock MOONEY"
                    className={trade.action}
                    label={
                      isOverBalance && (!hasLock || lockMode === 'add')
                        ? 'Not enough MOONEY'
                        : !hasLock
                        ? 'Lock MOONEY'
                        : lockMode === 'add'
                        ? 'Add MOONEY'
                        : 'Extend lock'
                    }
                    action={async () => {
                      try {
                        if (!account) throw new Error('No account connected')

                        // Additional validation before attempting lock
                        const maxLockTime = dateOut(new Date(), {
                          days: 1460,
                        })
                        if (lockTime?.value && lockTime.value.gt(BigNumber.from(+maxLockTime))) {
                          throw new Error(
                            'Lock period cannot exceed 4 years. Please adjust your lock duration.'
                          )
                        }

                        const lockedMooney = VMOONEYLock?.[0]
                        const lockAmountBigNum = safeParseEther(lockAmount)
                        if (!lockAmountBigNum) {
                          throw new Error('Please enter a valid amount.')
                        }

                        const increaseAmount = lockedMooney
                          ? lockAmountBigNum.sub(lockedMooney)
                          : lockAmountBigNum

                        // Only check approval if we're actually increasing the amount
                        if (increaseAmount.gt(0) && increaseAmount.gt(tokenAllowance)) {
                          const approvalReceipt = await approveToken({
                            account,
                            tokenContract: mooneyContract,
                            spender: VMOONEY_ADDRESSES[chainSlug],
                            allowance: increaseAmount,
                          })
                          approvalReceipt && toast.success('MOONEY approved — ready to lock.')
                        }

                        const lockReceipt: any = hasLock
                          ? await increaseLock({
                              account,
                              votingEscrowContract: vMooneyContract,
                              newAmount: increaseAmount.gt(0) ? increaseAmount : undefined,
                              currentTime: VMOONEYLock && VMOONEYLock[1],
                              newTime: lockTime?.value.div(1000),
                            })
                          : await createLock({
                              account,
                              votingEscrowContract: vMooneyContract,
                              amount: lockAmountBigNum,
                              time: lockTime?.value.div(1000),
                            })

                        if (lockReceipt) {
                          toast.success(
                            hasLock
                              ? 'vMOONEY lock increased — voting power updated!'
                              : 'MOONEY locked — you now have vMOONEY voting power!'
                          )
                          setRefresh((prev) => !prev)
                        }
                      } catch (error: any) {
                        // Check for specific error messages related to lock time limits
                        if (
                          error.message?.includes('Lock period') ||
                          error.message?.includes('exceed') ||
                          error.reason?.includes('VOTING_ESCROW_LOCK_TIME_TOO_BIG')
                        ) {
                          toast.error(
                            'Lock period exceeds the maximum of 4 years. Please select a shorter lock duration.'
                          )
                        } else {
                          throw error
                        }
                      }
                    }}
                    actionDisabled={
                      // Never let the user submit more than they hold
                      (isOverBalance && (!hasLock || lockMode === 'add')) ||
                      // For new locks, require both amount and time
                      (!hasLock
                        ? !lockAmount ||
                          lockAmount === '' ||
                          lockAmount === '0' ||
                          !canIncrease.time
                        : // For existing locks, only the active mode's change is required
                        lockMode === 'add'
                        ? !canIncrease.amount
                        : !canIncrease.time)
                    }
                    onError={() =>
                      toast.error("That didn't go through. Check your wallet before you try again.")
                    }
                  />
                )}
                <AllowanceWarning
                  tokenContract={mooneyContract}
                  spender={VMOONEY_ADDRESSES[chainSlug]}
                  tokenAllowance={tokenAllowance}
                  onRevoked={() => setRefresh((prev) => !prev)}
                />
              </LockForm>
            ) : (
              <LockForm
                amount={trial.amount}
                onAmount={(amount) => setTrial({ ...trial, amount })}
                week={trial.week ?? weekAfter(365, now, weeks)}
                weeks={weeks}
                onWeek={(week) => setTrial({ ...trial, week })}
                now={now}
              >
                <PrivyWeb3Button
                  v5
                  noGradient
                  noPadding
                  signInLabel="Sign in to lock MOONEY"
                  className={trade.action}
                  label="Lock MOONEY"
                  isDisabled
                  action={() => {}}
                />
              </LockForm>
            )}
          </div>
          <LockGuide />
        </div>
      </DirectoryShell>
      <NoticeFooter
        defaultTitle="Need Help?"
        defaultDescription="Submit a ticket in the support channel on MoonDAO's Discord!"
        defaultButtonText="Submit a Ticket"
        defaultButtonLink="https://moondao.com/discord"
        isFullwidth
      />
    </>
  )
}
