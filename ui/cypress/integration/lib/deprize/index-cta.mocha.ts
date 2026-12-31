/**
 * Free predictions and paid market actions have separate entry points.
 */
import fs from 'fs'
import path from 'path'
import { deprizeForecastHref, findDePrizeIdForGoal } from '@/lib/deprize/competitions'
import { FORECAST_COPY } from '@/lib/forecasts/forecastCopy'

const UI_ROOT = path.resolve(__dirname, '../../../../')

function readUi(...parts: string[]): string {
  return fs.readFileSync(path.join(UI_ROOT, ...parts), 'utf8')
}

describe('deprize index predict CTA and pool USD', () => {
  const hero = readUi('components/deprize/LiveDePrizeHero.tsx')
  const card = readUi('components/deprize/RaceMarketCard.tsx')

  it('links the homepage directly to the public Touchdown forecast, not a paid outcome', () => {
    const landing = readUi('components/home/landing/LandingHero.tsx')
    expect(landing).to.include("deprizeForecastHref(TOUCHDOWN_RACE_GOAL_ID, 'arbitrum')")
    expect(landing).to.include('Predict for Free')
    const goal = 'shared-next-landing'
    expect(findDePrizeIdForGoal('arbitrum', goal)).to.be.a('number')
    expect(deprizeForecastHref(goal, 'arbitrum')).to.equal(
      '/deprize/arb/shared-next-landing#deprize-forecast'
    )
  })

  it('labels paid outcome buttons explicitly and retains the betting gate', () => {
    const row = readUi('components/deprize/MarketOutcomeRow.tsx')
    expect(row).to.include('Bet ETH on ${name}')
    expect(row).to.include('>Bet ETH</span>')

    for (const src of [card, hero]) {
      expect(src).to.include('!bettingBlockedReason')
      expect(src).to.match(/onBet=\{bettingEnabled \?/)
    }
  })

  it('offers a touch-sized free route before each set of paid rows, regardless of region', () => {
    const link = readUi('components/deprize/PredictLink.tsx')
    expect(link).to.include('deprizeForecastHref(deprizeId, chainSlug)')
    expect(link).to.include('Predict for free')
    expect(link).to.include('${TOUCH}')
    expect(card).to.match(
      /const forecastLink =\s+showLiveMarket &&\s+live\.numOutcomes > 0 &&\s+!live\.resolved &&\s+!live\.payoutDen &&\s+deprizeId !== undefined/
    )
    // The featured view hands the link to the shared block, which puts it before its rows.
    expect(card).to.include('action={forecastLink}')
    const block = readUi('components/deprize/MarketHero.tsx')
    expect(block.indexOf('{action}')).to.be.greaterThan(-1)
    expect(block.indexOf('{action}')).to.be.lessThan(block.indexOf('{rows}'))
    const list = card.slice(card.lastIndexOf('{forecastLink}'))
    expect(list.indexOf('.map(')).to.be.greaterThan(-1)
    expect(hero).to.include('deprize?.state !== DePrizeState.SUPERSEDED')
    expect(hero).to.include('liveTipId === deprizeId')
    expect(hero.indexOf('<PredictLink')).to.be.greaterThan(-1)
    expect(hero.indexOf('<PredictLink')).to.be.lessThan(hero.indexOf('<MarketOutcomeRow'))
  })

  it('explains the free choice before competitor selection and ETH entry', () => {
    expect(FORECAST_COPY.panelIntro).to.match(/free.*No ETH required/i)
    expect(FORECAST_COPY.panelIntro).not.to.match(/click/i)
    const ticket = readUi('components/deprize/detail/TradeTicket.tsx')
    expect(ticket.indexOf('Predict for free')).to.be.greaterThan(-1)
    expect(ticket.indexOf('Predict for free')).to.be.lessThan(ticket.indexOf('order.map'))
    expect(ticket).to.include('Amount (optional)')
    expect(ticket).to.include('Adding ETH is optional')
    expect(ticket).not.to.match(/leave .*blank/i)
  })

  it('renders the prize as a dollar-led Prize available figure', () => {
    expect(hero).to.include("import PrizeAvailable from '@/components/deprize/PrizeAvailable'")
    expect(hero).to.include('<PrizeAvailable')
    expect(hero).to.not.include('fmtPrizeEth')
    expect(card).to.include("import PrizeAvailable from '@/components/deprize/PrizeAvailable'")
    expect(card).to.include('<PrizeAvailable')
    expect(card).to.not.include('fmtPrizeEth')
    const figure = readUi('components/deprize/PrizeAvailable.tsx')
    expect(figure).to.include('Prize available')
    expect(figure).to.include('Math.round')
  })
})
