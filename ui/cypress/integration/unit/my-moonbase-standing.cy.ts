/**
 * My Moonbase standing: how a base's place on the leaderboard is put into words.
 */

import { expect } from 'chai'
import {
  MIN_BOARD_TO_QUOTE,
  climbNote,
  guideEnding,
  placeLabel,
  rankHeadline,
  rivalLine,
} from '../../../lib/my-moonbase/standing'

describe('My Moonbase standing', () => {
  describe('placeLabel', () => {
    it('leaves the size off a small board', () => {
      expect(placeLabel({ rank: 2, total: 3, ahead: 200 }, true)).to.equal('#2')
    })

    it('quotes the size once the board is big enough', () => {
      const total = MIN_BOARD_TO_QUOTE
      expect(placeLabel({ rank: 2, total, ahead: 200 }, true)).to.equal(`#2 of ${total}`)
    })

    it('counts a base that is not listed as one more on the board', () => {
      const total = MIN_BOARD_TO_QUOTE - 1
      expect(placeLabel({ rank: 4, total, ahead: 200 }, false)).to.equal(`#4 of ${total + 1}`)
      expect(placeLabel({ rank: 4, total, ahead: 200 }, true)).to.equal('#4')
    })

    it('never quotes a size smaller than the place', () => {
      expect(placeLabel({ rank: 12, total: 10, ahead: 200 }, true)).to.equal('#12 of 12')
    })
  })

  describe('rivalLine', () => {
    it('gives the gap to the next place up', () => {
      expect(rivalLine({ rank: 3, total: 5, ahead: 169 }, 157)).to.equal('12 points behind #2')
    })

    it('rounds a fraction of a point up, and says "point" for one', () => {
      expect(rivalLine({ rank: 2, total: 5, ahead: 157.2 }, 157)).to.equal('1 point behind #1')
    })

    it('says so at the top', () => {
      expect(rivalLine({ rank: 1, total: 5, ahead: null }, 157)).to.equal('Nobody is ahead of you')
    })

    it('says nothing when the next score is not known', () => {
      expect(rivalLine({ rank: 3, total: 5, ahead: null }, 157)).to.equal('')
    })
  })

  describe('rankHeadline', () => {
    it('tells a listed base where it is and an unlisted one where it would be', () => {
      const standing = { rank: 2, total: 3, ahead: 200 }
      expect(rankHeadline(standing, true)).to.equal('Ranked #2')
      expect(rankHeadline(standing, false)).to.equal('You would rank #2')
    })
  })

  describe('climbNote', () => {
    it('is silent for the first score of a visit', () => {
      expect(climbNote(null, { rank: 1, listed: true })).to.equal(null)
    })

    it('is silent when the base holds or drops', () => {
      expect(climbNote({ rank: 2, listed: true }, { rank: 2, listed: true })).to.equal(null)
      expect(climbNote({ rank: 2, listed: true }, { rank: 3, listed: true })).to.equal(null)
    })

    it('announces a climb', () => {
      expect(climbNote({ rank: 3, listed: true }, { rank: 2, listed: true })).to.equal(
        'Your base moved up to #2.'
      )
    })

    it('asks an unlisted builder to join', () => {
      expect(climbNote({ rank: 3, listed: false }, { rank: 2, listed: false })).to.contain(
        'Join the leaderboard'
      )
    })

    it('does not call joining or leaving a climb', () => {
      expect(climbNote({ rank: 3, listed: false }, { rank: 2, listed: true })).to.equal(null)
    })
  })

  describe('guideEnding', () => {
    it('ends on sharing when there is no score to rank', () => {
      expect(guideEnding(null, false).action).to.equal('share')
    })

    it('ends on joining for a base that is not listed', () => {
      const ending = guideEnding({ rank: 2, total: 3, ahead: 200 }, false)
      expect(ending.action).to.equal('join')
      expect(ending.text).to.contain('would rank #2')
    })

    it('ends on sharing for a listed base', () => {
      const ending = guideEnding({ rank: 2, total: 3, ahead: 200 }, true)
      expect(ending.action).to.equal('share')
      expect(ending.text).to.contain('ranks #2')
    })
  })
})
