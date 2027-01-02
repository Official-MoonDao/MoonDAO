/**
 * Unit tests for feature logic that the component suite does not exercise.
 * No network. Each describe is one feature.
 */
import { expect } from 'chai'
import CitizenCheckoutV3ABI from 'const/abis/CitizenCheckoutV3.json'
import CitizenCheckoutV2ABI from 'const/abis/CitizenCheckoutV2.json'
import { createThirdwebClient, encode, getContract, prepareContractCall } from 'thirdweb'
import fs from 'fs'
import path from 'path'
import { BigNumber, ethers } from 'ethers'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import JoinHero from '@/components/join/JoinHero'
import CitizenCheckoutProgress from '@/components/onboarding/CitizenCheckoutProgress'
import TeamCheckoutProgress from '@/components/onboarding/TeamCheckoutProgress'
import { friendlyMintError, priceChanged } from '@/lib/onboarding/mintErrors'
import { passportLine } from '@/lib/onboarding/passportLine'
import { waitUntil } from '@/lib/onboarding/waitUntil'
import { needsEmbeddedWallet } from '@/lib/privy/embeddedWallet'
import {
  computeMovedSquareCrop,
  computeResizedSquareCropFromPoint,
  computeResponsiveCropScale,
} from '@/lib/onboarding/cropGeometry'
import { parseLocationData, locationGroupKey } from '@/lib/citizen/citizenDataService'
import { pinBlobOrFile } from '@/lib/ipfs/pinBlobOrFile'
import {
  buildTeamCheckoutProgressView,
  clearCompletedTeamMint,
  clearUnresolvedTeamCheckoutPayment,
  confirmTeamPayment,
  findEarlierTeamPayment,
  payAndRecordTeamPayment,
  readCompletedTeamMint,
  readUnresolvedTeamCheckoutPayment,
  RevertedTeamPaymentError,
  shouldBlockTeamRepayment,
  teamPaymentErrorMessage,
  TEAM_CHECKOUT_PROGRESS_STEPS,
  UnconfirmedTeamPaymentError,
  withTeamPaymentLock,
  writeCompletedTeamMint,
  writeUnresolvedTeamCheckoutPayment,
  type TeamCheckoutSubstate,
  type UnresolvedTeamCheckoutPayment,
} from '@/lib/onboarding/teamCheckoutState'
import { logoBackground } from '@/lib/onboarding/teamLogo'
import {
  clearTeamProfileDraftSession,
  readTeamProfileDraftFromSession,
  sameTeamProfile,
  validateTeamProfileInput,
  writeTeamProfileDraftToSession,
} from '@/lib/onboarding/teamProfile'
import {
  buildCheckoutProgressView,
  CHECKOUT_PROGRESS_STEPS,
  clearUnresolvedCheckoutPayment,
  DISCOUNT_TRANSFER_GAS_UNITS,
  evaluateCheckoutBalance,
  matchesSavedDiscountPayment,
  pendingPaymentOutcome,
  readUnresolvedCheckoutPayment,
  restoredCheckoutSubstate,
  runPostMintNonCriticalTasks,
  shouldBlockRepayment,
  writeUnresolvedCheckoutPayment,
  type CheckoutProgressSubstate,
} from '@/lib/onboarding/citizenCheckoutState'
import {
  deleteCitizenContact,
  isNativeContactId,
  mayAccessNativeContact,
  readCitizenContact,
  saveCitizenContact,
  validateCitizenContactInput,
} from '@/lib/citizen/contactStore'
import { generateInviteToken } from '@/lib/citizen/inviteTokens'
import {
  extractPrivyUserEmail,
  normalizeOtpCode,
  validateCitizenProfileInput,
  waitForPrivyAccessToken,
} from '@/lib/onboarding/citizenProfile'
import { isValidContributorEmail } from '@/lib/contribution/validateContributorEmail'
import { contributionGasSponsorKey } from '@/lib/contributions/contributionGas'
import { newsletterClientIp } from '@/lib/convert-kit/subscribeRateLimit'
import { getHumanTime } from '@/lib/dashboard/dashboard-utils.ts/getHumanTime'
import { parseAnnouncementText } from '@/lib/dashboard/dashboard-utils.ts/parseAnnouncementText'
import {
  BET_EVENT_SIGNATURE,
  FUNDING_EVENT_SIGNATURE,
  TRADE_EVENT_SIGNATURE,
} from '@/lib/deprize/eventSignatures'
import { parseBookParams } from '@/lib/forecasts/bookParams'
import { hatTreeMatches } from '@/lib/hats/hatTreeMatches'
import {
  calculateRedeemValue,
  calculateTokensFromPayment,
  formatTokenAmount,
} from '@/lib/juicebox/tokenCalculations'
import { stationOffsetM } from '@/lib/lunar-atlas/skyplan'
import {
  isEligibleForMarketplaceGas,
  marketplaceGasGlobalKey,
  marketplaceGasRequiredUsdcUnits,
  marketplaceGasSponsorKey,
  MIN_USDC_FOR_GAS_SPONSORSHIP_UNITS,
} from '@/lib/marketplace/marketplaceGas'
import { checkoutProfileTuple, citizenCheckoutMintCall } from '@/lib/subscription/citizenCheckout'
import {
  renewalOnrampContext,
  renewalResumeMatches,
} from '@/lib/subscription/renewalOnrampResume'
import { pickChainWithMaxNativeBalance } from '@/lib/mission/contributeModalDefaultChain'
import { formatEthFiveSigFigs } from '@/lib/mission/formatEthFiveSigFigs'
import { formatUsdCompact, milestoneSegmentProgress } from '@/lib/mission/milestoneProgress'
import {
  canAutoSwapUsdcToEth,
  classifySwapActionStatus,
  computeUsdcAmountToSwap,
  computeUsdcNeededForEth,
} from '@/lib/onramp/autoSwapUsdcToEth'
import {
  defaultFiatCurrencyForCountry,
  isStripeCryptoOnrampRegion,
} from '@/lib/onramp/fiatCurrency'
import {
  coinbaseEventErrorMessage,
  coinbaseOrderErrorMessage,
  privyOtpErrorMessage,
} from '@/lib/coinbase/onrampErrors'
import { formatUsd } from '@/lib/onramp/formatFiat'
import { matchesOnrampReturnIntent, pendingCardAutoSwapIntent } from '@/lib/onramp/onrampReturn'
import { paymentOptions } from '@/lib/onramp/paymentOptions'
import { isMoonPayExpressEligible } from '@/lib/moonpay/express'
import {
  canPayWithApplePayQr,
  chooseDefaultOnrampProvider,
  detectMobileDevice,
  orderedOnrampProviders,
  type OnrampProvider,
} from '@/lib/onramp/providerSelection'
import formatPressDate from '@/lib/press/formatPressDate'
import { getLinkedEvmAddresses } from '@/lib/privy/linkedEvmAddresses'
import { getProjectDisplayName, isUntitledLike } from '@/lib/project/getProjectDisplayName'
import { parseCycleParams } from '@/lib/proposals/parseCycleParams'
import { arbitrum, arbitrumSepolia, base, ethereum } from '@/lib/rpc/chains'
import { parseSafeTxGas, resolveSafeExecutionGasLimit } from '@/lib/safe/executionGas'
import { citizenRowToNFT, teamRowToNFT } from '@/lib/tableland/convertRow'
import {
  getIncrementalCache,
  getSimpleCache,
  hashObject,
  setSimpleCache,
  updateIncrementalCache,
  withIncrementalCache,
  withSimpleCache,
} from '@/lib/treasury/incrementalCache'
import { answerByFieldId } from '@/lib/typeform/answerByFieldId'
import { formatCitizenFormData, formatCitizenShortFormData } from '@/lib/typeform/citizenFormData'
import formatTeamFormData from '@/lib/typeform/teamFormData'
import { getBlocksInTimeframe } from '@/lib/utils/blocks'
import { fromWad, NumberType, transformNumber, wadToFloat } from '@/lib/utils/bigNumbers'
import {
  daysUntilDay,
  endOfConfigDeadline,
  formatQuarterCycleLabel,
  formatSubmissionWindowClose,
  formatTimeUntilDeadline,
  getThirdThursdayOfQuarterTimestamp,
  submissionWindowClosesAt,
} from '@/lib/utils/dates'
import { isSerializedFile } from '@/lib/utils/files'
import { getAttribute } from '@/lib/utils/nft'
import {
  formatContributionOutput,
  formatNumberWithCommas,
  formatNumberWithCommasAndDecimals,
  stringToNumber,
  truncateTokenValue,
} from '@/lib/utils/numbers'
import { getBudget, normalizeJsonString } from '@/lib/utils/rewards'
import {
  addHttpsIfMissing,
  bufferToHex,
  bytesOfString,
  removeMarkdownFormatting,
  tokenSymbolText,
} from '@/lib/utils/strings'
import { daysFromNowTimestamp, formatHistoricalDate, secondsToMS } from '@/lib/utils/timestamp'
import {
  formatStageDisplay,
  getCurrentLevel,
  getHighestQualifyingStage,
  getNextUnclamedThreshold,
  getProgressSummary,
  getProgressThreshold,
  type StagedQuestProgress,
} from '@/lib/xp/staged-quest-info'
import { payoutMultiple } from '@/lib/deprize/format'
import { ordinal } from '@/components/elections/RankedBallot'
import { hasFinalReport } from '@/lib/project/projectListing'

const DAY = 24 * 60 * 60 * 1000
const ADDRESS = '0x' + 'ab'.repeat(20)

function withNow(at: number, run: () => void) {
  const real = Date.now
  Date.now = () => at
  try {
    run()
  } finally {
    Date.now = real
  }
}

function answer(id: string, fields: Record<string, unknown>) {
  return { field: { id }, ...fields }
}

function quest(partial: Partial<StagedQuestProgress>): StagedQuestProgress {
  return {
    stages: [],
    userHighestStage: 0,
    currentUserMetric: 0,
    nextClaimableStage: null,
    nextStageThreshold: null,
    nextStageXP: null,
    totalClaimableXP: 0,
    progressToNext: 0,
    isMaxStageReached: false,
    ...partial,
  }
}

describe('project display names', () => {
  it('treats blank and Untitled headings as missing', () => {
    expect(isUntitledLike(null)).to.equal(true)
    expect(isUntitledLike('  ')).to.equal(true)
    expect(isUntitledLike('Untitled project')).to.equal(true)
    expect(isUntitledLike('My Untitled draft')).to.equal(false)
  })

  it('prefers a real project name, then the proposal title, then the body', () => {
    expect(getProjectDisplayName({ name: 'Habitat printer' } as any)).to.equal('Habitat printer')
    expect(
      getProjectDisplayName({ name: 'Untitled' } as any, { title: 'Printer', body: '# Ignored' })
    ).to.equal('Printer')
    expect(
      getProjectDisplayName({ name: '' } as any, {
        title: 'Untitled',
        body: '# Untitled\n\nAuthor: Ada\n\nPlease read the template\n\nA real first line',
      })
    ).to.equal('A real first line')
  })

  it('cleans markdown and cuts a runaway line at 200 characters', () => {
    const long = 'A'.repeat(210)
    expect(
      getProjectDisplayName({ name: 'untitled' } as any, {
        body: `[${long}](https://example.com)`,
      })
    ).to.equal('A'.repeat(200))
    expect(
      getProjectDisplayName({ name: 'untitled' } as any, {
        body: '![photo](https://example.com/a.png)',
      })
    ).to.equal('photo')
  })

  it('falls back when nothing usable is stored', () => {
    expect(getProjectDisplayName(null)).to.equal('Untitled Project')
    expect(getProjectDisplayName({ name: 'Untitled' } as any, { title: '', body: '# ' })).to.equal(
      'Untitled Project'
    )
  })
})

describe('mission funding display', () => {
  const milestones = [
    { usd: 5_000, label: 'b' },
    { usd: 1_000, label: 'a' },
  ] as any

  it('measures progress inside the current leg and sorts milestones', () => {
    expect(milestoneSegmentProgress(0, []).allMilestonesComplete).to.equal(false)
    const start = milestoneSegmentProgress(250, milestones)
    expect(start).to.include({
      progressPercent: 25,
      segmentStartUsd: 0,
      segmentEndUsd: 1_000,
      nextMilestoneIndex: 0,
      allMilestonesComplete: false,
    })
    const mid = milestoneSegmentProgress(3_000, milestones)
    expect(mid.progressPercent).to.equal(50)
    expect(mid.segmentStartUsd).to.equal(1_000)
    expect(milestoneSegmentProgress(5_000, milestones).allMilestonesComplete).to.equal(true)
    expect(milestoneSegmentProgress(9_000, milestones).progressPercent).to.equal(100)
  })

  it('compacts dollars the way the milestone bar labels them', () => {
    expect(formatUsdCompact(999)).to.equal('$999')
    expect(formatUsdCompact(1_000)).to.equal('$1K')
    expect(formatUsdCompact(1_500)).to.equal('$2K')
    expect(formatUsdCompact(1_000_000)).to.equal('$1M')
    expect(formatUsdCompact(2_400_000)).to.equal('$2.4M')
  })

  it('prints ETH with five significant figures and refuses non-amounts', () => {
    expect(formatEthFiveSigFigs(0)).to.equal('0')
    expect(formatEthFiveSigFigs(Number.NaN)).to.equal('0')
    expect(formatEthFiveSigFigs(-0.1)).to.equal('0')
    expect(formatEthFiveSigFigs(12345.678)).to.equal('12,346')
    expect(formatEthFiveSigFigs(0.000123456)).to.equal('0.00012346')
  })
})

describe('contributor email', () => {
  it('accepts a trimmed address and rejects everything else', () => {
    expect(isValidContributorEmail('  ada@moondao.com  ')).to.equal(true)
    expect(isValidContributorEmail('ada@moondao.com')).to.equal(true)
    expect(isValidContributorEmail(null)).to.equal(false)
    expect(isValidContributorEmail('not-an-email')).to.equal(false)
    expect(isValidContributorEmail(`${'a'.repeat(250)}@b.co`)).to.equal(false)
  })
})

describe('hat tree ids', () => {
  it('matches padded hex to the same integer and falls back to text', () => {
    expect(hatTreeMatches('0x0000000000000000000000000000000000000001', '1')).to.equal(true)
    expect(hatTreeMatches('0x10', '16')).to.equal(true)
    expect(hatTreeMatches('not-a-number', 'not-a-number')).to.equal(true)
    expect(hatTreeMatches('foo', 'bar')).to.equal(false)
  })
})

describe('forecast book params', () => {
  it('accepts either chain field and a positive integer id', () => {
    expect(parseBookParams({ chain: ' arbitrum ', deprizeId: '7' })).to.deep.equal({
      ok: true,
      chainSlug: 'arbitrum',
      deprizeId: 7,
    })
    expect(parseBookParams({ chainSlug: 'sepolia', deprizeId: 3 }).ok).to.equal(true)
    expect(parseBookParams({ deprizeId: 1 })).to.deep.equal({ ok: false, error: 'missing-chain' })
    expect(parseBookParams({ chain: 'arbitrum', deprizeId: 0 })).to.deep.equal({
      ok: false,
      error: 'missing-deprizeId',
    })
    expect(parseBookParams({ chain: 'arbitrum', deprizeId: 1.5 }).ok).to.equal(false)
  })
})

describe('linked wallets', () => {
  it('keeps valid EVM addresses once, lowercased, and skips junk', () => {
    const addresses = getLinkedEvmAddresses(
      {
        wallet: { address: ADDRESS.toUpperCase() },
        linkedAccounts: [{ address: ADDRESS }, { address: 'not-a-wallet' }, { address: '0x123' }],
      },
      ADDRESS
    )
    expect(addresses).to.deep.equal([ADDRESS.toLowerCase()])
    expect(getLinkedEvmAddresses(null, '0x123')).to.deep.equal([])
    expect(getLinkedEvmAddresses({ linkedAccounts: 'nope' } as any, ADDRESS)).to.deep.equal([
      ADDRESS.toLowerCase(),
    ])
  })
})

describe('press dates', () => {
  it('prints only the precision that was stored', () => {
    expect(formatPressDate('2024')).to.equal('2024')
    expect(formatPressDate('2024-03')).to.equal('March 2024')
    expect(formatPressDate('2024-03-05')).to.equal('March 5, 2024')
    expect(formatPressDate('2024-13')).to.equal('2024')
  })
})

describe('tableland rows as NFTs', () => {
  it('fills missing team fields and keeps citizen location as JSON', () => {
    const team = teamRowToNFT({ id: 4, name: 'Aethero' })
    expect(team.metadata.name).to.equal('Aethero')
    expect(team.metadata.attributes.find((a: any) => a.trait_type === 'website').value).to.equal('')
    const citizen = citizenRowToNFT({
      id: 9,
      name: 'Ada',
      location: { lat: 1, lng: 2 },
      owner: ADDRESS,
    })
    expect(citizen.owner).to.equal(ADDRESS)
    expect(citizen.metadata.attributes[0].value).to.equal(JSON.stringify({ lat: 1, lng: 2 }))
  })
})

describe('newsletter client ip', () => {
  function req(headers: Record<string, string | string[]>, remote?: string) {
    return { headers, socket: { remoteAddress: remote } } as any
  }

  it('prefers the edge header, then the first forwarded address', () => {
    expect(
      newsletterClientIp(
        req({
          'x-vercel-proxied-for': '1.1.1.1',
          'x-forwarded-for': '9.9.9.9',
        })
      )
    ).to.equal('1.1.1.1')
    expect(newsletterClientIp(req({ 'x-forwarded-for': ' 8.8.8.8:443, 1.1.1.1 ' }))).to.equal(
      '8.8.8.8'
    )
    expect(newsletterClientIp(req({ 'cf-connecting-ip': ['::ffff:10.0.0.8'] }))).to.equal(
      '10.0.0.8'
    )
    expect(newsletterClientIp(req({}, '127.0.0.1'))).to.equal('127.0.0.1')
    expect(newsletterClientIp(req({}))).to.equal('0.0.0.0')
  })
})

describe('contribution gas sponsorship key', () => {
  it('scopes the daily cap to the chain and the lowercased wallet', () => {
    expect(contributionGasSponsorKey(42161, ADDRESS.toUpperCase())).to.equal(
      `contributions:gas:42161:${ADDRESS.toLowerCase()}`
    )
  })
})

describe('staged quest progress', () => {
  const stages = [
    { threshold: BigInt(5), xpAmount: BigInt(10), active: true },
    { threshold: BigInt(10), xpAmount: BigInt(20), active: true },
    { threshold: BigInt(20), xpAmount: BigInt(40), active: false },
  ]

  it('names the stage the user is working toward, not one they already finished', () => {
    expect(formatStageDisplay(0)).to.equal('Stage 1')
    expect(getCurrentLevel(2)).to.equal(3)
    const early = quest({ stages, currentUserMetric: 0 })
    expect(getHighestQualifyingStage(early)).to.equal(1)
    expect(getNextUnclamedThreshold(early)).to.equal(5)
    const mid = quest({ stages, currentUserMetric: 7 })
    expect(getHighestQualifyingStage(mid)).to.equal(1)
    expect(getNextUnclamedThreshold(mid)).to.equal(10)
    expect(getHighestQualifyingStage(quest({ stages, currentUserMetric: 12 }))).to.equal(2)
    const done = quest({ stages, currentUserMetric: 25 })
    expect(getNextUnclamedThreshold(done)).to.equal(20)
  })

  it('holds the bar on an unclaimed stage and ignores inactive stages', () => {
    const unclaimed = quest({ stages, currentUserMetric: 12, totalClaimableXP: 20 })
    expect(getProgressThreshold(unclaimed)).to.equal(10)
    const claimed = quest({ stages, currentUserMetric: 12, totalClaimableXP: 0 })
    expect(getProgressThreshold(claimed)).to.equal(20)
    expect(getProgressSummary(quest({ isMaxStageReached: true }))).to.equal('Max level reached!')
    expect(
      getProgressSummary(
        quest({ nextClaimableStage: 0, totalClaimableXP: 15, nextStageThreshold: 10 })
      )
    ).to.equal('Ready to claim 15 XP!')
    expect(getProgressSummary(quest({ nextStageThreshold: 10, currentUserMetric: 4 }))).to.equal(
      '6 more needed for next level'
    )
  })
})

describe('typeform answers', () => {
  const answers = [
    answer('RkBAEVN40hLw', { text: 'Ada' }),
    answer('LzGGOX3e8Sfv', { email: 'ada@moondao.com' }),
    answer('W0uayCnonUN7', { boolean: true }),
    answer('14C5JA01MntJ', { text: 'Grace' }),
    answer('JEiG9XCW6M73', { email: 'grace@moondao.com' }),
    answer('ODbjYccwMg1E', { text: 'Aethero' }),
    answer('MfYME9ERpJR6', { boolean: false }),
  ]

  it('maps citizen and team fields and treats a missing view as private', () => {
    expect(answerByFieldId(answers, 'missing')).to.equal(undefined)
    const citizen = formatCitizenFormData(answers, 'resp-1')
    expect(citizen).to.include({
      name: 'Ada',
      email: 'ada@moondao.com',
      view: 'public',
      description: '',
      formResponseId: 'resp-1',
    })
    expect(formatCitizenShortFormData(answers, 'resp-2')).to.deep.equal({
      name: 'Grace',
      email: 'grace@moondao.com',
      formResponseId: 'resp-2',
    })
    const log = console.log
    console.log = () => undefined
    try {
      expect(formatTeamFormData(answers, 'resp-3').view).to.equal('private')
      expect(formatTeamFormData(answers, 'resp-3').name).to.equal('Aethero')
    } finally {
      console.log = log
    }
  })
})

describe('juicebox quotes', () => {
  it('returns zero instead of throwing when the ruleset or the amounts are missing', () => {
    expect(calculateTokensFromPayment('', [])).to.equal('0')
    expect(calculateTokensFromPayment('1', [null, null])).to.equal('0')
    expect(calculateRedeemValue('1', '0', '5')).to.equal('0')
    expect(calculateRedeemValue('nope', '1', '1')).to.equal('0')
    expect(formatTokenAmount('')).to.equal('0')
    expect(formatTokenAmount('not-a-number')).to.equal('0')
  })

  it('applies the redemption rate and trims token decimals', () => {
    const one = BigInt(10) ** BigInt(18)
    expect(calculateRedeemValue(one, one * BigInt(2), one * BigInt(4), 10000)).to.equal('2')
    expect(calculateRedeemValue(one, one * BigInt(2), one * BigInt(4), 5000)).to.equal('1')
    expect(formatTokenAmount(one + one / BigInt(2))).to.equal('1.5')
    expect(formatTokenAmount(BigInt(1_500_000), 6)).to.equal('1.5')
  })

  it('accepts a ruleset weight written in scientific notation', () => {
    const quote = calculateTokensFromPayment('1000000000000000000', [
      { weight: 1e21 },
      { reservedPercent: 0 },
    ])
    expect(quote).to.not.equal('0')
    expect(Number(quote)).to.be.greaterThan(0)
  })
})

describe('treasury caches', () => {
  it('hashes stably and serves fresh incremental rows without a refetch', async () => {
    expect(hashObject({ a: 1 })).to.equal(hashObject({ a: 1 }))
    expect(hashObject({ wallet: ADDRESS, amount: 123456789 })).to.have.length(16)
    expect(hashObject({ a: 2 })).to.not.equal(hashObject({ a: 1 }))

    const key = `unit-incremental-${Date.now()}`
    let fetches = 0
    const first = await withIncrementalCache(key, 'internalTransactions', async () => {
      fetches += 1
      return [{ id: 1, at: 10 }]
    })
    const second = await withIncrementalCache(key, 'internalTransactions', async () => {
      fetches += 1
      return [{ id: 99, at: 99 }]
    })
    expect(fetches).to.equal(1)
    expect(second).to.deep.equal(first)

    updateIncrementalCache(
      key,
      [
        { id: 1, at: 10 },
        { id: 2, at: 20 },
      ],
      {
        replace: false,
        getTimestamp: (row: { at: number }) => row.at,
      }
    )
    const cached = getIncrementalCache<{ id: number }>(key, 'internalTransactions')
    expect(cached?.data.map((row) => row.id)).to.deep.equal([1, 2])
    expect(cached?.shouldRefresh).to.equal(false)
  })

  it('marks an incremental cache stale after its window and expires a simple price', () => {
    const key = `unit-stale-${Date.now()}`
    const start = 1_700_000_000_000
    withNow(start, () => {
      updateIncrementalCache(key, [{ id: 1 }], { replace: true })
      setSimpleCache('unit-eth', 2200, 'ethPrice')
    })
    withNow(start + 6 * 60 * 60 * 1000 + 1, () => {
      expect(getIncrementalCache(key, 'internalTransactions')?.shouldRefresh).to.equal(true)
    })
    withNow(start + 60 * 1000, () => {
      expect(getSimpleCache('unit-eth', 'ethPrice')).to.equal(2200)
    })
    withNow(start + 60 * 1000 + 1, () => {
      expect(getSimpleCache('unit-eth', 'ethPrice')).to.equal(null)
    })
  })

  it('does not treat a cached zero as a miss', async () => {
    const key = `unit-zero-${Date.now()}`
    let fetches = 0
    await withSimpleCache(key, 'ethPrice', async () => {
      fetches += 1
      return 0
    })
    const again = await withSimpleCache(key, 'ethPrice', async () => {
      fetches += 1
      return 9
    })
    expect(again).to.equal(0)
    expect(fetches).to.equal(1)
  })
})

describe('number formatting', () => {
  it('truncates by token and keeps grouping', () => {
    expect(truncateTokenValue('1,234.567891', 'ETH')).to.equal('1,234.56789')
    expect(truncateTokenValue('1.239', 'USDC')).to.equal('1.24')
    expect(truncateTokenValue('1000.5', 'DAI')).to.equal('1,000.5')
    expect(truncateTokenValue(3, 'OTHER')).to.equal('3')
    expect(formatNumberWithCommas('1234.5')).to.equal('1,234.5')
    expect(formatNumberWithCommasAndDecimals('nope')).to.equal('0.00')
    expect(formatNumberWithCommasAndDecimals(1, 2)).to.equal('1.00')
  })

  it('converts wad amounts and empty inputs', () => {
    expect(stringToNumber('1.239', 2)).to.equal('1.24')
    expect(fromWad('1000000000000000000')).to.equal('1')
    expect(fromWad('1500000000000000000')).to.equal('1.5')
    expect(wadToFloat('2000000000000000000')).to.equal(2)
    expect(transformNumber(0, NumberType.bignumber).toString()).to.equal('0')
    expect(transformNumber('', NumberType.number)).to.equal(0)
    const one = transformNumber(BigNumber.from(10).pow(18), NumberType.number, 2)
    expect(one).to.equal('1.00')
  })

  it('formats contribution amounts by size', () => {
    expect(formatContributionOutput(0)).to.equal(0)
    expect(formatContributionOutput(Number.NaN)).to.equal(0)
    expect(formatContributionOutput(1.9)).to.equal('1')
    expect(formatContributionOutput(0.009)).to.equal('0.009')
    expect(formatContributionOutput(0.056)).to.equal('0.05')
    expect(formatContributionOutput(0.56)).to.equal('0.5')
  })
})

describe('nft attributes and serialized files', () => {
  it('finds a trait and rejects a payload that is not a data URL', () => {
    expect(getAttribute(null as any, 'website')).to.equal(null)
    expect(
      getAttribute([{ trait_type: 'website', value: 'https://moondao.com' }], 'website')
    ).to.deep.equal({ trait_type: 'website', value: 'https://moondao.com' })
    expect(getAttribute([{ trait_type: 'website', value: '' }], 'discord')).to.equal(undefined)
    expect(
      isSerializedFile({ name: 'a.png', type: 'image/png', data: 'data:image/png;base64,AA' })
    ).to.equal(true)
    expect(isSerializedFile({ name: 'a.png', data: 'https://example.com' })).to.equal(false)
    expect(isSerializedFile(null)).to.equal(null)
  })
})

describe('event signatures and block estimates', () => {
  it('keeps the chain event names the indexers decode', () => {
    expect(BET_EVENT_SIGNATURE).to.include('event Bet(')
    expect(BET_EVENT_SIGNATURE).to.include('address indexed bettor')
    expect(TRADE_EVENT_SIGNATURE).to.include('event AMMOutcomeTokenTrade(')
    expect(FUNDING_EVENT_SIGNATURE).to.include('event AMMFundingChanged(')
  })

  it('uses the chain block time and defaults to Arbitrum', () => {
    expect(getBlocksInTimeframe({ name: 'arbitrum' }, 15)).to.equal(225)
    expect(getBlocksInTimeframe({ name: 'ethereum' }, 1)).to.equal(5)
    expect(getBlocksInTimeframe({}, 1)).to.equal(15)
  })
})

describe('dates', () => {
  it('counts days until a weekday and closes a named deadline at the end of that UTC day', () => {
    const sunday = new Date(2026, 10, 1)
    expect(daysUntilDay(sunday, 'Sunday')).to.equal(7)
    expect(daysUntilDay(sunday, 'Monday')).to.equal(1)
    expect(() => daysUntilDay(sunday, 'Someday')).to.throw('Invalid day provided')
    expect(endOfConfigDeadline('October 8, 2026').toISOString()).to.equal(
      '2026-10-08T23:59:59.999Z'
    )
    expect(formatQuarterCycleLabel(1, 2026)).to.equal('Q1 2026')
    const thirdThursday = getThirdThursdayOfQuarterTimestamp(1, 2026)
    expect(thirdThursday.getFullYear()).to.equal(2026)
    expect(thirdThursday.getMonth()).to.equal(0)
    expect(thirdThursday.getDate()).to.equal(15)
  })

  it('labels remaining time from whole days down to a single second', () => {
    const now = Date.now()
    withNow(now, () => {
      expect(formatTimeUntilDeadline(new Date(now - 1000))).to.equal('0 SECONDS')
      expect(formatTimeUntilDeadline(new Date(now + 2 * DAY + 1000))).to.equal('2 DAYS')
      expect(formatTimeUntilDeadline(new Date(now + DAY))).to.equal('24 HOURS, 0 MINUTES')
      expect(formatTimeUntilDeadline(new Date(now + 90 * 60 * 1000))).to.equal(
        '1 HOUR, 30 MINUTES'
      )
      expect(formatTimeUntilDeadline(new Date(now + 60 * 1000))).to.equal('1 MINUTE, 0 SECONDS')
      expect(formatTimeUntilDeadline(new Date(now + 1000))).to.equal('1 SECOND')
    })
  })

  it('rejects a submission deadline that is not a calendar date', () => {
    expect(() => submissionWindowClosesAt('not a date')).to.throw('Invalid deadline date')
    const close = submissionWindowClosesAt('October 8, 2026')
    expect(formatSubmissionWindowClose(close).label).to.equal('October 9, 2026, 3:00 AM Pacific')
  })
})

describe('retro pool math and stored JSON', () => {
  it('takes five percent of non-MOONEY value and decays the MOONEY pool from Q4 2022', () => {
    const empty = getBudget([{ symbol: 'USDC', balance: 10, usd: 10 }], 2026, 1)
    expect(empty).to.deep.equal({ usdBudget: 0, mooneyBudget: 0, ethPrice: 0, usdValue: 0 })

    const tokens = [
      { symbol: 'ETH', balance: 2, usd: 6_000 },
      { symbol: 'USDC', balance: 1_000, usd: 1_000 },
      { symbol: 'stETH', balance: 1, usd: 0 },
      { symbol: 'MOONEY', balance: 5, usd: 999 },
    ]
    const budget = getBudget(tokens, 2023, 1)
    expect(budget.ethPrice).to.equal(3_000)
    expect(budget.usdValue).to.equal(10_000)
    expect(budget.usdBudget).to.equal(500)
    expect(budget.mooneyBudget).to.equal(15_000_000 * 0.95)
    expect(getBudget(tokens, 2022, 4).mooneyBudget).to.equal(15_000_000)
  })

  it('parses distribution JSON that was stored with smart quotes or bare addresses', () => {
    expect(normalizeJsonString(null)).to.deep.equal({})
    expect(normalizeJsonString([1, 2])).to.deep.equal({})
    const obj = { a: 1 }
    expect(normalizeJsonString(obj)).to.equal(obj)
    expect(normalizeJsonString('{“share”: 40}')).to.deep.equal({ share: 40 })
    expect(normalizeJsonString(`{${ADDRESS}: 25}`)).to.deep.equal({ [ADDRESS]: 25 })
    expect(normalizeJsonString('{')).to.deep.equal({})
  })
})

describe('prediction and election labels', () => {
  it('turns a probability into a payout multiple and numbers a ranked ballot', () => {
    expect(payoutMultiple(undefined)).to.equal(undefined)
    expect(payoutMultiple(0)).to.equal(undefined)
    expect(payoutMultiple(Number.NaN)).to.equal(undefined)
    expect(payoutMultiple(25)).to.equal('4.00x')
    expect(payoutMultiple(1)).to.equal('>100x')
    expect(ordinal(1)).to.equal('1st')
    expect(ordinal(2)).to.equal('2nd')
    expect(ordinal(3)).to.equal('3rd')
    expect(ordinal(4)).to.equal('4th')
    expect(ordinal(11)).to.equal('11th')
  })

  it('treats a past project as reported only when a report link exists', () => {
    expect(hasFinalReport({ finalReportIPFS: '', finalReportLink: '' } as any)).to.equal(false)
    expect(hasFinalReport({ finalReportIPFS: 'ipfs://cid' } as any)).to.equal(true)
    expect(hasFinalReport({ finalReportLink: 'https://moondao.com/report' } as any)).to.equal(true)
  })
})

describe('safe execution gas', () => {
  it('ignores a blank or non-positive safeTxGas and refuses to cap below the GS010 floor', () => {
    expect(parseSafeTxGas(undefined)).to.equal(0n)
    expect(parseSafeTxGas({ safeTxGas: '' })).to.equal(0n)
    expect(parseSafeTxGas({ safeTxGas: '0' })).to.equal(0n)
    expect(parseSafeTxGas({ safeTxGas: '-1' })).to.equal(0n)
    expect(parseSafeTxGas({ safeTxGas: 'nope' })).to.equal(0n)
    expect(parseSafeTxGas({ safeTxGas: '100' })).to.equal(100n)

    expect(resolveSafeExecutionGasLimit({ estimatedGas: 0n, isRejectionTx: false })).to.equal(
      500_000n
    )
    expect(resolveSafeExecutionGasLimit({ estimatedGas: null, isRejectionTx: true })).to.equal(
      750_000n
    )
    expect(
      resolveSafeExecutionGasLimit({ estimatedGas: 2_000_000n, isRejectionTx: false })
    ).to.equal(1_500_000n)
    const floor = resolveSafeExecutionGasLimit({
      estimatedGas: 1_000n,
      isRejectionTx: false,
      safeTxGas: 2_000_000n,
    })
    expect(floor > 1_500_000n).to.equal(true)
  })
})

describe('strings, announcements, and clocks', () => {
  it('leaves a scheme alone and strips markdown markers', () => {
    expect(addHttpsIfMissing('')).to.equal('')
    expect(addHttpsIfMissing('http://x.com')).to.equal('http://x.com')
    expect(addHttpsIfMissing('ipfs://cid')).to.equal('ipfs://cid')
    expect(addHttpsIfMissing('example.com')).to.equal('https://example.com')
    expect(removeMarkdownFormatting('# *bold* ~and~ `code`')).to.equal(' bold and code')
    expect(bytesOfString('é')).to.equal(2)
    expect(bufferToHex(Buffer.from('ab'))).to.equal('0x6162')
    expect(tokenSymbolText({ tokenSymbol: 'MOONEY', includeTokenWord: true })).to.equal(
      'MOONEY token'
    )
    expect(tokenSymbolText({ capitalize: true, plural: true })).to.equal('Tokens')
  })

  it('splits an announcement around matches and names a duration', () => {
    expect(parseAnnouncementText('see https://moondao.com today', /https?:\/\/\S+/g)).to.deep.equal(
      ['see ', 'https://moondao.com', ' today']
    )
    expect(getHumanTime(1000)).to.equal('1 second')
    expect(getHumanTime(2000)).to.equal('2 seconds')
    expect(getHumanTime(-90 * 60 * 1000)).to.equal('1 hour')
    expect(getHumanTime(60 * 1000)).to.equal('60 seconds')
  })

  it('builds a unix timestamp a whole number of days ahead', () => {
    const before = Math.floor(Date.now() / 1000)
    const stamp = daysFromNowTimestamp(2)
    const after = Math.floor(Date.now() / 1000)
    expect(stamp).to.be.at.least(before + 2 * 86400)
    expect(stamp).to.be.at.most(after + 2 * 86400)
    expect(secondsToMS(2)).to.equal(2000)
    expect(formatHistoricalDate(Math.floor(Date.now() / 1000))).to.match(/ago$/)
  })
})

describe('citizen locations', () => {
  it('reads every stored location shape and drops sentinel coordinates', () => {
    expect(parseLocationData(undefined)).to.deep.equal({ name: '', lat: null, lng: null })
    expect(parseLocationData('  ')).to.deep.equal({ name: '', lat: null, lng: null })
    expect(parseLocationData('Austin, Texas')).to.deep.equal({
      name: 'Austin, Texas',
      lat: null,
      lng: null,
    })
    expect(parseLocationData('"Austin, Texas"').name).to.equal('Austin, Texas')
    expect(parseLocationData('Antarctica')).to.deep.equal({ name: '', lat: null, lng: null })
    expect(parseLocationData('{"name":"Paris","lat":48.8,"lng":2.3}')).to.deep.equal({
      name: 'Paris',
      lat: 48.8,
      lng: 2.3,
    })
    expect(parseLocationData('{"name":"Nowhere","lat":0,"lng":0}')).to.deep.equal({
      name: 'Nowhere',
      lat: null,
      lng: null,
    })
    expect(parseLocationData('{')).to.deep.equal({ name: '', lat: null, lng: null })
  })

  it('groups pins that a geocoder moved by a few meters', () => {
    expect(locationGroupKey(38.90721, -77.03654)).to.equal(locationGroupKey(38.90719, -77.03651))
    expect(locationGroupKey(38.90721, -77.03654)).to.not.equal(locationGroupKey(40.7, -74))
  })
})

describe('invite tokens', () => {
  it('mints an unguessable url-safe token', () => {
    const token = generateInviteToken()
    expect(token).to.match(/^[A-Za-z0-9_-]{43}$/)
    expect(generateInviteToken()).to.not.equal(token)
  })
})

describe('contribute modal chain pick', () => {
  it('picks the largest balance and breaks ties toward Arbitrum', () => {
    expect(pickChainWithMaxNativeBalance([], [ethereum, arbitrum])).to.equal(ethereum)
    expect(
      pickChainWithMaxNativeBalance(
        [
          { chain: ethereum, wei: BigInt(5) },
          { chain: arbitrum, wei: BigInt(1) },
        ],
        [arbitrum]
      )
    ).to.equal(ethereum)
    expect(
      pickChainWithMaxNativeBalance(
        [
          { chain: ethereum, wei: BigInt(5) },
          { chain: arbitrum, wei: BigInt(5) },
          { chain: base, wei: BigInt(5) },
        ],
        [base, ethereum]
      )
    ).to.equal(arbitrum)
    expect(
      pickChainWithMaxNativeBalance(
        [
          { chain: base, wei: BigInt(2) },
          { chain: arbitrumSepolia, wei: BigInt(2) },
        ],
        [base]
      )
    ).to.equal(arbitrumSepolia)
    expect(
      pickChainWithMaxNativeBalance(
        [
          { chain: base, wei: BigInt(2) },
          { chain: ethereum, wei: BigInt(2) },
        ],
        [ethereum, base]
      )
    ).to.equal(ethereum)
  })
})

describe('lunar atlas sky stations', () => {
  it('places a station east and north from its bearing', () => {
    const east = stationOffsetM({ bearingDeg: 0, ringM: 100, altM: 0, wingBearingDeg: 0 })
    expect(east.eastM).to.be.closeTo(100, 1e-9)
    expect(east.northM).to.be.closeTo(0, 1e-9)
    const north = stationOffsetM({ bearingDeg: 90, ringM: 100, altM: 0, wingBearingDeg: 0 })
    expect(north.eastM).to.be.closeTo(0, 1e-9)
    expect(north.northM).to.be.closeTo(100, 1e-9)
  })
})

describe('cycle query params', () => {
  const fallback = { quarter: 2, year: 2026 }

  it('uses the fallback unless both numbers are in range', () => {
    expect(parseCycleParams({ query: {} } as any, fallback)).to.deep.equal({
      ok: true,
      params: fallback,
    })
    expect(
      parseCycleParams({ query: { quarter: ['4', '1'], year: '2027' } } as any, fallback)
    ).to.deep.equal({ ok: true, params: { quarter: 4, year: 2027 } })
    expect(parseCycleParams({ query: { quarter: '', year: '' } } as any, fallback).ok).to.equal(
      true
    )
    const badQuarter = parseCycleParams({ query: { quarter: 'foo' } } as any, fallback)
    expect(badQuarter.ok).to.equal(false)
    if (!badQuarter.ok) expect(badQuarter.error).to.include('quarter')
    const badYear = parseCycleParams({ query: { year: '2019' } } as any, fallback)
    expect(badYear.ok).to.equal(false)
    expect(parseCycleParams({ query: { quarter: '1.5' } } as any, fallback).ok).to.equal(false)
    expect(parseCycleParams({ query: { quarter: '0' } } as any, fallback).ok).to.equal(false)
  })
})

describe('native citizen onboarding profile & contact store', () => {
  const store = new Map<string, string>()
  let prevUpstashUrl: string | undefined
  let prevUpstashToken: string | undefined

  beforeEach(() => {
    store.clear()
    prevUpstashUrl = process.env.UPSTASH_REDIS_URL
    prevUpstashToken = process.env.UPSTASH_REDIS_TOKEN
    delete process.env.UPSTASH_REDIS_URL
    delete process.env.UPSTASH_REDIS_TOKEN
    ;(global as any).window = {}
    ;(global as any).sessionStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    }
  })

  afterEach(() => {
    if (prevUpstashUrl === undefined) delete process.env.UPSTASH_REDIS_URL
    else process.env.UPSTASH_REDIS_URL = prevUpstashUrl
    if (prevUpstashToken === undefined) delete process.env.UPSTASH_REDIS_TOKEN
    else process.env.UPSTASH_REDIS_TOKEN = prevUpstashToken
    delete (global as any).window
    delete (global as any).sessionStorage
  })

  it('validates citizen profile name and email and normalizes email case', () => {
    expect(validateCitizenProfileInput({ name: '  ', email: 'a@b.co' })).to.deep.equal({
      ok: false,
      field: 'name',
      error: 'Enter a display name or alias.',
    })
    expect(validateCitizenProfileInput({ name: 'MoonWalker', email: 'not-an-email' })).to.deep.equal({
      ok: false,
      field: 'email',
      error: 'Enter a valid email address.',
    })
    expect(
      validateCitizenProfileInput({ name: '  MoonWalker ', email: '  Alex@Example.COM ' })
    ).to.deep.equal({
      ok: true,
      name: 'MoonWalker',
      email: 'alex@example.com',
    })
  })

  it('normalizes 6-digit OTP inputs and extracts Privy user email from email or Google accounts', () => {
    expect(normalizeOtpCode(' 12-34 5678 ')).to.equal('123456')
    expect(extractPrivyUserEmail({ email: { address: 'User@MoonDAO.com' } })).to.equal(
      'user@moondao.com'
    )
    expect(extractPrivyUserEmail({ google: { email: 'Google@MoonDAO.com' } })).to.equal(
      'google@moondao.com'
    )
    expect(
      extractPrivyUserEmail({
        linkedAccounts: [{ type: 'wallet', address: '0xabc' }, { type: 'google_oauth', email: 'OAuth@MoonDAO.com' }],
      })
    ).to.equal('oauth@moondao.com')
    expect(extractPrivyUserEmail({ linkedAccounts: [{ type: 'wallet', address: '0xabc' }] })).to.equal('')
  })

  it('stores, reads, and deletes native citizen contacts with Tableland-safe nat_ IDs', async () => {
    expect(isNativeContactId('nat_12345678')).to.equal(true)
    expect(isNativeContactId('0000')).to.equal(false)
    expect(isNativeContactId('tf_response_abc')).to.equal(false)
    expect(isNativeContactId("nat_bad'quote")).to.equal(false)
    expect(validateCitizenContactInput({ name: 'A', email: 'bad' }).ok).to.equal(false)

    const { contactId } = await saveCitizenContact({
      name: '  Luna  ',
      email: 'LUNA@Example.com',
      ownerPrivyUserId: 'did:privy:luna',
    })
    expect(isNativeContactId(contactId)).to.equal(true)
    const loaded = await readCitizenContact(contactId)
    expect(loaded?.name).to.equal('Luna')
    expect(loaded?.email).to.equal('luna@example.com')
    expect(loaded?.ownerPrivyUserId).to.equal('did:privy:luna')

    expect(await deleteCitizenContact(contactId)).to.equal(true)
    expect(await readCitizenContact(contactId)).to.equal(null)
  })

  it('keeps an unindexed native contact private to the Privy user who saved it', () => {
    const saved = {
      indexedOnChain: false,
      onChainAccess: true,
      ownerPrivyUserId: 'did:privy:luna',
    }
    expect(mayAccessNativeContact({ ...saved, callerPrivyUserId: 'did:privy:luna' })).to.equal(true)
    expect(mayAccessNativeContact({ ...saved, callerPrivyUserId: 'did:privy:attacker' })).to.equal(
      false
    )
    expect(
      mayAccessNativeContact({
        indexedOnChain: false,
        onChainAccess: true,
        callerPrivyUserId: 'did:privy:luna',
      })
    ).to.equal(false)
    expect(
      mayAccessNativeContact({
        indexedOnChain: true,
        onChainAccess: false,
        ownerPrivyUserId: 'did:privy:luna',
        callerPrivyUserId: 'did:privy:luna',
      })
    ).to.equal(false)
    expect(
      mayAccessNativeContact({
        indexedOnChain: true,
        onChainAccess: true,
        ownerPrivyUserId: 'did:privy:luna',
        callerPrivyUserId: 'did:privy:buyer',
      })
    ).to.equal(true)
  })

  it('refuses in-memory fallback in production when Upstash Redis is missing', async () => {
    const prevEnv = process.env.NEXT_PUBLIC_ENV
    const prevUrl = process.env.UPSTASH_REDIS_URL
    const prevToken = process.env.UPSTASH_REDIS_TOKEN
    try {
      process.env.NEXT_PUBLIC_ENV = 'prod'
      delete process.env.UPSTASH_REDIS_URL
      delete process.env.UPSTASH_REDIS_TOKEN
      let threw = false
      try {
        await saveCitizenContact({
          name: 'Luna',
          email: 'luna@example.com',
          ownerPrivyUserId: 'did:privy:luna',
        })
      } catch (err: any) {
        threw = true
        expect(err?.message).to.include('Upstash Redis')
      }
      expect(threw).to.equal(true)
    } finally {
      if (prevEnv === undefined) delete process.env.NEXT_PUBLIC_ENV
      else process.env.NEXT_PUBLIC_ENV = prevEnv
      if (prevUrl !== undefined) process.env.UPSTASH_REDIS_URL = prevUrl
      if (prevToken !== undefined) process.env.UPSTASH_REDIS_TOKEN = prevToken
    }
  })

  it('retries Privy access token fetch briefly right after sign-in', async () => {
    let calls = 0
    const token = await waitForPrivyAccessToken(
      async () => {
        calls += 1
        return calls < 3 ? null : 'fresh-jwt'
      },
      { maxAttempts: 4, delayMs: 1 }
    )
    expect(token).to.equal('fresh-jwt')
    expect(calls).to.equal(3)

    const missing = await waitForPrivyAccessToken(async () => null, {
      maxAttempts: 2,
      delayMs: 1,
    })
    expect(missing).to.equal(null)
  })
})

describe('Photo cropper geometry and touch pointer support', () => {
  it('moves and clamps a square crop area inside image boundaries', () => {
    const img = { width: 1000, height: 800 }
    const start = { x: 100, y: 100, size: 400 }

    expect(computeMovedSquareCrop(start, 150, -40, img)).to.deep.equal({
      x: 250,
      y: 60,
      size: 400,
    })

    // Clamps cleanly at top-left and bottom-right boundaries
    expect(computeMovedSquareCrop(start, -500, -500, img)).to.deep.equal({
      x: 0,
      y: 0,
      size: 400,
    })
    expect(computeMovedSquareCrop(start, 999, 999, img)).to.deep.equal({
      x: 600,
      y: 400,
      size: 400,
    })
  })

  it('resizes a square crop area from corners and edges while respecting minSize and bounds', () => {
    const img = { width: 1000, height: 800 }
    const start = { x: 200, y: 200, size: 300 }

    // Southeast corner grow
    expect(computeResizedSquareCropFromPoint(start, 'se', 650, 700, img, 50)).to.deep.equal({
      x: 200,
      y: 200,
      size: 450,
    })

    // Northwest corner shrink down to minSize
    expect(computeResizedSquareCropFromPoint(start, 'nw', 490, 490, img, 50)).to.deep.equal({
      x: 450,
      y: 450,
      size: 50,
    })

    // North edge expand clamped against y = 0
    const northExpanded = computeResizedSquareCropFromPoint(start, 'n', 300, -200, img, 50)
    expect(northExpanded.y).to.equal(0)
    expect(northExpanded.size).to.equal(500)

    // East edge clamped against image height/width
    const eastExpanded = computeResizedSquareCropFromPoint(start, 'e', 2000, 300, img, 50)
    expect(eastExpanded.x + eastExpanded.size).to.be.at.most(img.width)
    expect(eastExpanded.y + eastExpanded.size).to.be.at.most(img.height)

    // Crop sitting against the right edge can still grow via north handle by shifting left
    const rightEdgeCrop = { x: 700, y: 400, size: 300 }
    const rightEdgeNorthGrow = computeResizedSquareCropFromPoint(
      rightEdgeCrop,
      'n',
      850,
      100,
      img,
      50
    )
    expect(rightEdgeNorthGrow).to.deep.equal({ x: 400, y: 100, size: 600 })

    // Crop sitting against the bottom edge can still grow via west handle by shifting up
    const bottomEdgeCrop = { x: 400, y: 500, size: 300 }
    const bottomEdgeWestGrow = computeResizedSquareCropFromPoint(
      bottomEdgeCrop,
      'w',
      100,
      650,
      img,
      50
    )
    expect(bottomEdgeWestGrow).to.deep.equal({ x: 100, y: 200, size: 600 })
  })

  it('computes safe responsive crop scale without dividing by zero', () => {
    expect(computeResponsiveCropScale({ width: 0, height: 0 }, 400)).to.equal(1)
    expect(computeResponsiveCropScale({ width: 1000, height: 500 }, 320)).to.equal(0.32)
    expect(computeResponsiveCropScale({ width: 200, height: 200 }, 400)).to.equal(1)
  })

  it('uses unified Pointer Events and touch-none in the photo cropper', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../components/onboarding/ImageCropper.tsx'),
      'utf8'
    )
    expect(src).to.include('onPointerDown')
    expect(src).to.include('onPointerMove')
    expect(src).to.include('onPointerUp')
    expect(src).to.include('onPointerCancel')
    expect(src).to.include('setPointerCapture')
    expect(src).to.include('touch-none')
    expect(src).to.not.include('onLostPointerCapture')
    expect(src).to.not.include('onMouseDown')
    expect(src).to.not.include('onMouseMove')
  })
})

describe('Citizen sign-up screen', () => {
  const read = (file: string) => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')

  it('never lets a photo hold up payment', () => {
    const screen = read('components/onboarding/CreateCitizen.tsx')
    const payment = read('lib/onboarding/useCitizenCheckout.ts')
    expect(screen).to.include('buttonId="citizen-checkout-button"')
    for (const src of [screen, payment]) {
      expect(src).to.not.match(/isImageGenerating|onGeneratingChange/)
    }
  })

  it('reports payment problems on the page, not in a toast that disappears', () => {
    expect(read('lib/onboarding/useCitizenCheckout.ts')).to.not.include('react-hot-toast')
    expect(read('components/onboarding/CreateCitizen.tsx')).to.not.include('react-hot-toast')
  })

  it('keeps a payment that was sent but not confirmed, so nobody pays twice', () => {
    const src = read('lib/onboarding/useCitizenCheckout.ts')
    expect(src).to.not.match(/sendAndConfirmTransaction/)
    expect(src).to.include('confirmedTxHash ??= err.transactionHash')
  })

  it('counts a citizenship found later while its saved payment is still there', () => {
    const src = read('lib/onboarding/useCitizenCheckout.ts')
    // handlePostMint clears the saved payment, so each recovery reports first.
    const recoveries = src.split(/await handlePostMint\(\s*probe\.tokenId/).slice(0, -1)
    expect(recoveries).to.have.length(2)
    for (const before of recoveries) {
      const recovery = before.slice(before.lastIndexOf('probeCitizen('))
      expect(recovery).to.match(
        /readUnresolvedCheckoutPayment\(address\)[\s\S]*void reportRecoveredMint\(/
      )
    }
    // A free citizenship has no saved payment. One dated 0 would be too old to count.
    expect(recoveries[0]).to.match(/mode: 'free',[\s\S]*submittedAt: Date\.now\(\)/)
    expect(src).to.not.include('submittedAt: 0')
    expect(src).to.include('claim: mintClaim(address, confirmedTxHash)')
  })

  it('turns wallet and network errors into plain sentences', () => {
    expect(friendlyMintError({ code: 4001 })).to.equal(
      'You cancelled the payment, so nothing was charged.'
    )
    expect(friendlyMintError(new Error('insufficient funds for gas * price + value'))).to.include(
      'not quite enough'
    )
    expect(
      friendlyMintError(new TypeError("Cannot read properties of undefined (reading 'buffer')"))
    ).to.include('lost the connection')
    expect(friendlyMintError(new Error('execution reverted: 0x08c379a0000000000000'))).to.equal(
      'Something went wrong. Try again.'
    )
    expect(friendlyMintError(undefined)).to.equal('Something went wrong. Try again.')
    expect(friendlyMintError(new Error(priceChanged(BigInt(61340000000000000))))).to.equal(
      'The price is now 0.0613 ETH. Nothing was charged. Pay again to accept it.'
    )
    expect(friendlyMintError(new Error('Switch your wallet to Arbitrum and try again.'))).to.equal(
      'Switch your wallet to Arbitrum and try again.'
    )
  })

  it('gives a wallet to Google and email sign-ins, and to nobody who has one', () => {
    const google = { type: 'google_oauth' }
    const wallet = { type: 'wallet', chainType: 'ethereum' }
    expect(needsEmbeddedWallet({ linkedAccounts: [google] })).to.equal(true)
    expect(needsEmbeddedWallet({ linkedAccounts: [{ type: 'email' }] })).to.equal(true)
    expect(needsEmbeddedWallet({ linkedAccounts: [google, wallet] })).to.equal(false)
    expect(needsEmbeddedWallet({ linkedAccounts: [wallet] })).to.equal(false)
    expect(needsEmbeddedWallet({ isGuest: true, linkedAccounts: [] })).to.equal(false)
    expect(needsEmbeddedWallet(null)).to.equal(false)
    // Privy only creates wallets in its own window, so the app must do it.
    expect(read('components/wallet/WalletRuntime.tsx')).to.include('<EmbeddedWalletWatcher />')
  })

  it('waits for a condition, then gives up', async () => {
    let ready = false
    setTimeout(() => (ready = true), 20)
    expect(await waitUntil(() => ready, 500, 5)).to.equal(true)
    expect(await waitUntil(() => false, 20, 5)).to.equal(false)
  })

  it('prints the passport line from any name', () => {
    expect(passportLine('Ada Lovelace')).to.equal('P<MOONDAO<<ADA<LOVELACE<<<<<<<<<<<')
    expect(passportLine('José Núñez')).to.include('<<JOSE<NUNEZ<')
    expect(passportLine('')).to.equal('P<MOONDAO'.padEnd(34, '<'))
    expect(passportLine('李明')).to.have.length(34)
    expect(passportLine('A'.repeat(90))).to.have.length(34)
  })
})

describe('citizen checkout transaction reliability & progress states', () => {
  const prevWindow = (globalThis as any).window
  const prevSessionStorage = (globalThis as any).sessionStorage

  beforeEach(() => {
    const store = new Map<string, string>()
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, String(value))
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
      clear: () => {
        store.clear()
      },
    }
    ;(globalThis as any).window = {}
    ;(globalThis as any).sessionStorage = mockStorage
  })

  afterEach(() => {
    clearUnresolvedCheckoutPayment()
    if (prevWindow === undefined) delete (globalThis as any).window
    else (globalThis as any).window = prevWindow
    if (prevSessionStorage === undefined) delete (globalThis as any).sessionStorage
    else (globalThis as any).sessionStorage = prevSessionStorage
  })

  it('considers a 50%-discounted membership sufficiently funded once discounted funds + transfer gas arrive', () => {
    // Full price 0.036 ETH, 50% discount dueWei = 0.018 ETH
    const dueWei = BigInt('18000000000000000')
    const effectiveGasPrice = BigInt('1000000000') // 1 gwei
    const transferGas = effectiveGasPrice * DISCOUNT_TRANSFER_GAS_UNITS // 0.00005 ETH
    const discountQuote = { dueWei: dueWei.toString() }

    // Wallet received ~1.15x the discounted amount (0.0207 ETH), still far below full 0.036 ETH.
    const fundedAfterOnramp = BigInt('20700000000000000')
    const result = evaluateCheckoutBalance({
      balanceWei: fundedAfterOnramp,
      freeMint: false,
      discountQuote,
      effectiveGasPrice,
    })
    expect(result.sufficient).to.equal(true)
    expect(result.requiredWei).to.equal(dueWei + transferGas)
    expect(result.shortfallWei).to.equal(BigInt(0))

    // Exact discounted amount + transfer gas is also sufficient.
    expect(
      evaluateCheckoutBalance({
        balanceWei: dueWei + transferGas,
        freeMint: false,
        discountQuote,
        effectiveGasPrice,
      }).sufficient
    ).to.equal(true)

    // Still short by 0.003 ETH + transfer gas when only 0.015 ETH is present.
    const underfunded = evaluateCheckoutBalance({
      balanceWei: BigInt('15000000000000000'),
      freeMint: false,
      discountQuote,
      effectiveGasPrice,
    })
    expect(underfunded.sufficient).to.equal(false)
    expect(underfunded.shortfallWei).to.equal(BigInt('3000000000000000') + transferGas)
  })

  it('requires 0 wei and never asks to fund again when a confirmed discount payment is already saved', () => {
    const saved = {
      token: 'invite-50-off',
      txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      dueWei: '18000000000000000',
      address: '0xAbCd000000000000000000000000000000000001',
    }

    expect(
      matchesSavedDiscountPayment(saved, {
        token: 'invite-50-off',
        address: '0xabcd000000000000000000000000000000000001',
      })
    ).to.equal(true)
    // Still matches if the invite quote later changes dueWei, so the user can
    // resume and hit the server's mint-or-refund path with their confirmed tx.
    expect(
      matchesSavedDiscountPayment(
        { ...saved, dueWei: '19000000000000000' },
        {
          token: 'invite-50-off',
          address: saved.address,
        }
      )
    ).to.equal(true)
    expect(
      matchesSavedDiscountPayment(saved, {
        token: 'invite-other',
        address: saved.address,
      })
    ).to.equal(false)

    // Wallet spent its 0.018 ETH on the discount transfer and now has 0 wei.
    const resumed = evaluateCheckoutBalance({
      balanceWei: BigInt(0),
      freeMint: false,
      discountQuote: { dueWei: saved.dueWei },
      hasSavedDiscountPayment: true,
      effectiveGasPrice: BigInt('1000000000'),
    })
    expect(resumed.sufficient).to.equal(true)
    expect(resumed.requiredWei).to.equal(BigInt(0))
    expect(resumed.shortfallWei).to.equal(BigInt(0))
  })

  it('evaluates free, direct, and cross-chain balance sufficiency accurately in wei', () => {
    expect(
      evaluateCheckoutBalance({
        balanceWei: BigInt(0),
        freeMint: true,
      }).sufficient
    ).to.equal(true)

    const payWei = BigInt('36000000000000000')
    const gas = BigInt(300000)
    const gasPrice = BigInt('1000000000')
    const lzFee = BigInt('2000000000000000')

    const directEnough = evaluateCheckoutBalance({
      balanceWei: payWei + gas * gasPrice,
      freeMint: false,
      payWei,
      estimatedGas: gas,
      effectiveGasPrice: gasPrice,
      isCrossChain: false,
    })
    expect(directEnough.sufficient).to.equal(true)

    const crossChainShort = evaluateCheckoutBalance({
      balanceWei: payWei + gas * gasPrice,
      freeMint: false,
      payWei,
      estimatedGas: gas,
      effectiveGasPrice: gasPrice,
      isCrossChain: true,
      layerZeroTransferCostWei: lzFee,
    })
    expect(crossChainShort.sufficient).to.equal(false)
    expect(crossChainShort.shortfallWei).to.equal(lzFee)
  })

  it('never fails or throws when post-mint email tagging or Discord notification rejects', async () => {
    const summary = await runPostMintNonCriticalTasks([
      {
        name: 'convertkit-tag',
        run: async () => {
          throw new Error('ConvertKit 502 Bad Gateway')
        },
      },
      {
        name: 'citizen-referral',
        run: async () => ({ ok: true, status: 200 }),
      },
      {
        name: 'discord-notify-new-citizen',
        run: async () => ({ ok: false, status: 503 }),
      },
    ])

    expect(summary.succeeded).to.deep.equal(['citizen-referral'])
    expect(summary.failed.map((f) => f.name)).to.deep.equal([
      'convertkit-tag',
      'discord-notify-new-citizen',
    ])
  })

  it('blocks repayment whenever a payment is in flight, unresolved, or completed and persists unresolved payments per wallet', () => {
    const unresolved = {
      kind: 'discount_activation_failed' as const,
      mode: 'discount' as const,
      address: '0xAbCd000000000000000000000000000000000001',
      txHash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      chainId: 42161,
      chainName: 'Arbitrum One',
      token: 'invite-50',
      dueWei: '18000000000000000',
      errorMessage: 'Relayer timed out',
      submittedAt: Date.now(),
    }

    expect(
      shouldBlockRepayment({ isLoadingMint: false, mintComplete: false, unresolvedPayment: null })
    ).to.equal(false)
    expect(
      shouldBlockRepayment({ isLoadingMint: true, mintComplete: false, unresolvedPayment: null })
    ).to.equal(true)
    expect(
      shouldBlockRepayment({ isLoadingMint: false, mintComplete: true, unresolvedPayment: null })
    ).to.equal(true)
    expect(
      shouldBlockRepayment({
        isLoadingMint: false,
        mintComplete: false,
        unresolvedPayment: unresolved,
      })
    ).to.equal(true)

    writeUnresolvedCheckoutPayment(unresolved)
    expect(
      readUnresolvedCheckoutPayment('0xabcd000000000000000000000000000000000001')?.txHash
    ).to.equal(unresolved.txHash)
    expect(
      readUnresolvedCheckoutPayment('0x0000000000000000000000000000000000000002')
    ).to.equal(null)

    // What was paid survives later updates about the same payment, so a mint
    // that is found after a reload can still be counted as a purchase.
    writeUnresolvedCheckoutPayment({ ...unresolved, memberWei: '36', paymentMethod: 'card' })
    writeUnresolvedCheckoutPayment({ ...unresolved, errorMessage: 'Still checking' })
    expect(readUnresolvedCheckoutPayment(unresolved.address)).to.include({
      memberWei: '36',
      paymentMethod: 'card',
      errorMessage: 'Still checking',
    })
    writeUnresolvedCheckoutPayment({ ...unresolved, txHash: `0x${'c'.repeat(64)}` })
    expect(readUnresolvedCheckoutPayment(unresolved.address)?.memberWei).to.equal(undefined)
    writeUnresolvedCheckoutPayment(unresolved)

    // Another wallet writing and clearing its own unresolved payment must not
    // overwrite or erase the first wallet's unresolved payment.
    const otherWalletUnresolved = {
      ...unresolved,
      address: '0x0000000000000000000000000000000000000002',
      txHash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    }
    writeUnresolvedCheckoutPayment(otherWalletUnresolved)
    expect(readUnresolvedCheckoutPayment(otherWalletUnresolved.address)?.txHash).to.equal(
      otherWalletUnresolved.txHash
    )
    clearUnresolvedCheckoutPayment(otherWalletUnresolved.address)
    expect(readUnresolvedCheckoutPayment(otherWalletUnresolved.address)).to.equal(null)
    expect(readUnresolvedCheckoutPayment(unresolved.address)?.txHash).to.equal(unresolved.txHash)

    clearUnresolvedCheckoutPayment(unresolved.address)
    expect(readUnresolvedCheckoutPayment(unresolved.address)).to.equal(null)
  })

  it('remembers a sent payment after the tab is closed', () => {
    const local = new Map<string, string>()
    const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => local.get(key) ?? null,
        setItem: (key: string, value: string) => local.set(key, value),
        removeItem: (key: string) => local.delete(key),
      },
    })
    try {
      const payment = {
        kind: 'tx_submitted_unverified' as const,
        mode: 'direct' as const,
        address: '0x0000000000000000000000000000000000000003',
        txHash: '0xcc',
        submittedAt: 1,
      }
      writeUnresolvedCheckoutPayment(payment)
      sessionStorage.clear()
      expect(readUnresolvedCheckoutPayment(payment.address)?.txHash).to.equal('0xcc')
      clearUnresolvedCheckoutPayment(payment.address)
      expect(readUnresolvedCheckoutPayment(payment.address)).to.equal(null)
      expect(local.size).to.equal(0)
    } finally {
      if (had) Object.defineProperty(globalThis, 'localStorage', had)
      else delete (globalThis as any).localStorage
    }
  })

  it('only offers to pay again once a sent payment is known to have failed', () => {
    const minute = 60_000
    const outcome = (receiptStatus: string | null, known: boolean, ageMs: number) =>
      pendingPaymentOutcome({ receiptStatus, known, ageMs })
    expect(outcome('0x1', true, 0)).to.equal('landed')
    expect(outcome('0x0', true, 0)).to.equal('failed')
    expect(outcome(null, true, 60 * minute)).to.equal('waiting')
    expect(outcome(null, false, minute)).to.equal('waiting')
    expect(outcome(null, false, 11 * minute)).to.equal('lost')
  })

  it('shows a restored payment as in progress, and never as something to pay', () => {
    const payment = {
      kind: 'tx_submitted_unverified' as const,
      mode: 'direct' as const,
      address: '0x0000000000000000000000000000000000000003',
      txHash: '0xcc',
      submittedAt: 1,
    }
    expect(restoredCheckoutSubstate(payment)).to.equal('awaiting_payment')
    expect(restoredCheckoutSubstate({ ...payment, errorMessage: 'slow' })).to.equal(
      'recovery_unverified_tx'
    )
    expect(restoredCheckoutSubstate({ ...payment, kind: 'discount_activation_failed' })).to.equal(
      'recovery_discount_activation'
    )
    expect(restoredCheckoutSubstate({ ...payment, mode: 'free', txHash: undefined })).to.equal(
      'activating_sponsored'
    )
    const view = buildCheckoutProgressView({ substate: 'awaiting_payment' })
    expect(view?.blocksRepayment).to.equal(true)
    expect(view?.userMustAct).to.equal(false)
  })

  it('never mentions a payment to someone whose citizenship is free', () => {
    const freeSubstates: CheckoutProgressSubstate[] = [
      'verifying_invite',
      'preparing_profile',
      'sponsored_verified',
      'approving_trial',
      'activating_sponsored',
      'checking_status',
      'recovery_unverified_tx',
      'complete',
    ]
    for (const substate of freeSubstates) {
      const html = renderToStaticMarkup(
        React.createElement(CitizenCheckoutProgress, {
          view: buildCheckoutProgressView({ substate, free: true }),
          onCheckStatus: () => {},
        })
      )
      expect(html, substate).to.not.match(/\bpay(ment|ing)?\b|\bpaid\b|charged/i)
    }
  })

  it('defines all four checkout progress stages and renders clear action + safe-to-leave guidance for active and recovery states', () => {
    expect(CHECKOUT_PROGRESS_STEPS.map((s) => s.label)).to.deep.equal([
      'Checking payment',
      'Payment received',
      'Creating your citizenship',
      "You're a Citizen",
    ])

    const allSubstates: CheckoutProgressSubstate[] = [
      'checking_balance',
      'verifying_invite',
      'preparing_profile',
      'confirming_payment',
      'payment_confirmed',
      'sponsored_verified',
      'activating_direct',
      'activating_cross_chain',
      'activating_sponsored',
      'resuming_activation',
      'checking_status',
      'recovery_discount_activation',
      'recovery_unverified_tx',
      'complete',
    ]

    for (const substate of allSubstates) {
      const view = buildCheckoutProgressView({
        substate,
        chainName: 'Arbitrum One',
        destinationChainName: 'Arbitrum One',
        txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        chainId: 42161,
      })
      expect(view.whatIsHappening.length).to.be.greaterThan(10)
      expect(view.actionRequired.length).to.be.greaterThan(5)
      expect(view.safeToLeaveDetail.length).to.be.greaterThan(10)
      expect(view.blocksRepayment).to.equal(true)
    }

    // Pre-payment states instruct staying on page; post-payment states confirm safe to leave.
    expect(buildCheckoutProgressView({ substate: 'confirming_payment' }).safeToLeave).to.equal(false)
    expect(buildCheckoutProgressView({ substate: 'payment_confirmed' }).safeToLeave).to.equal(true)
    expect(buildCheckoutProgressView({ substate: 'activating_cross_chain' }).safeToLeave).to.equal(true)
    expect(
      buildCheckoutProgressView({ substate: 'recovery_discount_activation' }).safeToLeave
    ).to.equal(true)
    expect(buildCheckoutProgressView({ substate: 'recovery_unverified_tx' }).safeToLeave).to.equal(true)

    const recoveryView = buildCheckoutProgressView({
      substate: 'recovery_discount_activation',
      chainName: 'Arbitrum One',
      destinationChainName: 'Arbitrum One',
      txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      chainId: 42161,
      errorMessage: 'Temporary relayer timeout',
    })
    const html = renderToStaticMarkup(
      React.createElement(CitizenCheckoutProgress, {
        view: recoveryView,
        onResumeActivation: () => {},
        onCheckStatus: () => {},
        onRetryInviteCheck: () => {},
      })
    )
    expect(html).to.include('Checking payment')
    expect(html).to.include('Payment received')
    expect(html).to.include('Creating your citizenship')
    expect(html).to.include("You&#x27;re a Citizen")
    expect(html).to.include('Safe to leave')
    expect(html).to.include('you will not be charged again')
    expect(html).to.include('Resume activation (no extra charge)')
    expect(html).to.include('Check membership status')
    expect(html).to.include('Retry invite check')
    expect(html).to.include('https://arbiscan.io/tx/0x1234567890abcdef')
    expect(html).to.not.include('Become a Citizen')
  })
})

describe('Join hero first paint', () => {
  it('server-renders the headline and CTA visible, without waiting for hydration', () => {
    const html = renderToStaticMarkup(
      React.createElement(JoinHero, {
        citizenCount: 1,
        citizenPrice: '~$54 / Year',
        mooneyShare: 0.25,
        title: 'Who decides what we build on the Moon?',
      })
    )
    const ctaEnd = html.indexOf('~$54 / Year')
    expect(ctaEnd).to.be.greaterThan(-1)
    const aboveCta = html.slice(0, ctaEnd)
    expect(aboveCta).to.include('Who decides what we build on the Moon?')
    expect(aboveCta).to.include('href="/citizen"')
    expect(aboveCta).to.not.match(/opacity:\s*0[;"]/)
  })

  it('leads with achievements and one Citizen total, never expired memberships', () => {
    const html = renderToStaticMarkup(
      React.createElement(JoinHero, {
        citizenCount: 261,
        citizenPrice: '~$54 / Year',
        mooneyShare: 0.25,
      })
    )
    const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    expect(text).to.include('261+ Citizens')
    expect(text).to.include('100+ Projects funded')
    expect(text).to.include('$8M+ Raised by our community')
    expect(text).to.include('2 Astronauts sent to space')
    expect(text).to.not.match(/expired|passports issued|listings/i)
  })
})

describe('payment screen labels', () => {
  const desktop = {
    order: ['card', 'moonpay', 'coinbase'] as OnrampProvider[],
    isUS: true,
    hasNativeApplePay: false,
    isAndroid: false,
    isMobile: false,
    isInAppBrowser: false,
    moonPayExpress: false,
  }
  const ids = (ctx: typeof desktop) => paymentOptions(ctx).map((option) => option.id)

  it('names what the buyer recognises, in the order the providers were ranked', () => {
    expect(ids(desktop)).to.deep.equal(['card', 'moonpay', 'coinbase', 'coinbase-account'])
    expect(ids({ ...desktop, order: ['coinbase', 'card', 'moonpay'] })[0]).to.equal('coinbase')
    expect(paymentOptions(desktop).map((option) => option.label)).to.deep.equal([
      'Card',
      'Bank transfer or debit card',
      'Apple Pay',
      'Coinbase account',
    ])
    expect(paymentOptions({ ...desktop, isMobile: true, isAndroid: true })[0].label).to.equal(
      'Google Pay or card'
    )
  })

  it('offers Apple Pay only where Coinbase can take it', () => {
    const withoutApplePay = ['card', 'moonpay', 'coinbase-account']
    expect(ids({ ...desktop, isUS: false })).to.deep.equal(withoutApplePay)
    expect(ids({ ...desktop, isMobile: true, isAndroid: true })).to.deep.equal(withoutApplePay)
    expect(ids({ ...desktop, isMobile: true })).to.deep.equal(withoutApplePay)
    expect(
      ids({ ...desktop, isMobile: true, hasNativeApplePay: true, isInAppBrowser: true })
    ).to.deep.equal(withoutApplePay)
    expect(ids({ ...desktop, isMobile: true, hasNativeApplePay: true })).to.include('coinbase')
  })

  it('spells out US dollars for buyers elsewhere', () => {
    expect(formatUsd(1234, { country: 'US' })).to.equal('$1,234')
    expect(formatUsd(73, { country: 'FR' })).to.equal('US$73')
    expect(formatUsd(63.1, { cents: true })).to.equal('$63.10')
  })

  it('never shows an unknown Coinbase error code to the buyer', () => {
    expect(coinbaseEventErrorMessage('ERROR_CODE_GUEST_CARD_PREPAID_DECLINED')).to.include(
      'Prepaid cards'
    )
    expect(coinbaseEventErrorMessage('ERROR_CODE_NEW')).to.not.include('ERROR_CODE')
    expect(coinbaseEventErrorMessage(undefined, 'Fallback')).to.equal('Fallback')
    expect(coinbaseOrderErrorMessage('guest_transaction_limit')).to.include('weekly')
    expect(coinbaseOrderErrorMessage('brand_new_type')).to.include('You haven’t been charged')
  })

  it('explains Privy OTP link conflicts instead of blaming the code', () => {
    const linkedPhoneError = Object.assign(new Error('Already linked to another user'), {
      privyErrorCode: 'linked_to_another_user',
    })
    expect(privyOtpErrorMessage(linkedPhoneError, 'phone', 'Fallback')).to.include(
      'already linked to another MoonDAO account'
    )
    expect(privyOtpErrorMessage(linkedPhoneError, 'phone', 'Fallback')).to.include('US number')

    const transferError = { privyErrorCode: 'account_transfer_required', message: 'Transfer' }
    expect(privyOtpErrorMessage(transferError, 'phone', 'Fallback')).to.include(
      'already linked to another MoonDAO account'
    )
    expect(privyOtpErrorMessage(transferError, 'email', 'Fallback')).to.include('different email')

    const rateLimited = { data: { code: 'too_many_requests' } }
    expect(privyOtpErrorMessage(rateLimited, 'phone', 'Fallback')).to.include('Too many attempts')

    expect(
      privyOtpErrorMessage(new Error('OTP code has expired'), 'phone', 'Fallback')
    ).to.include('expired')
    expect(
      privyOtpErrorMessage({ privyErrorCode: 'invalid_credentials' }, 'phone', 'Fallback')
    ).to.include('didn’t match')
    expect(
      privyOtpErrorMessage(
        { privyErrorCode: 'cannot_link_more_of_type' },
        'phone',
        'Fallback'
      )
    ).to.include('already has a phone number linked')
    expect(
      privyOtpErrorMessage(new Error('User must be authenticated'), 'phone', 'Fallback')
    ).to.equal('Sign in first, then verify your details here.')

    expect(
      privyOtpErrorMessage(new Error('Invalid country code'), 'phone', 'Send fallback', 'send')
    ).to.equal('Send fallback')
    expect(
      privyOtpErrorMessage(new Error('Session expired'), 'phone', 'Send fallback', 'send')
    ).to.equal('Send fallback')
    expect(
      privyOtpErrorMessage(new Error('Captcha token expired'), 'phone', 'Send fallback', 'send')
    ).to.equal('Verification check timed out. Try again.')
    expect(
      privyOtpErrorMessage(new Error('Captcha token expired'), 'phone', 'Verify fallback', 'verify')
    ).to.equal('Verification check timed out. Try again.')
    expect(
      privyOtpErrorMessage(
        { code: 'request_expired', message: 'Request expired' },
        'phone',
        'Verify fallback',
        'verify'
      )
    ).to.equal('Verify fallback')
    expect(
      privyOtpErrorMessage(
        new Error('Country code is invalid'),
        'phone',
        'Verify fallback',
        'verify'
      )
    ).to.equal('Verify fallback')
    expect(
      privyOtpErrorMessage(
        new Error('Invalid email and code combination'),
        'email',
        'Verify fallback',
        'verify'
      )
    ).to.include('didn’t match')

    const unknown = new Error('raw_privy_internal_500')
    expect(privyOtpErrorMessage(unknown, 'phone', 'Fallback')).to.equal('Fallback')
  })
})

describe('Track A card onramp routing, currency, auto-swap, return intents & marketplace gas', () => {
  it('maps visitor countries to regional fiat currencies and identifies Stripe Crypto Onramp regions', () => {
    expect(defaultFiatCurrencyForCountry('US')).to.equal('usd')
    expect(defaultFiatCurrencyForCountry('fr')).to.equal('eur')
    expect(defaultFiatCurrencyForCountry('DE')).to.equal('eur')
    expect(defaultFiatCurrencyForCountry('GB')).to.equal('gbp')
    expect(defaultFiatCurrencyForCountry('CA')).to.equal('cad')
    expect(defaultFiatCurrencyForCountry('JP')).to.equal('jpy')
    expect(defaultFiatCurrencyForCountry('BR')).to.equal('brl')
    expect(defaultFiatCurrencyForCountry('HU')).to.equal('huf')
    expect(defaultFiatCurrencyForCountry('XX')).to.equal('usd')
    expect(defaultFiatCurrencyForCountry(null)).to.equal('usd')

    expect(isStripeCryptoOnrampRegion('US')).to.equal(true)
    expect(isStripeCryptoOnrampRegion('FR')).to.equal(true)
    expect(isStripeCryptoOnrampRegion('SE')).to.equal(true)
    expect(isStripeCryptoOnrampRegion('PL')).to.equal(true)
    expect(isStripeCryptoOnrampRegion('GB')).to.equal(false)
    expect(isStripeCryptoOnrampRegion('CA')).to.equal(false)
    expect(isStripeCryptoOnrampRegion(undefined)).to.equal(false)
  })

  it('routes US Safari to Coinbase Apple Pay and US desktop/Android/in-app + international to Card', () => {
    // US Safari (not in-app) -> Coinbase Apple Pay
    expect(
      chooseDefaultOnrampProvider({
        isUS: true,
        hasNativeApplePay: true,
        isAndroid: false,
        isInAppBrowser: false,
      })
    ).to.equal('coinbase')

    // US desktop Chrome/Windows, purchase too large for the Apple Pay QR code -> Card
    expect(
      chooseDefaultOnrampProvider({
        isUS: true,
        hasNativeApplePay: false,
        isAndroid: false,
        isInAppBrowser: false,
      })
    ).to.equal('card')

    // US Android Chrome -> Card (avoids WebView-only Coinbase Google Pay)
    expect(
      chooseDefaultOnrampProvider({
        isUS: true,
        hasNativeApplePay: false,
        isAndroid: true,
        isInAppBrowser: false,
      })
    ).to.equal('card')

    // US iOS in-app browser (Instagram/X) -> Card
    expect(
      chooseDefaultOnrampProvider({
        isUS: true,
        hasNativeApplePay: true,
        isAndroid: false,
        isInAppBrowser: true,
      })
    ).to.equal('card')

    // Non-US -> Card
    expect(
      chooseDefaultOnrampProvider({
        isUS: false,
        hasNativeApplePay: true,
        isAndroid: false,
        isInAppBrowser: false,
      })
    ).to.equal('card')

    // Explicit caller override (e.g. DePrize MoonPay) always wins
    expect(
      chooseDefaultOnrampProvider({
        defaultProvider: 'moonpay',
        isUS: true,
        hasNativeApplePay: true,
        isAndroid: false,
        isInAppBrowser: false,
      })
    ).to.equal('moonpay')

    // Provider ordering places recommended provider first and preserves all alternatives
    expect(
      orderedOnrampProviders({
        isUS: true,
        hasNativeApplePay: true,
        isAndroid: false,
        isInAppBrowser: false,
      })
    ).to.deep.equal(['coinbase', 'card', 'moonpay'])

    expect(
      orderedOnrampProviders({
        isUS: true,
        hasNativeApplePay: false,
        isAndroid: false,
        isInAppBrowser: false,
      })
    ).to.deep.equal(['card', 'moonpay', 'coinbase'])
  })

  it('prefers MoonPay over Card only when the purchase qualifies for Express Checkout', () => {
    const desktop = { hasNativeApplePay: false, isAndroid: false, isInAppBrowser: false }
    const express = { ...desktop, moonPayExpress: true }
    expect(chooseDefaultOnrampProvider({ isUS: true, ...express })).to.equal('moonpay')
    expect(chooseDefaultOnrampProvider({ isUS: false, ...express })).to.equal('moonpay')
    expect(chooseDefaultOnrampProvider({ isUS: true, ...desktop })).to.equal('card')
    // Coinbase Apple Pay already skips the SSN for US Safari.
    expect(
      chooseDefaultOnrampProvider({ isUS: true, ...express, hasNativeApplePay: true })
    ).to.equal('coinbase')
    expect(orderedOnrampProviders({ isUS: true, ...express })).to.deep.equal([
      'moonpay',
      'card',
      'coinbase',
    ])
    // Resuming a Card swap keeps Card recommended, even for eligible buyers.
    expect(
      orderedOnrampProviders({ isUS: true, ...express, defaultProvider: 'card' })[0]
    ).to.equal('card')
  })

  it('offers the Apple Pay QR code only to US buyers on a computer without Apple Pay', () => {
    const desktop = {
      isUS: true,
      hasNativeApplePay: false,
      isMobile: false,
      isInAppBrowser: false,
      usdAmount: 54,
    }
    expect(canPayWithApplePayQr(desktop)).to.equal(true)
    expect(canPayWithApplePayQr({ ...desktop, isUS: false })).to.equal(false)
    expect(canPayWithApplePayQr({ ...desktop, hasNativeApplePay: true })).to.equal(false)
    expect(canPayWithApplePayQr({ ...desktop, isMobile: true })).to.equal(false)
    expect(canPayWithApplePayQr({ ...desktop, isInAppBrowser: true })).to.equal(false)
    // Coinbase guest checkout starts at $500 a week.
    expect(canPayWithApplePayQr({ ...desktop, usdAmount: 500 })).to.equal(true)
    expect(canPayWithApplePayQr({ ...desktop, usdAmount: 501 })).to.equal(false)
    // Without a price, a fixed purchase could be over the limit.
    expect(canPayWithApplePayQr({ ...desktop, usdAmount: undefined })).to.equal(false)
    expect(
      canPayWithApplePayQr({ ...desktop, usdAmount: undefined, openAmount: true })
    ).to.equal(true)
  })

  it('defaults to the Apple Pay QR code ahead of Card and MoonPay when it is available', () => {
    const desktop = {
      isUS: true,
      hasNativeApplePay: false,
      isAndroid: false,
      isInAppBrowser: false,
      applePayQr: true,
    }
    expect(chooseDefaultOnrampProvider(desktop)).to.equal('coinbase')
    expect(chooseDefaultOnrampProvider({ ...desktop, moonPayExpress: true })).to.equal('coinbase')
    expect(chooseDefaultOnrampProvider({ ...desktop, defaultProvider: 'card' })).to.equal('card')
    expect(orderedOnrampProviders(desktop)).to.deep.equal(['coinbase', 'card', 'moonpay'])
  })

  it('treats desktop-class iPad and iPhone browsers as mobile devices', () => {
    const macDesktopUa =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
    expect(
      detectMobileDevice({ userAgent: macDesktopUa, platform: 'MacIntel', maxTouchPoints: 5 })
    ).to.equal(true)
    expect(
      detectMobileDevice({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/120.0.0.0 Mobile/15E148 Safari/604.1',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      })
    ).to.equal(true)
    expect(
      detectMobileDevice({ userAgent: macDesktopUa, platform: 'MacIntel', maxTouchPoints: 0 })
    ).to.equal(false)
    expect(
      detectMobileDevice({
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 10,
      })
    ).to.equal(false)
    expect(
      detectMobileDevice({
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
        maxTouchPoints: 5,
      })
    ).to.equal(true)
  })

  it('limits MoonPay Express Checkout to the regions, assets and amounts MoonPay allows', () => {
    const base = {
      widgetAvailable: true,
      country: 'US',
      state: 'CA',
      asset: 'ETH' as const,
      cryptoAmount: 0.02,
      ethPriceUsd: 3000,
    }
    expect(isMoonPayExpressEligible(base)).to.equal(true)
    expect(isMoonPayExpressEligible({ ...base, asset: 'USDC', cryptoAmount: 100 })).to.equal(true)
    expect(isMoonPayExpressEligible({ ...base, country: 'CA', state: null })).to.equal(true)

    expect(isMoonPayExpressEligible({ ...base, widgetAvailable: false })).to.equal(false)
    expect(isMoonPayExpressEligible({ ...base, state: 'NY' })).to.equal(false)
    expect(isMoonPayExpressEligible({ ...base, state: null })).to.equal(false)
    expect(isMoonPayExpressEligible({ ...base, country: 'GB', state: null })).to.equal(false)
    expect(
      isMoonPayExpressEligible({
        ...base,
        country: 'CA',
        state: null,
        asset: 'USDC',
        cryptoAmount: 100,
      })
    ).to.equal(false)

    expect(isMoonPayExpressEligible({ ...base, cryptoAmount: 1 })).to.equal(false)
    expect(isMoonPayExpressEligible({ ...base, cryptoAmount: 0.001 })).to.equal(false)
    expect(isMoonPayExpressEligible({ ...base, ethPriceUsd: null })).to.equal(false)
  })

  it('computes Arbitrum USDC->ETH auto-swap eligibility, amounts, and terminal statuses', () => {
    expect(canAutoSwapUsdcToEth({ chainId: 42161, isPrivyEmbedded: true })).to.equal(true)
    expect(canAutoSwapUsdcToEth({ chainId: 1, isPrivyEmbedded: true })).to.equal(false)
    expect(canAutoSwapUsdcToEth({ chainId: 42161, isPrivyEmbedded: false })).to.equal(false)

    // 0.036 ETH at $3000 = $108 * 1.06 = $114.48
    expect(computeUsdcNeededForEth(0.036, 3000)).to.equal(114.48)
    // Enforces minimum card onramp floor ($5)
    expect(computeUsdcNeededForEth(0.0005, 3000)).to.equal(5)
    expect(computeUsdcNeededForEth(0, 3000)).to.equal(0)

    // Computes exact swap amount without exceeding balance
    expect(
      computeUsdcAmountToSwap({ usdcBalance: 115.1234567, baselineUsdc: 0, targetUsdc: 115 })
    ).to.equal('115.123456')
    expect(
      computeUsdcAmountToSwap({ usdcBalance: 215, baselineUsdc: 100, targetUsdc: 115 })
    ).to.equal('115')
    expect(computeUsdcAmountToSwap({ usdcBalance: 0.25, baselineUsdc: 0 })).to.equal(null)

    expect(classifySwapActionStatus('succeeded')).to.equal('succeeded')
    expect(classifySwapActionStatus('COMPLETED')).to.equal('succeeded')
    expect(classifySwapActionStatus('failed')).to.equal('failed')
    expect(classifySwapActionStatus('rejected')).to.equal('failed')
    expect(classifySwapActionStatus('pending')).to.equal('pending')
  })

  it('validates non-Coinbase onramp return intents by address, chain, context, and TTL', () => {
    const now = 1_700_000_000_000
    const intent = {
      address: '0xAbCdEf0123456789012345678901234567890123',
      chainSlug: 'arbitrum',
      context: 'citizen',
      provider: 'card' as const,
      ts: now - 60_000,
    }

    expect(
      matchesOnrampReturnIntent(
        intent,
        {
          address: '0xabcdef0123456789012345678901234567890123',
          chainSlug: 'arbitrum',
          context: 'citizen',
        },
        now
      )
    ).to.equal(true)

    expect(
      matchesOnrampReturnIntent(
        intent,
        {
          address: '0x0000000000000000000000000000000000000001',
          chainSlug: 'arbitrum',
          context: 'citizen',
        },
        now
      )
    ).to.equal(false)

    expect(
      matchesOnrampReturnIntent(
        intent,
        {
          address: intent.address,
          chainSlug: 'ethereum',
          context: 'citizen',
        },
        now
      )
    ).to.equal(false)

    expect(
      matchesOnrampReturnIntent(
        intent,
        {
          address: intent.address,
          chainSlug: 'arbitrum',
          context: 'team',
        },
        now
      )
    ).to.equal(false)

    expect(
      matchesOnrampReturnIntent(
        { ...intent, context: undefined },
        {
          address: intent.address,
          chainSlug: 'arbitrum',
          context: 'citizen',
        },
        now
      )
    ).to.equal(false)

    expect(
      matchesOnrampReturnIntent(
        { ...intent, ts: now - 46 * 60 * 1000 },
        {
          address: intent.address,
          chainSlug: 'arbitrum',
          context: 'citizen',
        },
        now
      )
    ).to.equal(false)
  })

  it('reopens card checkout only for a matching USDC auto-swap intent', () => {
    const now = 1_700_000_000_000
    const intent = {
      address: '0xAbCdEf0123456789012345678901234567890123',
      chainSlug: 'arbitrum',
      context: 'citizen',
      provider: 'card' as const,
      autoSwap: true,
      baselineUsdc: 12.5,
      ts: now - 60_000,
    }
    const expected = {
      address: intent.address,
      chainSlug: 'arbitrum',
      context: 'citizen',
    }

    expect(pendingCardAutoSwapIntent(intent, expected, now)).to.equal(true)
    expect(pendingCardAutoSwapIntent({ ...intent, autoSwap: false }, expected, now)).to.equal(false)
    expect(
      pendingCardAutoSwapIntent({ ...intent, baselineUsdc: undefined }, expected, now)
    ).to.equal(false)
    expect(pendingCardAutoSwapIntent(intent, { ...expected, context: 'team' }, now)).to.equal(false)
  })

  it('ties marketplace gas sponsorship to an active USDC listing the wallet can pay for', () => {
    const now = 1_700_000_000
    const listing = { currency: 'USDC', price: '1,250.5', startTime: 0, endTime: 0 }
    const required = marketplaceGasRequiredUsdcUnits(listing, now)
    expect(required).to.equal(BigInt(1_250_500_000))
    expect(isEligibleForMarketplaceGas(BigInt(1_250_499_999), required)).to.equal(false)
    expect(isEligibleForMarketplaceGas(BigInt(1_250_500_000), required)).to.equal(true)

    expect(marketplaceGasRequiredUsdcUnits({ ...listing, price: '0.5' }, now)).to.equal(
      MIN_USDC_FOR_GAS_SPONSORSHIP_UNITS
    )
    expect(marketplaceGasRequiredUsdcUnits({ ...listing, currency: 'ETH' }, now)).to.equal(null)
    expect(marketplaceGasRequiredUsdcUnits({ ...listing, price: '0' }, now)).to.equal(null)
    expect(marketplaceGasRequiredUsdcUnits({ ...listing, startTime: now + 1 }, now)).to.equal(null)
    expect(marketplaceGasRequiredUsdcUnits({ ...listing, endTime: now - 1 }, now)).to.equal(null)
    expect(marketplaceGasRequiredUsdcUnits(null, now)).to.equal(null)
    expect(isEligibleForMarketplaceGas(BigInt(50_000_000), null)).to.equal(false)

    expect(
      marketplaceGasSponsorKey(42161, '0xAbCdEf0123456789012345678901234567890123')
    ).to.equal('marketplace:gas:42161:0xabcdef0123456789012345678901234567890123')
    expect(marketplaceGasGlobalKey(42161)).to.equal('marketplace:gas:42161:all')
  })

  it('reopens only the renewal whose checkout was interrupted, within the TTL', () => {
    const now = 1_700_000_000_000
    const resume = { type: 'team' as const, tokenId: '12', ts: now }
    expect(renewalResumeMatches(resume, { type: 'team', tokenId: '12' }, now)).to.equal(true)
    expect(renewalResumeMatches(resume, { type: 'team', tokenId: '13' }, now)).to.equal(false)
    expect(renewalResumeMatches(resume, { type: 'citizen', tokenId: '12' }, now)).to.equal(false)
    expect(renewalResumeMatches(resume, { type: 'team', tokenId: '' }, now)).to.equal(false)
    expect(
      renewalResumeMatches(resume, { type: 'team', tokenId: '12' }, now + 46 * 60 * 1000)
    ).to.equal(false)
    expect(renewalResumeMatches(null, { type: 'team', tokenId: '12' }, now)).to.equal(false)
    expect(renewalOnrampContext('team')).to.equal('team-renewal')
    expect(renewalOnrampContext('citizen')).to.equal('citizen-renewal')
  })
})

describe('Team onboarding improvements: open access, native profile, checkout progress & welcome logo', () => {
  it('validates and normalizes native Team profile input', () => {
    expect(validateTeamProfileInput({ name: '   ', email: 'team@space.org' })).to.deep.equal({
      ok: false,
      field: 'name',
      error: 'Enter a team name.',
    })
    expect(validateTeamProfileInput({ name: 'Lunar Lab', email: 'not-an-email' })).to.deep.equal({
      ok: false,
      field: 'email',
      error: 'Enter a valid email address.',
    })

    const valid = validateTeamProfileInput({
      name: '  Lunar Robotics Lab  ',
      email: '  Team@LunarRobotics.Space ',
      description: '  Autonomous rovers for Mare Tranquillitatis  ',
      website: 'lunarrobotics.space',
      twitter: '@lunar_lab',
      communications: 'https://discord.gg/lunar',
      view: 'public',
    })
    expect(valid).to.deep.equal({
      ok: true,
      name: 'Lunar Robotics Lab',
      email: 'team@lunarrobotics.space',
      description: 'Autonomous rovers for Mare Tranquillitatis',
      website: 'https://lunarrobotics.space',
      twitter: 'https://x.com/lunar_lab',
      communications: 'https://discord.gg/lunar',
      view: 'public',
    })

    const privateTeam = validateTeamProfileInput({
      name: 'Stealth Orbit',
      email: 'ops@stealth.space',
      twitter: 'https://twitter.com/stealthorbit',
      view: 'private',
    })
    expect(privateTeam.ok).to.equal(true)
    if (privateTeam.ok) {
      expect(privateTeam.view).to.equal('private')
      expect(privateTeam.twitter).to.equal('https://twitter.com/stealthorbit')
    }
  })

  it('persists and clears Team profile drafts and unresolved checkout payments in sessionStorage', () => {
    const store = new Map<string, string>()
    const prevWindow = (globalThis as any).window
    const prevSession = (globalThis as any).sessionStorage
    const mockStorage = {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    }
    ;(globalThis as any).window = {}
    ;(globalThis as any).sessionStorage = mockStorage

    try {
      writeTeamProfileDraftToSession({
        name: 'Orbital Works',
        email: 'hi@orbital.space',
        description: 'Propulsion R&D',
        website: 'https://orbital.space',
        twitter: '@orbitalworks',
        communications: '',
        view: 'private',
      })
      const draft = readTeamProfileDraftFromSession()
      expect(draft?.name).to.equal('Orbital Works')
      expect(draft?.view).to.equal('private')
      clearTeamProfileDraftSession()
      expect(readTeamProfileDraftFromSession()).to.equal(null)

      const addrA = '0xAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAaAa'
      const addrB = '0xBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBbBb'
      writeUnresolvedTeamCheckoutPayment({
        kind: 'tx_submitted_unverified',
        address: addrA,
        txHash: '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
        chainId: 42161,
        chainName: 'Arbitrum One',
        teamName: 'Orbital Works',
        submittedAt: Date.now() - 48 * 60 * 60 * 1000,
      })
      expect(readUnresolvedTeamCheckoutPayment(addrA)?.teamName).to.equal('Orbital Works')
      expect(readUnresolvedTeamCheckoutPayment(addrB)).to.equal(null)
      clearUnresolvedTeamCheckoutPayment(addrA)
      expect(readUnresolvedTeamCheckoutPayment(addrA)).to.equal(null)

      writeCompletedTeamMint({
        address: addrA,
        tokenId: '42',
        txHash: '0xdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
        teamName: 'Orbital Works',
        imageUri: 'ipfs://QmTest',
        hasLogo: false,
        completedAt: Date.now(),
      })
      expect(readCompletedTeamMint(addrA)?.tokenId).to.equal('42')
      expect(readCompletedTeamMint(addrA)?.hasLogo).to.equal(false)
      expect(readCompletedTeamMint(addrB)).to.equal(null)
      clearCompletedTeamMint(addrA)
      expect(readCompletedTeamMint(addrA)).to.equal(null)
    } finally {
      ;(globalThis as any).window = prevWindow
      ;(globalThis as any).sessionStorage = prevSession
    }
  })

  it('covers all Team checkout progress stages, repayment locking, and SSR rendering', () => {
    expect(TEAM_CHECKOUT_PROGRESS_STEPS.map((s) => s.id)).to.deep.equal([
      'checking_payment',
      'payment_received',
      'creating_team',
      'complete',
    ])

    expect(
      shouldBlockTeamRepayment({
        isLoadingMint: false,
        mintComplete: false,
        unresolvedPayment: null,
      })
    ).to.equal(false)
    expect(
      shouldBlockTeamRepayment({
        isLoadingMint: true,
        mintComplete: false,
        unresolvedPayment: null,
      })
    ).to.equal(true)
    expect(
      shouldBlockTeamRepayment({
        isLoadingMint: false,
        mintComplete: false,
        unresolvedPayment: {
          kind: 'tx_submitted_unverified',
          address: '0x1234',
          txHash: '0xabc',
          submittedAt: 1,
        },
      })
    ).to.equal(true)

    const allSubstates: TeamCheckoutSubstate[] = [
      'checking_balance',
      'preparing_team',
      'confirming_payment',
      'payment_confirmed',
      'creating_team',
      'checking_status',
      'recovery_unverified_tx',
      'complete',
    ]
    for (const substate of allSubstates) {
      const view = buildTeamCheckoutProgressView({
        substate,
        chainName: 'Arbitrum One',
        txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        chainId: 42161,
      })
      expect(view.whatIsHappening.length).to.be.greaterThan(10)
      expect(view.actionRequired.length).to.be.greaterThan(5)
      expect(view.blocksRepayment).to.equal(true)
      expect(
        [view.headline, view.whatIsHappening, view.actionRequired, view.safeToLeaveDetail].join(' ')
      ).to.not.match(/on-chain|mint|passport|multisig|RPC|!/i)
    }

    const recoveryView = buildTeamCheckoutProgressView({
      substate: 'recovery_unverified_tx',
      chainName: 'Arbitrum One',
      txHash: '0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
      chainId: 42161,
      errorMessage: 'RPC confirmation timed out',
    })
    const html = renderToStaticMarkup(
      React.createElement(TeamCheckoutProgress, {
        view: recoveryView,
        onCheckStatus: () => {},
      })
    )
    expect(html).to.include('Checking payment')
    expect(html).to.include('Payment received')
    expect(html).to.include('Creating your team')
    expect(html).to.include('Your team is live')
    expect(html).to.include('Safe to leave')
    expect(html).to.include('Check team status')
    expect(html).to.include('https://arbiscan.io/tx/0x1234567890abcdef')
    expect(html).to.not.include('Create your team')
  })

  it('removes the Team application gate and Typeform iframe across Team onboarding entrypoints', () => {
    const fs = require('fs')
    const path = require('path')
    const root = path.resolve(__dirname, '..')

    const teamPageSrc = fs.readFileSync(path.join(root, 'pages/team/index.tsx'), 'utf8')
    expect(teamPageSrc).to.not.include('ApplyModal')
    expect(teamPageSrc).to.not.include('useTeamMintOpen')
    expect(teamPageSrc).to.include('<CreateTeam')

    const teamTierSrc = fs.readFileSync(path.join(root, 'components/onboarding/TeamTier.tsx'), 'utf8')
    expect(teamTierSrc).to.not.include('ApplyModal')
    expect(teamTierSrc).to.not.include('TEAM_WHITELIST_ADDRESSES')
    expect(teamTierSrc).to.not.include('WhitelistABI')
    expect(teamTierSrc).to.include('Open to any team.')

    const createTeamSrc = fs.readFileSync(
      path.join(root, 'components/onboarding/CreateTeam.tsx'),
      'utf8'
    )
    expect(createTeamSrc).to.not.include('AttributedTypeformWidget')
  })

  it('only says nothing was charged when that is certain', () => {
    const rejected = { code: 4001, message: 'User rejected the request.' }
    expect(teamPaymentErrorMessage(rejected, true)).to.include('nothing was charged')
    expect(teamPaymentErrorMessage(new TypeError('Failed to fetch'), false)).to.include(
      'Nothing was charged'
    )

    for (const err of [new TypeError('Failed to fetch'), new Error('request timed out'), {}]) {
      const message = teamPaymentErrorMessage(err, true)
      expect(message).to.not.match(/nothing was charged/i)
      expect(message).to.include('Check your wallet')
    }
  })

  it('keeps wallet and network traces off the page', () => {
    const raw = new Error('execution reverted: 0x08c379a0000000000000000000000000')
    expect(teamPaymentErrorMessage(raw, false)).to.equal(
      'Something went wrong. Nothing was charged. Try again in a moment.'
    )
    const friendly = 'Switch your wallet to Arbitrum and try again.'
    expect(teamPaymentErrorMessage(new Error(friendly), false)).to.equal(friendly)
  })

  describe('team payment safety', () => {
    const wallet = '0x1234567890123456789012345678901234567890'
    const otherWallet = '0x9999999999999999999999999999999999999999'
    const names = ['window', 'localStorage', 'sessionStorage', 'navigator'] as const
    let previous: Array<PropertyDescriptor | undefined> = []
    let storageRefuses = false

    const define = (name: string, value: unknown) =>
      Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })

    const memoryStorage = () => {
      const store = new Map<string, string>()
      return {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          if (storageRefuses) throw new Error('QuotaExceededError')
          store.set(key, value)
        },
        removeItem: (key: string) => {
          store.delete(key)
        },
      }
    }

    beforeEach(() => {
      previous = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name))
      storageRefuses = false
      define('window', {})
      define('localStorage', memoryStorage())
      define('sessionStorage', memoryStorage())
      define('navigator', {})
    })

    afterEach(() => {
      clearUnresolvedTeamCheckoutPayment(wallet)
      names.forEach((name, i) => {
        const descriptor = previous[i]
        if (descriptor) Object.defineProperty(globalThis, name, descriptor)
        else delete (globalThis as any)[name]
      })
    })

    const record = (txHash: string): UnresolvedTeamCheckoutPayment => ({
      kind: 'tx_submitted_unverified',
      address: wallet,
      txHash,
      teamName: 'Lunar Lab',
      submittedAt: 1,
    })

    const rejectionOf = async (promise: Promise<unknown>) => {
      try {
        await promise
      } catch (err) {
        return err
      }
      throw new Error('expected a rejection')
    }

    const pay = (
      wait: () => Promise<{ status?: string } | undefined>,
      onRecorded: () => void = () => {}
    ) => payAndRecordTeamPayment({ send: async () => '0xabc', record, onRecorded, wait })

    it('accepts only the receipt of a payment that went through', async () => {
      const receipt = { status: 'success' }
      expect(await confirmTeamPayment(async () => receipt)).to.equal(receipt)
      expect(
        await rejectionOf(confirmTeamPayment(async () => ({ status: 'reverted' })))
      ).to.be.instanceOf(RevertedTeamPaymentError)
      for (const wait of [
        async () => undefined,
        async () => null,
        async () => {
          throw new Error('gave up after 100 blocks')
        },
      ]) {
        expect(await rejectionOf(confirmTeamPayment(wait))).to.be.instanceOf(
          UnconfirmedTeamPaymentError
        )
      }
    })

    it('records a sent payment before waiting for it', async () => {
      const seen: string[] = []
      const { payment } = await pay(
        async () => {
          seen.push(`wait:${readUnresolvedTeamCheckoutPayment(wallet)?.txHash}`)
          return { status: 'success' }
        },
        () => seen.push('recorded')
      )
      expect(seen).to.deep.equal(['recorded', 'wait:0xabc'])
      expect(payment.txHash).to.equal('0xabc')
      expect(readUnresolvedTeamCheckoutPayment(wallet)?.txHash).to.equal('0xabc')
    })

    it('keeps repayment locked when the receipt never arrives', async () => {
      expect(await rejectionOf(pay(async () => undefined))).to.be.instanceOf(
        UnconfirmedTeamPaymentError
      )
      expect(readUnresolvedTeamCheckoutPayment(wallet)?.txHash).to.equal('0xabc')
      expect(findEarlierTeamPayment(wallet, Date.now())).to.equal('recorded')
    })

    it('unlocks repayment only when the network says the payment failed', async () => {
      expect(await rejectionOf(pay(async () => ({ status: 'reverted' })))).to.be.instanceOf(
        RevertedTeamPaymentError
      )
      expect(readUnresolvedTeamCheckoutPayment(wallet)).to.equal(null)
    })

    it('records nothing when the wallet never sends', async () => {
      let waited = false
      await rejectionOf(
        payAndRecordTeamPayment({
          send: async () => {
            throw new Error('User rejected the request.')
          },
          record,
          onRecorded: () => {},
          wait: async () => {
            waited = true
            return { status: 'success' }
          },
        })
      )
      expect(waited).to.equal(false)
      expect(readUnresolvedTeamCheckoutPayment(wallet)).to.equal(null)
    })

    it('remembers a sent payment even when the browser refuses to store it', async () => {
      storageRefuses = true
      await rejectionOf(pay(async () => undefined))
      expect(readUnresolvedTeamCheckoutPayment(wallet)?.txHash).to.equal('0xabc')
      expect(readUnresolvedTeamCheckoutPayment(otherWallet)).to.equal(null)
    })

    it('finds a team paid for since this screen opened', () => {
      const openedAt = 1000
      expect(findEarlierTeamPayment(wallet, openedAt)).to.equal(null)
      writeCompletedTeamMint({
        address: wallet,
        tokenId: '7',
        txHash: '0xabc',
        teamName: 'Lunar Lab',
        completedAt: 2000,
      })
      expect(findEarlierTeamPayment(wallet, openedAt)).to.equal('recorded')
      // Another tab has its own session storage, so only the timestamp is shared.
      clearCompletedTeamMint(wallet)
      expect(findEarlierTeamPayment(wallet, openedAt)).to.equal('elsewhere')
      expect(findEarlierTeamPayment(wallet, 3000)).to.equal(null)
      expect(findEarlierTeamPayment(otherWallet, openedAt)).to.equal(null)
    })

    it('opens one payment at a time for a wallet', async () => {
      let finish: () => void = () => {}
      let runs = 0
      const first = withTeamPaymentLock(wallet, async () => {
        runs += 1
        await new Promise<void>((resolve) => {
          finish = resolve
        })
      })
      const run = async () => {
        runs += 1
      }
      expect(await withTeamPaymentLock(wallet.toUpperCase(), run)).to.equal(false)
      expect(runs).to.equal(1)
      expect(await withTeamPaymentLock(otherWallet, run)).to.equal(true)
      finish()
      expect(await first).to.equal(true)
      await rejectionOf(
        withTeamPaymentLock(wallet, async () => {
          throw new Error('cancelled')
        })
      )
      expect(await withTeamPaymentLock(wallet, run)).to.equal(true)
    })

    it('does not pay while another tab is paying with the wallet', async () => {
      define('navigator', {
        locks: {
          request: async (_name: string, _options: unknown, callback: (lock: null) => unknown) =>
            callback(null),
        },
      })
      let ran = false
      const started = await withTeamPaymentLock(wallet, async () => {
        ran = true
      })
      expect(started).to.equal(false)
      expect(ran).to.equal(false)
    })
  })

  it('never shows what the upload server said', async () => {
    const realFetch = global.fetch
    const realError = console.error
    console.error = () => {}
    const messageFor = async (respond: () => Promise<Response>) => {
      global.fetch = respond
      try {
        await pinBlobOrFile(new Blob(['x']), '/api/ipfs/pin', { silent: true })
      } catch (err) {
        return (err as Error).message
      }
      throw new Error('expected the upload to fail')
    }
    try {
      const generic = 'The upload did not go through. Try again.'
      const raw = 'Pinata 500: {"error":"INVALID_API_KEY"}'
      expect(await messageFor(async () => new Response(raw, { status: 500 }))).to.equal(generic)
      expect(await messageFor(async () => new Response('{}', { status: 200 }))).to.equal(generic)
      expect(
        await messageFor(async () => {
          throw new TypeError('Failed to fetch')
        })
      ).to.equal(generic)
      expect(await messageFor(async () => new Response('nope', { status: 401 }))).to.equal(
        'Your session expired. Sign in again, then retry the upload.'
      )
    } finally {
      global.fetch = realFetch
      console.error = realError
    }
  })

  it('saves the profile again only when something in it changed', () => {
    const valid = validateTeamProfileInput({ name: 'Lunar Lab', email: 'team@lunar.space' })
    if (!valid.ok) throw new Error('expected a valid profile')
    const { ok, email, ...saved } = valid
    const teamData = { ...saved, formResponseId: 'contact-1' }
    expect(sameTeamProfile(teamData, { ...saved, email })).to.equal(true)
    expect(sameTeamProfile(teamData, { ...saved, email, name: 'Lunar Labs' })).to.equal(false)
    expect(sameTeamProfile(teamData, { ...saved, email, view: 'private' })).to.equal(false)
  })

  it('puts a logo on a background it stays visible on', () => {
    const image = (...pixels: number[][]) => new Uint8ClampedArray(pixels.flat())
    const clear = [0, 0, 0, 0]
    const opaqueBlue = [20, 40, 200, 255]
    expect(
      logoBackground(image(opaqueBlue, opaqueBlue, opaqueBlue, opaqueBlue), 2, 2)
    ).to.equal('rgb(20, 40, 200)')
    expect(logoBackground(image(clear, [255, 255, 255, 255], clear, clear), 2, 2)).to.equal(
      '#0d1022'
    )
    expect(logoBackground(image(clear, [10, 10, 10, 255], clear, clear), 2, 2)).to.equal('#ffffff')
  })
})

describe('Citizen checkout mint call', () => {
  const address = '0x000000000000000000000000000000000000dEaD'
  const profile = checkoutProfileTuple({
    to: address,
    name: 'Ada',
    bio: '',
    image: 'ipfs://image',
    location: '',
    discord: '',
    twitter: '',
    website: '',
    viewData: 'public',
    formId: '0000',
  })
  for (const [version, abi, label, referrer] of [
    [2, CitizenCheckoutV2ABI, 'without a referral', undefined],
    [2, CitizenCheckoutV2ABI, 'with a referral', address],
    [3, CitizenCheckoutV3ABI, 'without a referral', undefined],
    [3, CitizenCheckoutV3ABI, 'with a referral', address],
  ] as const) {
    it(`encodes the V${version} mint ${label}`, async () => {
      const contract = getContract({
        client: createThirdwebClient({ clientId: 'test' }),
        address,
        chain: arbitrum,
        abi: abi as any,
      })
      const data = await encode(
        prepareContractCall({
          contract,
          ...citizenCheckoutMintCall({ version }, profile, BigInt(1), referrer),
        } as any)
      )
      const iface = new ethers.utils.Interface(abi as any)
      const call = iface.parseTransaction({ data })
      expect(call.name).to.equal('mint')
      expect(call.args.length).to.equal(referrer ? 3 : 2)
      expect(call.args[0].name).to.equal('Ada')
    })
  }

  it('passes only two arguments to V1, which has no referrals', () => {
    const { method, params } = citizenCheckoutMintCall({ version: 1 }, profile, BigInt(1), address)
    expect(params).to.have.length(2)
    expect(method.inputs).to.have.length(2)
  })
})
