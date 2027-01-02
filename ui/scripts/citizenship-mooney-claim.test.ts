import { expect } from 'chai'
import { ethers } from 'ethers'
import {
  claimableCitizenshipMooney,
  decodeDepositLog,
  decodeStakeLog,
  mergeCitizenshipMooneyClaim,
} from '../lib/subscription/citizenshipMooneyClaim'
import { heldStakeInReceipt, unlockedStakeFromReceipt } from '@/lib/subscription/citizenCheckout'
import { heldMooneyLockSteps } from '@/lib/subscription/heldCitizenshipMooney'

const stake = (
  amount: bigint,
  locked: boolean,
  txHash: string,
  blockNumber: number,
  logIndex: number
) => ({ amount, locked, txHash, blockNumber, logIndex })

const deposit = (amount: bigint, txHash: string, blockNumber: number, logIndex: number) => ({
  amount,
  txHash,
  blockNumber,
  logIndex,
})

describe('claimableCitizenshipMooney', () => {
  it('keeps an unlocked citizenship stake until the wallet locks it', () => {
    const stakes = [stake(BigInt(100), false, '0xmint', 10, 2)]
    expect(claimableCitizenshipMooney(stakes, [])).to.equal(BigInt(100))
    expect(claimableCitizenshipMooney(stakes, [deposit(BigInt(100), '0xlock', 11, 1)])).to.equal(
      BigInt(0)
    )
  })

  it('ignores a checkout lock and its deposit in the same transaction', () => {
    const stakes = [
      stake(BigInt(100), false, '0xmint', 10, 2),
      stake(BigInt(50), true, '0xrenew', 12, 4),
    ]
    const deposits = [deposit(BigInt(50), '0xrenew', 12, 3)]
    expect(claimableCitizenshipMooney(stakes, deposits)).to.equal(BigInt(100))
  })

  it('ignores deposits that happened before the citizenship stake', () => {
    expect(
      claimableCitizenshipMooney(
        [stake(BigInt(40), false, '0xmint', 10, 1)],
        [deposit(BigInt(40), '0xold', 9, 1)]
      )
    ).to.equal(BigInt(40))
  })

  it('reduces the claim when a later lock covers only part of it', () => {
    expect(
      claimableCitizenshipMooney(
        [stake(BigInt(100), false, '0xmint', 10, 1)],
        [deposit(BigInt(25), '0xpartial', 11, 1)]
      )
    ).to.equal(BigInt(75))
  })
})

describe('mergeCitizenshipMooneyClaim', () => {
  it('keeps the saved amount when the log read fails', () => {
    expect(
      mergeCitizenshipMooneyClaim({
        saved: BigInt(80),
        chainAmount: BigInt(0),
        chainOk: false,
        sawStake: false,
        balance: BigInt(80),
        ceiling: null,
      }).pending
    ).to.equal(BigInt(80))
  })

  it('clears a saved amount once logs show the stake was locked', () => {
    const merged = mergeCitizenshipMooneyClaim({
      saved: BigInt(80),
      chainAmount: BigInt(0),
      chainOk: true,
      sawStake: true,
      balance: BigInt(80),
      ceiling: null,
    })
    expect(merged.pending).to.equal(BigInt(0))
    expect(merged.clearSaved).to.equal(true)
  })

  it('hides MOONEY that was just locked until the deposit log catches up', () => {
    const merged = mergeCitizenshipMooneyClaim({
      saved: BigInt(0),
      chainAmount: BigInt(100),
      chainOk: true,
      sawStake: true,
      balance: BigInt(0),
      ceiling: BigInt(0),
    })
    expect(merged.pending).to.equal(BigInt(0))
    expect(merged.clearCeiling).to.equal(false)
  })

  it('keeps the remainder when logs come back empty', () => {
    const merged = mergeCitizenshipMooneyClaim({
      saved: BigInt(60),
      chainAmount: BigInt(0),
      chainOk: true,
      sawStake: false,
      balance: BigInt(60),
      ceiling: BigInt(60),
    })
    expect(merged.pending).to.equal(BigInt(60))
    expect(merged.clearCeiling).to.equal(false)
    expect(merged.clearSaved).to.equal(false)
  })

  it('trusts the chain once it falls to the remainder left after the lock', () => {
    const merged = mergeCitizenshipMooneyClaim({
      saved: BigInt(60),
      chainAmount: BigInt(60),
      chainOk: true,
      sawStake: true,
      balance: BigInt(60),
      ceiling: BigInt(60),
    })
    expect(merged.pending).to.equal(BigInt(60))
    expect(merged.clearCeiling).to.equal(true)
  })
})

describe('reading MOONEY amounts from logs', () => {
  const encode = (types: string[], values: any[]) =>
    ethers.utils.defaultAbiCoder.encode(types, values)
  const stake = (amount: bigint, locked: boolean) => ({
    topics: [ethers.utils.id('Stake(address,uint256,bool)')],
    data: encode(['uint256', 'bool'], [amount.toString(), locked]),
  })

  for (const amount of [
    BigInt(0),
    BigInt('123456789012345678901234567'),
    BigInt(2) ** BigInt(255),
  ]) {
    it(`reads ${amount} as it was written`, () => {
      expect(decodeStakeLog(stake(amount, true))).to.include({ amount, locked: true })
      expect(decodeStakeLog(stake(amount, false))).to.include({ amount, locked: false })
      const deposit = {
        topics: [ethers.utils.id('Deposit(address,uint256,uint256,int128,uint256)')],
        data: encode(['uint256', 'int128', 'uint256'], [amount.toString(), '-5', '1790000000']),
      }
      expect(decodeDepositLog(deposit)?.amount).to.equal(amount)
      expect(decodeStakeLog(deposit)).to.equal(null)
      expect(decodeDepositLog(stake(amount, true))).to.equal(null)
    })
  }

  it('finds the stake that still needs a lock', () => {
    const other = { topics: [ethers.utils.id('Transfer(address,address,uint256)')], data: '0x' }
    const logs = [other, stake(BigInt(5), true), stake(BigInt(7), false)]
    expect(unlockedStakeFromReceipt({ logs })).to.equal(BigInt(7))
    expect(unlockedStakeFromReceipt({ logs: logs.slice(0, 2) })).to.equal(null)
    expect(unlockedStakeFromReceipt(null)).to.equal(null)
  })
})

describe('MOONEY the checkout holds until it is locked', () => {
  const MOONEY = BigInt(10) ** BigInt(18)
  const NOW = 1_800_000_000
  const YEAR = 31_536_000
  const WEEK = 604_800
  const VE = '0x' + 'e'.repeat(40)
  const held = { amount: BigInt(900) * MOONEY, releaseAt: NOW + YEAR }
  const none = { amount: BigInt(0), end: 0 }
  const plan = (changes: Partial<Parameters<typeof heldMooneyLockSteps>[0]> = {}) =>
    heldMooneyLockSteps({
      held,
      lock: none,
      balance: MOONEY,
      allowance: BigInt(0),
      ve: VE,
      now: NOW,
      ...changes,
    })
  const names = (steps: { method: string }[]) => steps.map((step) => step.method)

  it('takes a new Citizen from the first approval to a full lock', () => {
    const steps = plan()
    expect(names(steps)).to.deep.equal(['approve', 'create_lock', 'lockHeldMooney'])
    // The one MOONEY that opens the lock, and what is held. Never more than that.
    expect(steps[0].params).to.deep.equal([VE, BigInt(901) * MOONEY])
    expect(steps[1].params).to.deep.equal([MOONEY, BigInt(NOW + YEAR)])
  })

  it('locks only one of the MOONEY that was in the wallet before', () => {
    expect(plan({ balance: BigInt(5000) * MOONEY })[1].params[0]).to.equal(MOONEY)
    expect(plan({ balance: MOONEY / BigInt(2) })[1].params[0]).to.equal(MOONEY / BigInt(2))
  })

  it('continues after a step that failed', () => {
    const allowance = BigInt(901) * MOONEY
    expect(names(plan({ allowance }))).to.deep.equal(['create_lock', 'lockHeldMooney'])
    const lock = { amount: MOONEY, end: NOW + YEAR - 3 * 86_400 }
    expect(names(plan({ lock, balance: BigInt(0), allowance: held.amount }))).to.deep.equal([
      'lockHeldMooney',
    ])
  })

  it('makes a lock that ends too early longer, up to what the checkout asks for', () => {
    const at = (end: number) => plan({ lock: { amount: MOONEY, end }, allowance: held.amount })
    expect(names(at(held.releaseAt - WEEK))).to.deep.equal(['lockHeldMooney'])
    const steps = at(held.releaseAt - WEEK - 1)
    expect(names(steps)).to.deep.equal(['increase_unlock_time', 'lockHeldMooney'])
    const end = Math.floor(Number(steps[0].params[0]) / WEEK) * WEEK
    expect(end + WEEK).to.be.at.least(held.releaseAt)
    expect(end).to.be.greaterThan(held.releaseAt - WEEK - 1)
  })

  it('empties an expired lock first and opens the next one from it', () => {
    const steps = plan({
      lock: { amount: BigInt(40) * MOONEY, end: NOW - 1 },
      balance: BigInt(0),
    })
    expect(names(steps)).to.deep.equal(['withdraw', 'approve', 'create_lock', 'lockHeldMooney'])
    expect(steps[2].params[0]).to.equal(MOONEY)
  })

  it('says so when there is no MOONEY to open a lock with', () => {
    expect(() => plan({ balance: BigInt(0) })).to.throw('NO_MOONEY_TO_OPEN_A_LOCK')
  })

  it('lasts as long as the checkout asks when the clock of the device is behind', () => {
    expect(plan({ now: NOW - 3600 })[1].params[1]).to.equal(BigInt(held.releaseAt))
  })

  it('is found in the receipt of the purchase', () => {
    const log = {
      topics: [ethers.utils.id('MooneyHeld(address,uint256,uint256,uint256)')],
      data: '0x',
    }
    expect(heldStakeInReceipt({ logs: [{ topics: [] }, log] })).to.equal(true)
    expect(heldStakeInReceipt({ logs: [{ topics: [] }] })).to.equal(false)
    expect(heldStakeInReceipt(null)).to.equal(false)
  })
})
