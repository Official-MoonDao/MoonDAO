import { expect } from 'chai'
import {
  isProfileComplete,
  locationColumn,
  locationName,
  parseProfileLink,
  profileChanges,
  profileFormFrom,
  rowHasColumns,
  toTableArgs,
} from '@/lib/citizen/profile'
import { isListed } from '@/lib/citizen/visibility'
import { citizenRowToNFT } from '@/lib/tableland/convertRow'

const row = (values: Record<string, unknown> = {}) => ({
  id: 7,
  name: 'Ada',
  description: '',
  image: 'ipfs://photo',
  location: '',
  website: '',
  discord: '',
  twitter: '',
  instagram: null,
  linkedin: null,
  view: 'public',
  formId: 'nat_12345678',
  owner: '0xabc',
  ...values,
})
const citizen = (values?: Record<string, unknown>) => citizenRowToNFT(row(values))

describe('citizen profile', () => {
  it('reads a location however it was stored', () => {
    const austin = { lat: 30.2, lng: -97.7, name: 'Austin, TX, USA' }
    expect(locationName(austin)).to.equal('Austin, TX, USA')
    expect(locationName(JSON.stringify(austin))).to.equal('Austin, TX, USA')
    expect(locationName('Austin')).to.equal('Austin')
    expect(locationName('"Austin"')).to.equal('Austin')
    for (const empty of ['', '""', 'null', null, undefined, '[object Object]', '{broken']) {
      expect(locationName(empty), String(empty)).to.equal('')
    }
  })

  it('opens a new citizen’s form empty, not with stray quotes', () => {
    const form = profileFormFrom(citizen())
    expect(form).to.deep.equal({
      name: 'Ada',
      description: '',
      location: '',
      twitter: '',
      instagram: '',
      linkedin: '',
      discord: '',
      website: '',
    })
    expect(profileChanges(form, form)).to.deep.equal({ changes: {}, errors: {} })
  })

  it('shows usernames instead of links', () => {
    const form = profileFormFrom(
      citizen({
        twitter: 'https://twitter.com/ada?s=20',
        instagram: 'https://www.instagram.com/ada.l/?hl=en',
        linkedin: 'https://www.linkedin.com/in/ada-l/',
        website: 'https://ada.space/',
      })
    )
    expect(form.twitter).to.equal('ada')
    expect(form.instagram).to.equal('ada.l')
    expect(form.linkedin).to.equal('ada-l')
    expect(form.website).to.equal('ada.space')
    expect(profileFormFrom(citizen({ twitter: 'https://@ada' })).twitter).to.equal('ada')
  })

  it('accepts a username or a link for each site', () => {
    for (const input of ['ada', '@ada', 'x.com/ada', 'https://twitter.com/ada/', 'www.x.com/ada']) {
      expect(parseProfileLink('twitter', input), input).to.deep.equal({
        value: 'https://x.com/ada',
      })
    }
    expect(parseProfileLink('instagram', '@ada.l')).to.deep.equal({
      value: 'https://www.instagram.com/ada.l',
    })
    for (const input of ['ada-l', 'linkedin.com/in/ada-l', 'https://uk.linkedin.com/in/ada-l/en']) {
      expect(parseProfileLink('linkedin', input), input).to.deep.equal({
        value: 'https://www.linkedin.com/in/ada-l',
      })
    }
    expect(parseProfileLink('linkedin', 'linkedin.com/company/moondao')).to.deep.equal({
      value: 'https://www.linkedin.com/company/moondao',
    })
    expect(parseProfileLink('discord', '@ada')).to.deep.equal({ value: 'ada' })
    expect(parseProfileLink('website', 'ada.space')).to.deep.equal({ value: 'https://ada.space' })
  })

  it('turns away what would make a broken link', () => {
    expect(parseProfileLink('twitter', 'ada lovelace')).to.have.property('error')
    expect(parseProfileLink('twitter', 'https://example.com/ada')).to.have.property('error')
    expect(parseProfileLink('discord', 'https://discord.gg/ada')).to.have.property('error')
    for (const input of ['ada', 'javascript:alert(1)', 'AlanStern@space', 'ftp://ada.space']) {
      expect(parseProfileLink('website', input), input).to.have.property('error')
    }
  })

  it('writes only what changed, and never blocks on an old value', () => {
    const saved = profileFormFrom(citizen({ website: 'https://AlanStern@space', twitter: 'ada' }))
    const { changes, errors } = profileChanges(saved, { ...saved, description: ' Hello ' })
    expect(errors).to.deep.equal({})
    expect(changes).to.deep.equal({ description: 'Hello' })
    expect(profileChanges(saved, { ...saved, twitter: '' }).changes).to.deep.equal({ twitter: '' })
  })

  it('asks for a name and keeps a bio within what the table stores', () => {
    const saved = profileFormFrom(citizen())
    expect(profileChanges(saved, { ...saved, name: ' ' }).errors).to.have.property('name')
    const long = { ...saved, description: '🚀'.repeat(300) }
    expect(profileChanges(saved, long).errors).to.have.property('description')
  })

  it('escapes quotes once and recognises the row that comes back', () => {
    const place = locationColumn({ lat: 1, lng: 2, name: "L'Aquila" })
    const columns = { description: "Ada's bio", location: place }
    const [names, values] = toTableArgs(columns)
    expect(names).to.deep.equal(['description', 'location'])
    expect(values[0]).to.equal("Ada''s bio")
    expect(values[1]).to.contain("L''Aquila").and.not.contain("''''")

    const saved = { description: "Ada's bio", location: { lat: 1, lng: 2, name: "L'Aquila" } }
    expect(rowHasColumns(saved, columns)).to.equal(true)
    expect(rowHasColumns({ ...saved, description: '' }, columns)).to.equal(false)
    expect(rowHasColumns({ location: '' }, { location: '' })).to.equal(true)
    expect(rowHasColumns({ linkedin: null }, { linkedin: '' })).to.equal(true)
    expect(rowHasColumns(undefined, columns)).to.equal(false)
  })

  it('counts a profile as complete with a bio and one way to place or reach them', () => {
    expect(isProfileComplete(citizen())).to.equal(false)
    expect(isProfileComplete(citizen({ description: 'Hi' }))).to.equal(false)
    expect(isProfileComplete(citizen({ location: { name: 'Austin' } }))).to.equal(false)
    expect(
      isProfileComplete(citizen({ description: 'Hi', location: { name: 'Austin' } }))
    ).to.equal(true)
    expect(isProfileComplete(citizen({ description: 'Hi', discord: 'ada' }))).to.equal(true)
  })

  it('lists a citizen unless they opted out or deleted their profile', () => {
    expect(isListed(citizen())).to.equal(true)
    expect(isListed(citizen({ view: 'private' }))).to.equal(false)
    expect(isListed(citizen({ view: '' }))).to.equal(false)
  })
})
