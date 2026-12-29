import { expect } from 'chai'
import { ANY, filterRoles, NO_FILTERS, roleOptions, toBoardRoles } from '../lib/jobs/jobsBoard'
import type { Job } from '../components/jobs/Job'

const NOW = 1_800_000_000
const job = (id: number, over: Partial<Job> = {}): Job => ({
  id,
  teamId: 1,
  title: `Role ${id}`,
  description: '',
  endTime: 0,
  timestamp: NOW,
  tag: '',
  metadata: '{}',
  contactInfo: 'https://apply.example',
  ...over,
})
const ids = (roles: { id: number }[]) => roles.map(({ id }) => id)

describe('jobs board', () => {
  const roles = toBoardRoles(
    [
      job(1, {
        teamName: 'Open Lunar',
        metadata: { commitmentType: 'full-time', locationType: 'remote', skills: ['Rust'] },
      }),
      job(2, {
        endTime: NOW + 500,
        metadata: JSON.stringify({ commitmentType: 'part-time', locationType: 'remote' }),
      }),
      job(3, { endTime: NOW + 100, tag: 'Research', metadata: 'not json' }),
      job(4, { metadata: { deadline: NOW - 86400 } }),
    ],
    NOW
  )

  it('leaves out closed roles, and how to apply', () => {
    expect(ids(roles)).to.have.members([1, 2, 3])
    expect(JSON.stringify(roles)).not.to.contain('apply.example')
  })

  it('keeps a role open through its last day', () => {
    const lastDay = job(5, { metadata: { deadline: NOW - 86399 } })
    expect(ids(toBoardRoles([lastDay], NOW))).to.deep.equal([5])
  })

  it('shows the category, unless it says nothing', () => {
    const details = (tag: string) =>
      toBoardRoles([job(6, { tag, metadata: { location: 'Remote' } })], NOW)[0].details
    expect(details('Operations')).to.deep.equal(['Operations', 'Remote'])
    expect(details('Other')).to.deep.equal(['Remote'])
  })

  it('searches the team, skills and category', () => {
    for (const [search, id] of [
      ['open lunar', 1],
      [' RUST ', 1],
      ['research', 3],
    ] as const) {
      expect(ids(filterRoles(roles, { ...NO_FILTERS, search })), search).to.deep.equal([id])
    }
  })

  it('sorts by newest, or by closing date with open-ended roles last', () => {
    expect(ids(filterRoles(roles, NO_FILTERS))).to.deep.equal([3, 2, 1])
    expect(ids(filterRoles(roles, { ...NO_FILTERS, sort: 'closing' }))).to.deep.equal([3, 2, 1])
    const more = [...roles, { ...roles[0], id: 9 }]
    expect(ids(filterRoles(more, { ...NO_FILTERS, sort: 'closing' }))).to.deep.equal([3, 2, 9, 1])
  })

  it('offers only the kinds of role there are', () => {
    expect(roleOptions(roles, 'commitmentType', 'Any').map(({ value }) => value)).to.deep.equal([
      ANY,
      'full-time',
      'part-time',
    ])
    expect(roleOptions([roles[0]], 'commitmentType', 'Any')).to.deep.equal([])
    expect(roleOptions([], 'locationType', 'Any')).to.deep.equal([])
  })
})
