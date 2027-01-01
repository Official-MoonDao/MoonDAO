import { expect } from 'chai'
import path from 'path'
import postcss from 'postcss'
import tailwind from 'tailwindcss'
import {
  discordChannelDictionary,
  discordRoleDictionary,
} from '../lib/dashboard/dashboard-utils.ts/discord-config'
import { STATUS_CONFIG } from '../lib/nance/useProposalStatus'

/** Tailwind only makes the classes it finds in the files its config lists. */
describe('Classes named in lib/', () => {
  let css: string

  before(async function () {
    this.timeout(30_000)
    const config = require('../tailwind.config.js')
    const content = config.content.map((glob: string) => path.join(__dirname, '..', glob))
    const result = await postcss([tailwind({ ...config, content })]).process(
      '@tailwind utilities;',
      { from: undefined }
    )
    css = result.css
  })

  const missing = (classes: string[]) =>
    classes
      .flatMap((value) => value.split(' '))
      .filter((name) => !css.includes(`.${name.replace(/[:/[\].]/g, '\\$&')}`))

  it('have styles for every Discord role and channel color', () => {
    const colors = [discordRoleDictionary, discordChannelDictionary].flatMap((dictionary) =>
      Object.values(dictionary).map(([color]) => color)
    )
    expect(missing(colors)).to.deep.equal([])
  })

  it('have styles for every proposal status', () => {
    expect(missing(Object.values(STATUS_CONFIG).flatMap(Object.values))).to.deep.equal([])
  })

  it('have styles for custom Discord emoji', () => {
    expect(missing(['h-[1.2em]', 'w-[1.2em]', 'align-text-bottom'])).to.deep.equal([])
  })
})
