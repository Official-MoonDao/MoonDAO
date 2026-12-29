import { expect } from 'chai'
import {
  budgetLabel,
  groupProjectsByQuarter,
  projectMatches,
  projectSummary,
  projectTitle,
  wasCompleted,
} from '../lib/project/projectListing'

const project = (over: object) => ({ id: 1, MDP: 12, name: 'Moon Rover', ...over } as any)

describe('project listing', () => {
  it('drops proposal boilerplate from names', () => {
    expect(projectTitle('MoonDAO Project Proposal: Space Content')).to.equal('Space Content')
    expect(projectTitle('MoonDAO Proposal - Analog Space Suit')).to.equal('Analog Space Suit')
    expect(projectTitle('Higher Orbits – MoonDAO Project Proposal')).to.equal('Higher Orbits')
  })

  it('keeps every other name as it is', () => {
    expect(projectTitle('MoonDAO - Deployable Video Payload')).to.equal(
      'MoonDAO - Deployable Video Payload'
    )
    expect(projectTitle('MoonDAO Project Proposal')).to.equal('MoonDAO Project Proposal')
    expect(projectTitle('')).to.equal('Untitled Project')
  })

  it('groups by quarter, newest first', () => {
    const groups = groupProjectsByQuarter([
      project({ id: 1, quarter: 4, year: 2025 }),
      project({ id: 2, quarter: 1, year: 2026 }),
      project({ id: 3, quarter: '4', year: '2025' }),
    ])
    expect(groups.map(({ key }) => key)).to.deep.equal(['2026-1', '2025-4'])
    expect(groups[1].projects.map(({ id }) => id)).to.deep.equal([1, 3])
  })

  it('finds a project by name or exact number', () => {
    for (const term of ['', 'rover', 'MDP-12', 'mdp 12', '12']) {
      expect(projectMatches(project({}), term), term).to.equal(true)
    }
    expect(projectMatches(project({}), '1')).to.equal(false)
    expect(projectMatches(project({}), 'mdp')).to.equal(false)
  })

  it('tells finished projects from proposals that did not pass', () => {
    expect([0, 1, 4].map((active) => wasCompleted(project({ active })))).to.deep.equal([
      true,
      false,
      false,
    ])
  })

  it('writes the description as plain text', () => {
    expect(projectSummary('### Rules\n\n**ELI5:** see [the map](https://x.org) #1')).to.equal(
      'Rules ELI5: see the map #1'
    )
    expect(
      projectSummary(
        "This is a high-level description of the idea. Please use ELI5 (explain like I'm five years old) wording and summarize things for anyone to understand what you want to achieve.\n\nA chamber."
      )
    ).to.equal('A chamber.')
    expect(projectSummary(undefined)).to.equal('')
  })

  it('never prints an unknown budget as a number', () => {
    expect(budgetLabel(2125)).to.equal('Budget: $2,125')
    expect(budgetLabel('2125')).to.equal('Budget: $2,125')
    for (const missing of [undefined, null, '', 'TBD', 0, '0']) {
      expect(budgetLabel(missing)).to.equal('Budget not listed')
    }
  })
})
