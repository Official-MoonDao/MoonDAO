/// <reference types="node" />
import { expect } from 'chai'
import fs from 'fs'
import path from 'path'
import {
  forecastPrizeHref,
  forecastVoteIdForPrize,
  listedOpenPrizeIds,
  prizeIdForForecastVoteId,
  shapeForecastRows,
  shapeOpenPrizeRows,
  shouldShowForecastPrizeBox,
} from '../lib/dashboard/forecastPrizeBox'
import { ATLAS_FORECAST_VOTE_IDS } from '../lib/forecasts/atlasBook'

describe('dashboard forecast and prize box', () => {
  it('hides the box when there is no forecast and no open prize', () => {
    expect(shouldShowForecastPrizeBox({ forecasts: [], openPrizes: [] })).to.equal(false)
  })

  it('shows the box when the wallet has a free forecast', () => {
    expect(shouldShowForecastPrizeBox({ forecasts: [{ voteId: 1 }], openPrizes: [] })).to.equal(
      true
    )
  })

  it('shows the box when a prize is open', () => {
    expect(shouldShowForecastPrizeBox({ forecasts: [], openPrizes: [{ deprizeId: 1 }] })).to.equal(
      true
    )
  })

  it('lists public Arbitrum prizes and skips unlisted historical ids', () => {
    expect(listedOpenPrizeIds('arbitrum')).to.deep.equal([1, 2, 3])
    expect(listedOpenPrizeIds('arbitrum')).to.not.include(4)
    expect(listedOpenPrizeIds('arbitrum')).to.not.include(5)
  })

  it('keeps First Tracks and Water Ice forecasts on their atlas vote ids', () => {
    expect(forecastVoteIdForPrize('arbitrum', 1)).to.equal(1)
    expect(forecastVoteIdForPrize('arbitrum', 2)).to.equal(
      ATLAS_FORECAST_VOTE_IDS['shared-first-tracks']
    )
    expect(forecastVoteIdForPrize('arbitrum', 2)).to.not.equal(2)
    expect(forecastVoteIdForPrize('arbitrum', 3)).to.equal(ATLAS_FORECAST_VOTE_IDS['shared-ice'])
    expect(forecastVoteIdForPrize('arbitrum', 3)).to.not.equal(3)
    expect(prizeIdForForecastVoteId('arbitrum', 2)).to.equal(undefined)
    expect(prizeIdForForecastVoteId('arbitrum', 3)).to.equal(undefined)
    expect(
      prizeIdForForecastVoteId('arbitrum', ATLAS_FORECAST_VOTE_IDS['shared-first-tracks'])
    ).to.equal(2)
  })

  it('links a forecast row to the Arbitrum prize forecast panel', () => {
    const href = forecastPrizeHref('arbitrum', 1)
    expect(href).to.include('/deprize/arb/')
    expect(href.endsWith('#deprize-forecast')).to.equal(true)
    const rows = shapeForecastRows([{ voteId: 1 }], 'arbitrum')
    expect(rows).to.have.length(1)
    expect(rows[0].title).to.equal('Touchdown')
    expect(rows[0].href).to.equal(href)
    expect(shapeOpenPrizeRows([{ deprizeId: 3 }], 'arbitrum')[0].title).to.equal('Water Ice')
  })

  it('mounts the box on the signed-in dashboard and keeps the empty and copy rules', () => {
    const dashboard = fs.readFileSync(
      path.join(__dirname, '../components/home/SignedInDashboard.tsx'),
      'utf8'
    )
    const box = fs.readFileSync(
      path.join(__dirname, '../components/home/DashboardForecastPrizeBox.tsx'),
      'utf8'
    )
    expect(dashboard).to.include('DashboardForecastPrizeBox')
    expect(box).to.include('shouldShowForecastPrizeBox')
    expect(box).to.include('return null')
    expect(box).to.include('Free forecast')
    expect(box).to.include('Open prize')
    expect(box).to.not.include('Not available to U.S. persons')
  })
})
