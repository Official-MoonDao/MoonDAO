import assert from 'assert'
import { searchFeed } from '../lib/updates/searchFeed'
import type { UpdateMeta } from '../lib/updates/types'

const entry = (slug: string, rest: Partial<UpdateMeta>) =>
  ({
    slug,
    title: '',
    description: '',
    category: 'Update',
    author: 'MoonDAO',
    tags: [],
    ...rest,
  } as unknown as UpdateMeta)

const entries = [
  entry('rover', { title: 'First Tracks: the rover race', tags: ['deprize'] }),
  entry('frank', { title: 'Frank’s café talk', source: 'newsletter', category: 'Newsletter' }),
]
const slugs = (...args: [Parameters<typeof searchFeed>[1], string]) =>
  searchFeed(entries, ...args).map(({ slug }) => slug)

describe('news search', () => {
  it('splits posts from newsletters', () => {
    assert.deepEqual(slugs('all', ''), ['rover', 'frank'])
    assert.deepEqual(slugs('posts', ''), ['rover'])
    assert.deepEqual(slugs('newsletters', ' '), ['frank'])
  })

  it('needs every word, in any order, whatever the accents and quotes', () => {
    assert.deepEqual(slugs('all', 'race tracks'), ['rover'])
    assert.deepEqual(slugs('all', "frank's cafe"), ['frank'])
    assert.deepEqual(slugs('all', 'rover cafe'), [])
    assert.deepEqual(slugs('newsletters', 'rover'), [])
  })
})
