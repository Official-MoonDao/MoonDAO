/**
 * My Moonbase Base Score: what a base is worth, and what it is not paid for.
 */

import { expect } from 'chai'
import {
  CONVICTION_POINTS,
  FULL_TENURE_DAYS,
  MIN_CROWD,
  OPERATIONS_POINTS,
  PREDICTIONS_POINTS,
  RARITY_FLOOR,
  SCORE_MAX,
  TENURE_FLOOR,
  computeBaseScore,
  pickShare,
  rarityFactor,
  scoreWeek,
  scoreWeekEndsMs,
  tenureFactor,
  type ScoredPick,
} from '../../../lib/my-moonbase/score'
import type { RaceBook } from '../../../lib/my-moonbase/picks'
import { scoredPicks, tallyCrowd } from '../../../lib/my-moonbase/scorePicks'
import { baseShareText } from '../../../lib/my-moonbase/share'

const RACES = 11

const pick = (goalId: string, over: Partial<ScoredPick> = {}): ScoredPick => ({
  goalId,
  fieldSize: 5,
  crowd: 100,
  sharedBy: 20,
  heldDays: FULL_TENURE_DAYS,
  ...over,
})

const every = (over: Partial<ScoredPick> = {}) =>
  Array.from({ length: RACES }, (_, i) => pick(`race-${i}`, over))

describe('My Moonbase Base Score', () => {
  it('adds up to the stated maximum', () => {
    expect(OPERATIONS_POINTS + PREDICTIONS_POINTS + CONVICTION_POINTS).to.equal(SCORE_MAX)
  })

  it('is zero for an empty plot with no picks', () => {
    const score = computeBaseScore({ operationalPercent: 0, picks: [], totalRaces: RACES })
    expect(score.total).to.equal(0)
  })

  it('reaches the maximum only with a working base and long-held picks nobody shares', () => {
    const score = computeBaseScore({
      operationalPercent: 100,
      picks: every({ sharedBy: 0 }),
      totalRaces: RACES,
    })
    expect(score.total).to.equal(SCORE_MAX)
  })

  it('is the sum of its parts', () => {
    const score = computeBaseScore({ operationalPercent: 67, picks: every(), totalRaces: RACES })
    expect(score.total).to.equal(score.operations + score.predictions + score.conviction)
    expect(score.operations).to.equal(268)
  })

  describe('predictions', () => {
    const points = (count: number) =>
      computeBaseScore({
        operationalPercent: 0,
        picks: every().slice(0, count),
        totalRaces: RACES,
      }).predictions

    it('pays most for the first picks', () => {
      expect(points(1) - points(0)).to.be.greaterThan(points(11) - points(10))
      expect(points(11)).to.equal(PREDICTIONS_POINTS)
    })

    it('counts a race once', () => {
      const twice = computeBaseScore({
        operationalPercent: 0,
        picks: [pick('a'), pick('a')],
        totalRaces: RACES,
      })
      expect(twice.predictions).to.equal(points(1))
      expect(twice.picks).to.have.length(1)
    })
  })

  describe('conviction', () => {
    it('starts a new pick at part of its worth and grows it for a month', () => {
      expect(tenureFactor(0)).to.equal(TENURE_FLOOR)
      expect(tenureFactor(FULL_TENURE_DAYS / 2)).to.be.closeTo((1 + TENURE_FLOOR) / 2, 1e-9)
      expect(tenureFactor(FULL_TENURE_DAYS)).to.equal(1)
      expect(tenureFactor(FULL_TENURE_DAYS * 10)).to.equal(1)
    })

    it('treats a pick it cannot date as new', () => {
      expect(tenureFactor(undefined)).to.equal(TENURE_FLOOR)
      expect(tenureFactor(Number.NaN)).to.equal(TENURE_FLOOR)
    })

    it('pays a switched pick less than a held one', () => {
      const held = computeBaseScore({ operationalPercent: 0, picks: every(), totalRaces: RACES })
      const switched = computeBaseScore({
        operationalPercent: 0,
        picks: every({ heldDays: 0 }),
        totalRaces: RACES,
      })
      expect(switched.conviction).to.be.lessThan(held.conviction)
    })

    it('pays a pick few share more than the favorite', () => {
      expect(rarityFactor(1)).to.equal(RARITY_FLOOR)
      expect(rarityFactor(0)).to.equal(1)
      const favorite = computeBaseScore({
        operationalPercent: 0,
        picks: [pick('a', { sharedBy: 80 })],
        totalRaces: RACES,
      })
      const underdog = computeBaseScore({
        operationalPercent: 0,
        picks: [pick('a', { sharedBy: 5 })],
        totalRaces: RACES,
      })
      expect(underdog.conviction).to.be.greaterThan(favorite.conviction)
    })

    it('reads nothing into a thin crowd', () => {
      // Two forecasters agreeing is not a favorite.
      expect(pickShare({ fieldSize: 5, crowd: MIN_CROWD - 1, sharedBy: MIN_CROWD - 1 })).to.equal(
        0.2
      )
      expect(pickShare({ fieldSize: 5, crowd: MIN_CROWD, sharedBy: MIN_CROWD })).to.equal(1)
    })
  })

  describe('weekly boards', () => {
    const monday = Date.UTC(2026, 10, 30)

    it('turn over at midnight UTC on Monday', () => {
      expect(scoreWeek(monday)).to.equal(scoreWeek(monday - 1) + 1)
      expect(scoreWeek(monday + 6.9 * 24 * 60 * 60 * 1000)).to.equal(scoreWeek(monday))
    })

    it('end when the next one starts', () => {
      expect(scoreWeekEndsMs(scoreWeek(monday))).to.equal(Date.UTC(2026, 11, 7))
    })
  })

  describe('reading the picks to score', () => {
    const books: RaceBook[] = [
      { goalId: 'landing', voteId: 1, outcomeIds: ['a', 'b', undefined, 'c'] },
      { goalId: 'rover', voteId: 2, outcomeIds: ['x', 'y'] },
    ]
    const vote = (index: number) => ({ v: 1, a: { [String(index)]: 100 }, vp: 0 })
    const DAY = 24 * 60 * 60

    it('counts each forecaster once, in the races it knows', () => {
      const crowd = tallyCrowd(
        [
          { voteId: 1, vote: vote(0) },
          { voteId: 1, vote: vote(0) },
          { voteId: 1, vote: vote(3) },
          { voteId: 2, vote: vote(1) },
          { voteId: 99, vote: vote(0) },
          { voteId: 1, vote: 'not a vote' },
        ],
        books
      )
      expect(crowd).to.deep.equal({ '1': [2, 0, 0, 1], '2': [0, 1] })
    })

    it('dates a pick by its own forecast row', () => {
      const [landing] = scoredPicks({
        books,
        backed: [{ projectId: 'c', goalIds: ['landing'] }],
        rows: [{ voteId: 1, vote: vote(3), timestamp: 1000 }],
        crowd: { '1': [2, 0, 0, 1] },
        nowSeconds: 1000 + 10 * DAY,
      })
      expect(landing).to.deep.equal({
        goalId: 'landing',
        fieldSize: 3,
        crowd: 3,
        sharedBy: 1,
        heldDays: 10,
      })
    })

    it('leaves a pick undated when the row is for a different competitor', () => {
      // Backed through a market position, while the free forecast says otherwise.
      const [landing] = scoredPicks({
        books,
        backed: [{ projectId: 'a', goalIds: ['landing'] }],
        rows: [{ voteId: 1, vote: vote(3), timestamp: 1000 }],
        crowd: {},
        nowSeconds: 1000 + 10 * DAY,
      })
      expect(landing.heldDays).to.equal(undefined)
      expect(landing.crowd).to.equal(0)
    })

    it('scores only races with a pick', () => {
      const picks = scoredPicks({
        books,
        backed: [{ projectId: 'y', goalIds: ['rover'] }],
        rows: [],
        crowd: {},
        nowSeconds: 0,
      })
      expect(picks.map((entry) => entry.goalId)).to.deep.equal(['rover'])
    })
  })

  describe('the share text', () => {
    it('carries the score and a dare once there is one', () => {
      const text = baseShareText('Shackleton Yard', 3, 11, 742.4)
      expect(text).to.contain('Base Score: 742.')
      expect(text).to.contain('Can you beat it?')
    })

    it('is unchanged without one', () => {
      const text = baseShareText('Shackleton Yard', 3, 11)
      expect(text).to.not.contain('Base Score')
      expect(text).to.contain('What would yours look like?')
    })
  })
})
