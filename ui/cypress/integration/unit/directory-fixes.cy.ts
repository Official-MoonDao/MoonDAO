import { isJobOpen, jobMatchesSearch } from '@/lib/jobs/jobMetadata'
import { listingMatchesSearch } from '@/lib/marketplace/listing'
import { clampPage } from '@/lib/utils/numbers'
import { getLinkLabel, isLinkedInUrl } from '@/lib/utils/socialLinks'

const NOW = 1_800_000_000

describe('clampPage', () => {
  it('keeps a real page', () => {
    expect(clampPage(2, 3)).to.equal(2)
  })

  it('moves an out-of-range link to the nearest real page', () => {
    expect(clampPage(99, 3)).to.equal(3)
    expect(clampPage(0, 3)).to.equal(1)
    expect(clampPage(-4, 3)).to.equal(1)
  })

  it('never returns a page that cannot be shown', () => {
    expect(clampPage(5, 0)).to.equal(1)
    expect(clampPage(1.7, 3)).to.equal(1)
    expect(clampPage(NaN, 3)).to.equal(1)
  })
})

describe('isJobOpen', () => {
  it('counts posts with no expiry or a later one', () => {
    expect(isJobOpen({ endTime: 0 }, NOW)).to.equal(true)
    expect(isJobOpen({ endTime: NOW + 1 }, NOW)).to.equal(true)
  })

  it('leaves out expired posts', () => {
    expect(isJobOpen({ endTime: NOW - 1 }, NOW)).to.equal(false)
  })
})

describe('search', () => {
  it('finds a job by team name', () => {
    const job = { title: 'Mission Support', teamName: 'LifeShip' }
    expect(jobMatchesSearch(job, {}, 'lifeship')).to.equal(true)
    expect(jobMatchesSearch(job, { skills: ['Welding'] }, 'welding')).to.equal(true)
    expect(jobMatchesSearch(job, {}, 'lunco')).to.equal(false)
  })

  it('finds a listing by title, description or team', () => {
    const listing = { title: 'DNA kit', description: 'Send it to the Moon', teamName: 'LifeShip' }
    expect(listingMatchesSearch(listing, 'dna')).to.equal(true)
    expect(listingMatchesSearch(listing, 'moon')).to.equal(true)
    expect(listingMatchesSearch(listing, 'lifeship')).to.equal(true)
    expect(listingMatchesSearch(listing, 'rover')).to.equal(false)
  })
})

describe('social links', () => {
  it('recognises LinkedIn without matching lookalike hosts', () => {
    expect(isLinkedInUrl('https://www.linkedin.com/company/x')).to.equal(true)
    expect(isLinkedInUrl('https://notlinkedin.com/x')).to.equal(false)
    expect(isLinkedInUrl('linkedin.com/x')).to.equal(false)
  })

  it('names known services', () => {
    expect(getLinkLabel('https://www.linkedin.com/company/x')).to.equal('LinkedIn')
    expect(getLinkLabel('https://moondao.com/discord')).to.equal('Discord')
    expect(getLinkLabel('not a url')).to.equal('Link')
  })
})
