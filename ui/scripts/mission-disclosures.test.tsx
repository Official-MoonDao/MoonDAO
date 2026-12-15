import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { getMissionMilestoneFunding } from '@/lib/mission/milestoneProgress'
import LaunchpadHowItWorks from '@/components/launchpad/howItWorks/LaunchpadHowItWorks'
import MissionFundingBreakdown from '@/components/mission/MissionFundingBreakdown'
import MissionRefundNotice from '@/components/mission/MissionRefundNotice'

describe('Launchpad disclosures', () => {
  it('qualifies both the missed-goal explanation and the accessible animation', () => {
    const html = renderToStaticMarkup(
      <LaunchpadHowItWorks citizenHasAccess={false} onLaunchClick={() => {}} />
    )
    assert.match(html, /Teams choose whether to enable refunds/)
    assert.match(html, /aria-label="Example only: a mission with refunds enabled/)
    assert.doesNotMatch(html, /get your money back|refund the full contribution|97\.5%/i)
  })

  it('distinguishes no refund window from unverified settings', () => {
    const render = (refundPeriod?: number) =>
      renderToStaticMarkup(
        <MissionRefundNotice refundPeriod={refundPeriod} isOverviewMission={false} />
      )
    assert.match(render(0), /no on-chain refund window/)
    for (const missing of [undefined, -1, NaN]) {
      assert.match(render(missing), /couldn’t verify/)
      assert.doesNotMatch(render(missing), /no on-chain refund window|28-day/)
    }
  })

  it('reports the configured duration without promising a refund or a fee rate', () => {
    const html = renderToStaticMarkup(
      <MissionRefundNotice refundPeriod={7 * 86400000} isOverviewMission />
    )
    assert.match(html, /7-day refund window configured/)
    assert.match(html, /must redeem their tokens/)
    assert.match(html, /Refunds are not automatic/)
    assert.match(html, /Overview Flight USD milestone is separate/)
    assert.match(html, /cannot verify the refundable amount or fees/)
    assert.doesNotMatch(html, /28-day|%/)
  })
})

describe('Overview Flight funding', () => {
  it('shows commitments separately and adds them once toward the campaign milestone', () => {
    const funding = getMissionMilestoneFunding('4', 2n * 10n ** 18n, 3000)
    assert.ok(funding)
    assert.equal(funding.heldUsd, 6000)
    assert.equal(funding.combinedUsd, 122500)
    assert.equal(funding.segment?.progressPercent, 49)
    const html = renderToStaticMarkup(<MissionFundingBreakdown funding={funding} />)
    assert.match(html, /Held on-chain.*2 ETH \(≈\$6,000\)/)
    assert.match(html, /Off-chain commitments.*\$116,500/)
    assert.match(html, /Combined toward milestone.*≈\$122,500/)
    assert.doesNotMatch(html, /raised/i)
  })

  it('keeps commitments visible without inventing a balance, price or percentage', () => {
    for (const funding of [
      getMissionMilestoneFunding(4, null, 3000),
      getMissionMilestoneFunding(4, 10n ** 18n, null),
    ]) {
      assert.ok(funding)
      assert.equal(funding.combinedUsd, null)
      assert.equal(funding.segment, null)
      const html = renderToStaticMarkup(<MissionFundingBreakdown funding={funding} />)
      assert.match(html, /\$116,500/)
      assert.match(html, /Estimate unavailable/)
      assert.doesNotMatch(html, /\$0|0 ETH/)
    }
  })

  it('accepts an actual zero balance, caps progress and leaves other missions alone', () => {
    assert.equal(getMissionMilestoneFunding(4, 0n, 3000)?.combinedUsd, 116500)
    assert.equal(
      getMissionMilestoneFunding(4, 50n * 10n ** 18n, 3000)?.segment?.progressPercent,
      100
    )
    assert.equal(getMissionMilestoneFunding(5, 10n ** 18n, 3000), null)
  })
})
