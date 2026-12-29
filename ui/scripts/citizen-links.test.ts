import { expect } from 'chai'
import { citizenIdFromPath, discordProfileHref, discordUsername } from '../lib/citizen/citizenLinks'

describe('citizen profile links', () => {
  it('finds the id in a number or a pretty link', () => {
    expect(citizenIdFromPath('12')).to.equal(12)
    expect(citizenIdFromPath('ada-lovelace-12')).to.equal(12)
    expect(citizenIdFromPath('-12')).to.equal(12)
  })

  it('rejects anything that is not a whole id, which used to reach the database', () => {
    for (const path of [
      '1.5',
      'Infinity',
      '1e999',
      '0x1',
      'ada',
      'ada-',
      '',
      '9'.repeat(20),
      undefined,
    ]) {
      expect(citizenIdFromPath(path), String(path)).to.equal(null)
    }
  })

  it('reads the ways Discord names were stored', () => {
    expect(discordUsername('@ada')).to.equal('ada')
    expect(discordUsername('ada#1234')).to.equal('ada')
    expect(discordUsername(undefined)).to.equal('')
  })

  it('only links to the member with exactly that name', () => {
    const members = [
      { user: { id: '1', username: 'adam' } },
      { user: { id: '2', username: 'Ada' } },
    ]
    expect(discordProfileHref(members, 'ada')).to.equal('https://discord.com/users/2')
    expect(discordProfileHref(members, 'ad')).to.equal('')
    expect(discordProfileHref(members, '')).to.equal('')
    expect(discordProfileHref(undefined, 'ada')).to.equal('')
  })
})
