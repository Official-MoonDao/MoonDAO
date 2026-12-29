import { isJobOpen, jobMatchesSearch } from '@/lib/jobs/jobMetadata'
import { getLinkLabel, isLinkedInUrl } from '@/lib/utils/socialLinks'

const NOW = 1_800_000_000

describe('isJobOpen', () => {
  it('counts posts with no expiry or a later one', () => {
    expect(isJobOpen({ endTime: 0 }, NOW)).to.equal(true)
    expect(isJobOpen({ endTime: NOW + 1 }, NOW)).to.equal(true)
  })

  it('leaves out expired posts', () => {
    // The date itself still counts: it is stored as the start of that day.
    expect(isJobOpen({ endTime: NOW - 86399 }, NOW)).to.equal(true)
    expect(isJobOpen({ endTime: NOW - 86400 }, NOW)).to.equal(false)
  })
})

describe('search', () => {
  it('finds a job by team name', () => {
    const job = { title: 'Mission Support', teamName: 'LifeShip' }
    expect(jobMatchesSearch(job, {}, 'lifeship')).to.equal(true)
    expect(jobMatchesSearch(job, { skills: ['Welding'] }, 'welding')).to.equal(true)
    expect(jobMatchesSearch(job, {}, 'lunco')).to.equal(false)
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
