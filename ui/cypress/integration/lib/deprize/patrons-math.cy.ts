import { DEPRIZE_FEE_ROUTER_ADDRESSES, DEPRIZE_MINT_ADDRESSES } from 'const/config'
import { aggregatePatrons, applyPatronSuppression, isDirectPatronPay } from '@/lib/deprize/patrons-math'
import {
  PATRONS_MAX_PAGES,
  bendystrawGraphqlHost,
  buildPatronPayEventsQuery,
  claimedProjectMatchesRegistry,
  dedupeEventsById,
  validatePatronsRequest,
  verifyClaimedJbProject,
} from '@/lib/deprize/patrons-query'
import { buildJBPayParams } from '@/lib/juicebox/payProject'

const ALICE = '0x1111111111111111111111111111111111111111'
const VITALIK = '0x2222222222222222222222222222222222222222'
const ATTACKER = '0x3333333333333333333333333333333333333333'
const SAFE = '0x4444444444444444444444444444444444444444'
const BETTOR = '0x5555555555555555555555555555555555555555'
const EXECUTIVE = '0xdFc31084ad3887076913e5d0759a27C65A3C5291'

function direct(payer: string, amount: string, timestamp = 1) {
  return { from: payer, caller: payer, beneficiary: payer, amount, timestamp }
}

describe('bendystrawGraphqlHost', () => {
  it('reads Sepolia from the testnet index and Arbitrum One from production', () => {
    expect(bendystrawGraphqlHost(11155111)).to.equal('testnet.bendystraw.xyz')
    expect(bendystrawGraphqlHost(421614)).to.equal('testnet.bendystraw.xyz')
    expect(bendystrawGraphqlHost(42161)).to.equal('bendystraw.xyz')
  })
})

describe('isDirectPatronPay / aggregatePatrons', () => {
  it('impersonation: caller != beneficiary is never credited', () => {
    const result = aggregatePatrons(
      [{ ...direct(ALICE, '1'), beneficiary: VITALIK }],
      'sepolia'
    )
    expect(result.patrons).to.deep.equal([])
    expect(result.totalDirectWei).to.equal(0n)
    expect(result.otherRoutes.count).to.equal(1)
    expect(result.otherRoutes.totalWei).to.equal(1n)
  })

  it('treasury re-insertion via beneficiary does not appear', () => {
    const result = aggregatePatrons(
      [{ ...direct(ATTACKER, '1'), beneficiary: EXECUTIVE }],
      'arbitrum'
    )
    expect(result.patronCount).to.equal(0)
    expect(result.otherRoutes.count).to.equal(1)
  })

  it('empty list is zero', () => {
    const result = aggregatePatrons([], 'sepolia')
    expect(result.patronCount).to.equal(0)
    expect(result.totalDirectWei).to.equal(0n)
  })

  it('attributes bets to the mint, fees to the router and direct seeds to the Safe, not its executor', () => {
    const result = aggregatePatrons(
      [
        { ...direct(BETTOR, '10'), caller: DEPRIZE_MINT_ADDRESSES.arbitrum },
        { ...direct(SAFE, '2'), caller: DEPRIZE_FEE_ROUTER_ADDRESSES.arbitrum },
        { ...direct(EXECUTIVE, '500000000000000000'), from: ALICE },
        direct(BETTOR, '3'),
      ],
      'arbitrum'
    )
    expect(result.automatic).to.deep.equal({ count: 2, totalWei: 12n })
    expect(result.totalPaidWei).to.equal(500000000000000015n)
    expect(result.otherRoutes.count).to.equal(0)
    expect(result.patronCount).to.equal(2)
    expect(result.totalDirectWei).to.equal(500000000000000003n)
    expect(result.patrons[0].payer).to.equal(EXECUTIVE.toLowerCase())
    expect(result.patrons[0].houseLabel).to.equal('MoonDAO Executive Safe')
    expect(result.patrons[1].houseLabel).to.equal(null)
    expect(result.patrons[1].totalWei).to.equal(3n)
    expect(result.patrons[1].count).to.equal(1)
  })

  it('keeps missing, malformed and ambiguous callers unlisted, even when from matches', () => {
    const result = aggregatePatrons(
      [
        { from: ALICE, beneficiary: ALICE, amount: '7' },
        { ...direct(ALICE, '5'), caller: 'not-an-address' },
        { ...direct(ALICE, '3'), caller: SAFE },
        { ...direct(SAFE, '2'), from: ALICE },
        { ...direct(EXECUTIVE, '1'), from: ALICE }, // not a known Safe on this chain
      ],
      'sepolia'
    )
    expect(result.otherRoutes).to.deep.equal({ count: 5, totalWei: 18n })
    expect(result.totalPaidWei).to.equal(18n)
    expect(result.patronCount).to.equal(0)
    expect(result.automatic.count).to.equal(0)
  })

  it('a protocol payer that pays itself is still excluded', () => {
    const mint = DEPRIZE_MINT_ADDRESSES.sepolia
    expect(isDirectPatronPay(direct(mint, '5'), 'sepolia')).to.equal(false)
    expect(aggregatePatrons([direct(mint, '5')], 'sepolia').automatic.count).to.equal(1)
  })

  it('direct pays aggregate and sort deterministically', () => {
    const result = aggregatePatrons(
      [
        direct(ALICE, '5', 20),
        direct(ALICE, '7', 10),
        direct(VITALIK, '12', 5),
        direct(ATTACKER, '12', 15),
      ],
      'sepolia'
    )
    expect(result.patronCount).to.equal(3)
    expect(result.patrons[0].payer).to.equal(VITALIK)
    expect(result.patrons[1].payer).to.equal(ALICE)
    expect(result.patrons[1].count).to.equal(2)
    expect(result.patrons[2].payer).to.equal(ATTACKER)
    expect(result.patrons[2].totalWei).to.equal(12n)
  })

  it('checksum / case folds into one row', () => {
    const result = aggregatePatrons(
      [direct(EXECUTIVE, '1'), direct(EXECUTIVE.toLowerCase(), '2')],
      'sepolia'
    )
    expect(result.patronCount).to.equal(1)
    expect(result.totalDirectWei).to.equal(3n)
  })

  it('malformed and zero amounts are excluded under the right key', () => {
    const result = aggregatePatrons(
      [
        direct(ALICE, ''),
        direct(ALICE, 'malformed'),
        { ...direct(ALICE, '1'), amount: 1.5 },
        direct(ALICE, '0'),
      ],
      'sepolia'
    )
    expect(result.excluded.malformed).to.equal(3)
    expect(result.excluded.zeroAmount).to.equal(1)
  })

  it('still recognizes direct self-pays on an unconfigured chain', () => {
    const result = aggregatePatrons([direct(ALICE, '3')], 'arbitrum-sepolia')
    expect(result.patronCount).to.equal(1)
  })

  it('suppressed payers leave patrons and move into otherRoutes', () => {
    const base = aggregatePatrons(
      [direct(ALICE, '4'), direct(ALICE, '6')],
      'sepolia'
    )
    const next = applyPatronSuppression(base, new Set([ALICE]))
    expect(next.patronCount).to.equal(0)
    expect(next.totalPaidWei).to.equal(10n)
    expect(next.totalDirectWei).to.equal(0n)
    expect(next.otherRoutes.count).to.equal(2)
    expect(next.otherRoutes.totalWei).to.equal(10n)
  })
})

describe('patrons request validation and pagination helpers', () => {
  it('rejects non-integer, negative, NaN, and Infinity ids before any upstream read', () => {
    for (const bad of [1.5, -1, NaN, Infinity, 'abc', 0]) {
      expect(
        validatePatronsRequest({ deprizeId: bad, chainId: 11155111, jbProjectId: 268 }).ok
      ).to.equal(false)
      expect(validatePatronsRequest({ deprizeId: 22, chainId: bad, jbProjectId: 268 }).ok).to.equal(
        false
      )
      expect(
        validatePatronsRequest({ deprizeId: 22, chainId: 11155111, jbProjectId: bad }).ok
      ).to.equal(false)
    }
    expect(validatePatronsRequest({ deprizeId: 22, chainId: 11155111 }).ok).to.equal(false)
    expect(
      validatePatronsRequest({ deprizeId: 1, chainId: 42161, jbProjectId: 99 })
    ).to.deep.equal({
      ok: true,
      deprizeId: 1,
      chainId: 42161,
      projectId: 99,
    })
  })

  it('only accepts a claimed project id that matches the registry', () => {
    expect(claimedProjectMatchesRegistry(268, 268n)).to.equal(true)
    expect(claimedProjectMatchesRegistry(268, 268)).to.equal(true)
    expect(claimedProjectMatchesRegistry(268, 0n)).to.equal(false)
    expect(claimedProjectMatchesRegistry(1, 268n)).to.equal(false)
    expect(verifyClaimedJbProject(268, { ok: true, projectId: 268n })).to.deep.equal({ ok: true })
    expect(verifyClaimedJbProject(99, { ok: true, projectId: 268n })).to.deep.equal({
      ok: false,
      error: 'project-mismatch',
    })
    expect(verifyClaimedJbProject(268, { ok: false, error: 'unknown-project' })).to.deep.equal({
      ok: false,
      error: 'unknown-project',
    })
  })

  it('dedupes reindexed logs without collapsing distinct payments in a single transaction', () => {
    const page = dedupeEventsById([
      { id: 'a', txHash: '0xAB', logIndex: 0 },
      { id: 'b', txHash: '0xab', logIndex: 0 },
      { id: 'c', txHash: '0xab', logIndex: 1 },
    ])
    expect(page.map((e) => e.id)).to.deep.equal(['a', 'c'])
  })

  it('dedupes timestamp-tied pages by id and names MAX_PAGES', () => {
    const page = dedupeEventsById([
      { id: 'a', timestamp: 10 },
      { id: 'b', timestamp: 10 },
      { id: 'a', timestamp: 10 },
    ])
    expect(page.map((e) => e.id)).to.deep.equal(['a', 'b'])
    expect(PATRONS_MAX_PAGES).to.equal(20)
    const q = buildPatronPayEventsQuery({
      projectId: 268,
      chainId: 11155111,
      version: 5,
      timestampCursor: 10,
    })
    expect(q).to.include('from')
    expect(q).to.include('caller')
    expect(q).to.include('txHash')
    expect(q).to.include('logIndex')
    expect(q).to.include('timestamp_lte: 10')
    expect(q).to.not.include('memo')
  })
})

describe('prepareJBPay param construction', () => {
  it('owns terminal, native token, param order, and metadata default', () => {
    const built = buildJBPayParams({
      projectId: 268,
      amountWei: 10n ** 15n,
      beneficiary: ALICE,
      minReturnedTokens: 0n,
      memo: 'DePrize #22: test',
    })
    expect(built.params.projectId).to.equal(268)
    expect(built.params.beneficiary).to.equal(ALICE)
    expect(built.params.metadata).to.equal('0x00')
    expect(built.value).to.equal(10n ** 15n)
    expect(built.terminalAddress.toLowerCase()).to.match(/^0x/)
    expect(built.params.token.toLowerCase()).to.match(/^0x/)
  })
})
