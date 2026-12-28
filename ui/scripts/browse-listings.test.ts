import { expect } from 'chai'
import { ALL_SELLERS, filterListings, sellerOptions } from '../lib/marketplace/browse'

const listings = [
  { id: 1, teamId: 4, teamName: 'The Inspired 24', title: 'Cloth Patch' },
  { id: 2, teamId: 2, teamName: 'LifeShip', title: 'Send your DNA to the Moon' },
  { id: 3, teamId: 4, teamName: 'The Inspired 24', title: 'Lapel Pin' },
  { id: 4, teamId: 9, title: 'Rover Patch' },
]
const ids = (search: string, seller = ALL_SELLERS) =>
  filterListings(listings, { search, seller }).map((listing) => listing.id)

describe('marketplace browsing', () => {
  it('lists each seller once, by name, with a count', () => {
    expect(sellerOptions(listings).map((option) => option.label)).to.deep.equal([
      'All sellers (4)',
      'LifeShip (1)',
      'Team 9 (1)',
      'The Inspired 24 (2)',
    ])
  })

  it('shows everything when nothing is asked for', () => {
    expect(ids('  ')).to.deep.equal([1, 2, 3, 4])
  })

  it('searches titles and sellers, ignoring case', () => {
    expect(ids('PATCH')).to.deep.equal([1, 4])
    expect(ids('lifeship')).to.deep.equal([2])
    expect(ids('team 9')).to.deep.equal([4])
  })

  it('searches descriptions and tags', () => {
    const items = [
      { id: 1, teamId: 4, title: 'Kit', description: 'Flown on a rocket', tag: 'training' },
      { id: 2, teamId: 4, title: 'Pin', description: '', tag: '' },
    ]
    const found = (search: string) =>
      filterListings(items, { search, seller: ALL_SELLERS }).map((item) => item.id)
    expect(found('rocket')).to.deep.equal([1])
    expect(found('Training')).to.deep.equal([1])
  })

  it('combines the seller with the search', () => {
    expect(ids('patch', '4')).to.deep.equal([1])
    expect(ids('dna', '4')).to.deep.equal([])
  })
})
