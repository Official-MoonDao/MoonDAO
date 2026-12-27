/// <reference types="node" />
/// <reference types="mocha" />
import assert from 'assert'
import { BUILT_STORIES, CITIZEN_VOICES, TOWN_HALL_GUESTS } from 'const/citizenHomeContent'
import { PROJECT_CYCLE } from 'const/config'
import { testimonials } from 'const/joinPageContent'
import { existsSync } from 'fs'
import path from 'path'
import { openPitchDeadline } from '../lib/home/pitchDeadline'
import { getSubmissionWindowClose } from '../lib/utils/dates'

describe('homepage voices', () => {
  it('quotes every Citizen word for word', () => {
    for (const voice of Object.values(CITIZEN_VOICES)) {
      const full = testimonials.find((testimonial) => testimonial.name === voice.name)
      assert.ok(full?.quote.includes(voice.quote), voice.name)
    }
  })

  it('has a picture for every project and guest', () => {
    for (const { image } of [...BUILT_STORIES, ...TOWN_HALL_GUESTS]) {
      assert.ok(existsSync(path.join(__dirname, '../public', image)), image)
    }
  })
})

describe('homepage pitch deadline', () => {
  const closesAt = getSubmissionWindowClose().getTime()

  it('shows the configured day only while pitches are open', () => {
    const [monthAndDay] = PROJECT_CYCLE.submissionDeadline.split(',')
    const expected = PROJECT_CYCLE.phase === 'intake' ? monthAndDay : null
    assert.strictEqual(openPitchDeadline(new Date(closesAt - 1000)), expected)
  })

  it('goes away once the window closes', () => {
    assert.strictEqual(openPitchDeadline(new Date(closesAt)), null)
  })
})
