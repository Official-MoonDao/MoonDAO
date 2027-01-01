/// <reference types="node" />
import fs from 'fs'
import path from 'path'
import { parseFrontmatter } from '../lib/docs/frontmatter'
import {
  allProducedSlugs,
  allStaticPaths,
  buildNavTree,
  getAliasTable,
  getDocPage,
  getDocStaticProps,
  listBrokenDocsHrefs,
  listUnresolvedWikilinks,
  loadCorpus,
  resetDocsCache,
} from '../lib/docs/loadDocs'
import { isTableRow, rewriteDocBody } from '../lib/docs/rewrite'
import { buildSearchIndex } from '../lib/docs/searchIndex'
import {
  DOCS_CANONICAL_ORIGIN,
  INTENTIONAL_SLUG_CHANGES,
  LEGACY_DOC_ALIASES,
  LEGACY_DOCS_HOST,
  REMOVED_DOC_REDIRECTS,
  docsHref,
  isRouteSafeSlug,
  legacyDocsHostDestination,
  removedDocRedirectForPathname,
  slugifyFilePath,
  slugifySegment,
} from '../lib/docs/slug'
import * as config from '../const/config'

const FIXTURE = path.join(__dirname, '..', 'lib', 'docs', 'fixtures', 'contentIndex.json')

function expectEqual<T>(actual: T, expected: T, label: string) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)
  }
}

describe('docs slugifier (Quartz parity)', () => {
  const cases: [string, string][] = [
    ['About/FAQ.md', 'About/FAQ'],
    ['About/Glossary/@Executive Lead.md', 'About/Glossary/@Executive-Lead'],
    ['About/Glossary/@Alien.md', 'About/Glossary/@Alien'],
    ['Reference/Glossary dynamic.md', 'Reference/Glossary-dynamic'],
    ['Reference/Bios/@name.get.md', 'Reference/Bios/@name.get'],
    [
      'Legal/Ticket to Zero-G NFT/Ticket to Zero-G NFT  Sweepstakes Rules.md',
      'Legal/Ticket-to-Zero-G-NFT/Ticket-to-Zero-G-NFT--Sweepstakes-Rules',
    ],
    [
      'Reference/Nested Docs/MoonDAOs Quarterly Rewards.md',
      'Reference/Nested-Docs/MoonDAOs-Quarterly-Rewards',
    ],
    ['index.md', 'index'],
  ]

  for (const [filePath, slug] of cases) {
    it(`slugifies ${filePath}`, () => {
      expectEqual(slugifyFilePath(filePath), slug, filePath)
    })
  }

  it('maps each space to a hyphen (double space → --)', () => {
    expectEqual(slugifySegment('Project System'), 'Project-System', 'single')
    expectEqual(slugifySegment('NFT  Sweepstakes'), 'NFT--Sweepstakes', 'double')
  })

  it('docsHref treats index as /docs', () => {
    expectEqual(docsHref('index'), '/docs', 'index')
    expectEqual(docsHref('About/FAQ'), '/docs/About/FAQ', 'faq')
    expectEqual(docsHref('About/index'), '/docs/About', 'folder index')
    expectEqual(docsHref('Legal/DePrize/index'), '/docs/Legal/DePrize', 'nested folder')
    expectEqual(docsHref('tags/index'), '/docs/tags', 'tags index')
  })
})

describe('docs breadcrumbs', () => {
  it('links folder crumbs at the parent path, not /index', () => {
    resetDocsCache()
    const page = getDocPage('About/FAQ')
    if (!page) throw new Error('FAQ missing')
    expectEqual(page.breadcrumbs[0]?.href, '/docs', 'docs crumb')
    const about = page.breadcrumbs.find((c) => c.title === 'About')
    if (!about) throw new Error('no About crumb')
    expectEqual(about.href, '/docs/About', 'about crumb')
    const last = page.breadcrumbs[page.breadcrumbs.length - 1]
    expectEqual(last?.href, '/docs/About/FAQ', 'faq crumb')
  })

  it('nests folder crumbs without a trailing /index', () => {
    resetDocsCache()
    const page = getDocPage('Legal/DePrize/DePrize-Official-Prize-Rules')
    if (!page) throw new Error('prize rules missing')
    const legal = page.breadcrumbs.find((c) => c.title === 'Legal')
    const deprize = page.breadcrumbs.find((c) => c.title === 'DePrize')
    expectEqual(legal?.href, '/docs/Legal', 'legal crumb')
    expectEqual(deprize?.href, '/docs/Legal/DePrize', 'deprize crumb')
  })
})

describe('docs frontmatter', () => {
  it('parses CRLF frontmatter like LF', () => {
    const { frontmatter, body } = parseFrontmatter(
      '---\r\ntags:\r\n  - docs/legal\r\nslug: /tts-dispute-notice\r\n---\r\n# Hello\r\n'
    )
    expectEqual(frontmatter.tags.join(','), 'docs/legal', 'tags')
    expectEqual(frontmatter.slug, '/tts-dispute-notice', 'slug')
    expectEqual(body, '# Hello\n', 'body')
  })

  it('parses scalar tags and slug overrides', () => {
    const raw = `---
tags: docs/onboarding
title: Introduction
slug: /
---
# Hello
`
    const { frontmatter, body } = parseFrontmatter(raw)
    expectEqual(frontmatter.tags.join(','), 'docs/onboarding', 'tags')
    expectEqual(frontmatter.title, 'Introduction', 'title')
    expectEqual(frontmatter.slug, '/', 'slug')
    if (!body.startsWith('# Hello')) throw new Error(`body: ${body}`)
  })

  it('splits comma-separated scalar tags', () => {
    const { frontmatter } = parseFrontmatter(`---
tags: docs/faq, docs/onboarding
---
x
`)
    expectEqual(frontmatter.tags.join('|'), 'docs/faq|docs/onboarding', 'split tags')
  })

  it('parses list aliases', () => {
    const raw = `---
aliases:
  - vMooney
  - "ve"
---
body
`
    const { frontmatter } = parseFrontmatter(raw)
    expectEqual(frontmatter.aliases.join('|'), 'vMooney|ve', 'aliases')
  })
})

describe('docs rewrite', () => {
  const resolver = {
    resolve(name: string) {
      if (name === 'FAQ') return 'About/FAQ'
      return undefined
    },
  }

  it('converts a wikilink to a /docs href', () => {
    const out = rewriteDocBody('See [[FAQ]] please', resolver)
    if (!out.includes('[FAQ](/docs/About/FAQ)')) throw new Error(out)
  })

  it('leaves an unknown wikilink as display text', () => {
    const out = rewriteDocBody('See [[Outbound SOP]]', resolver)
    if (out.includes('[[')) throw new Error(out)
    if (!out.includes('Outbound SOP')) throw new Error(out)
  })

  it('keeps note transclusions for load-time expansion', () => {
    expectEqual(rewriteDocBody('![[FAQ]]', resolver), '![[FAQ]]', 'transclude')
  })

  it('drops the href on a dangling relative .md link, keeping the label', () => {
    const out = rewriteDocBody('[Some Note](Some%20Note.md)', resolver)
    expectEqual(out, 'Some Note', 'dangling md link')
  })

  it('handles parentheses inside a link target', () => {
    // A plain [^)]+ URL pattern truncates here and leaks `.md)` as text.
    const out = rewriteDocBody('[Team (dynamic)](Team%20(dynamic).md)', resolver)
    expectEqual(out, 'Team (dynamic)', 'parenthesised dangling target')

    const resolved = rewriteDocBody('[Glossary (dynamic)](Glossary%20(dynamic).md)', {
      resolve: (n) =>
        n.trim() === 'Glossary (dynamic)' ? 'Reference/Glossary-(dynamic)' : undefined,
    })
    if (!resolved.includes('(/docs/Reference/Glossary-(dynamic))')) throw new Error(resolved)
  })

  it('resolves a relative .md link through backslash + percent escapes', () => {
    const out = rewriteDocBody('[gov](FAQ.md) and [gov2](FAQ\\%20.md)', {
      resolve: (n) => (n.trim() === 'FAQ' ? 'About/FAQ' : undefined),
    })
    if (!out.includes('[gov](/docs/About/FAQ)')) throw new Error(out)
  })

  it('repairs a docs.moondao.com link whose path was already a 404', () => {
    const out = rewriteDocBody('see https://docs.moondao.com/Constitution#24-x now', {
      resolve: (n) => (n.trim() === 'Constitution' ? 'Governance/Constitution' : undefined),
    })
    if (!out.includes('/docs/Governance/Constitution#24-x')) throw new Error(out)
  })

  it('maps the docs host root to /docs', () => {
    const out = rewriteDocBody('at https://docs.moondao.com done', resolver)
    if (!out.includes('/docs ')) throw new Error(out)
  })

  it('rewrites legacy publish.obsidian.md links, decoding + as space', () => {
    const out = rewriteDocBody(
      'see https://publish.obsidian.md/moondao/MoonDAO/docs/Legal/Website+Privacy+Policy end',
      {
        resolve: () => undefined,
        resolvePath: (p) =>
          p === 'Legal/Website Privacy Policy' ? 'Legal/Website-Privacy-Policy' : undefined,
      }
    )
    if (!out.includes('/docs/Legal/Website-Privacy-Policy')) throw new Error(out)
  })

  it('disambiguates a duplicate filename using the legacy path', () => {
    // Two "Dispute Notice.md" exist (Space and Zero-G); the path decides.
    resetDocsCache()
    const page = getDocPage('Legal/Ticket-to-Space-NFT/Ticket-to-Space-Sweepstakes-Rules')
    if (!page) throw new Error('sweepstakes rules missing')
    if (!page.body.includes('/docs/Legal/Ticket-to-Space-NFT/Dispute-Notice')) {
      throw new Error('legal cross-reference should target the Ticket to Space dispute notice')
    }
    if (page.body.includes('Ticket-to-Zero-G-NFT/Dispute-Notice')) {
      throw new Error('resolved to the wrong Dispute Notice')
    }
  })

  it('leaves no legacy docs host anywhere in the corpus', () => {
    resetDocsCache()
    const corpus = loadCorpus()
    const offenders = corpus.files
      .filter((f) => /publish\.obsidian\.md|docs\.moondao\.com/.test(f.body))
      .map((f) => f.filePath)
    if (offenders.length > 0) throw new Error(offenders.join('\n'))
  })

  it('converts an Obsidian callout to a styled block', () => {
    const out = rewriteDocBody('> [!TIP] Heads up\n> body text\n', resolver)
    if (!out.includes('docs-callout-tip')) throw new Error(out)
    if (!out.includes('body text')) throw new Error(out)
  })

  it('identifies table rows so transclusions stay inline', () => {
    if (!isTableRow('| ![[Senate]] | x |')) throw new Error('should be a table row')
    if (!isTableRow('  | indented |')) throw new Error('indented row')
    if (isTableRow('![[Senate]]')) throw new Error('standalone is not a table row')
  })
})

describe('docs transclusion rendering', () => {
  it('links rather than inlines inside the glossary table, keeping it parseable', () => {
    resetDocsCache()
    const page = getDocPage('About/Glossary')
    if (!page) throw new Error('About/Glossary missing')
    const rows = page.body.split('\n').filter((l) => l.trimStart().startsWith('|'))
    if (rows.length < 16) {
      throw new Error(`expected the table to survive, got ${rows.length} rows`)
    }
    if (page.body.includes('![[')) throw new Error('unexpanded transclusion')
    if (!page.body.includes('](/docs/About/Glossary/Senate)')) {
      throw new Error('Senate should be linked from the table')
    }
  })

  it('inlines a standalone transclusion', () => {
    resetDocsCache()
    const page = getDocPage('About/Team')
    if (!page) throw new Error('About/Team missing')
    if (page.body.includes('![[')) throw new Error('unexpanded transclusion')
  })

  it('generates the dynamic glossary table in place of the dataview block', () => {
    resetDocsCache()
    const page = getDocPage('Reference/Glossary-dynamic')
    if (!page) throw new Error('dynamic glossary missing')
    if (page.body.includes('docs-glossary-table')) throw new Error('marker left in body')
    if (!page.body.includes('/docs/About/Glossary/')) throw new Error('no glossary links')
  })
})

describe('docs link integrity', () => {
  it('has no unresolved wikilinks', () => {
    resetDocsCache()
    const unresolved = listUnresolvedWikilinks()
    if (unresolved.length > 0) {
      throw new Error(unresolved.map((u) => `${u.filePath}: [[${u.target}]]`).join('\n'))
    }
  })

  it('has no broken internal /docs hrefs', () => {
    resetDocsCache()
    const broken = listBrokenDocsHrefs()
    if (broken.length > 0) {
      throw new Error(broken.map((b) => `${b.filePath}: ${b.href}`).join('\n'))
    }
  })

  it('renders a non-empty body for every page', () => {
    resetDocsCache()
    const corpus = loadCorpus()
    const empty: string[] = []
    for (const file of corpus.files) {
      const page = getDocPage(file.slug)
      if (!page || page.body.replace(/[#*_`\s-]/g, '').length < 10) {
        empty.push(file.slug)
      }
    }
    if (empty.length > 0) throw new Error(`Empty doc pages:\n${empty.join('\n')}`)
  })

  it('serves every legacy /docs short path as a real page', () => {
    resetDocsCache()
    const produced = new Set(allProducedSlugs())
    for (const [legacy, target] of Object.entries(LEGACY_DOC_ALIASES)) {
      if (!produced.has(target)) {
        throw new Error(`legacy alias ${legacy} targets missing slug ${target}`)
      }
      const page = getDocPage(legacy)
      if (!page) throw new Error(`legacy path /docs/${legacy} does not resolve`)
      if (page.slug !== target) {
        throw new Error(`/docs/${legacy} resolved to ${page.slug}, expected ${target}`)
      }
    }
  })

  it('resolves every alias and slug override to a real page', () => {
    resetDocsCache()
    for (const row of getAliasTable()) {
      for (const alias of row.aliases) {
        if (alias.includes(' ')) continue
        const page = getDocPage(alias)
        if (!page) throw new Error(`alias ${alias} (of ${row.slug}) does not resolve`)
      }
    }
  })
})

describe('docs generated artifacts', () => {
  const INDEX = path.join(__dirname, '..', 'public', 'doc-search-index.json')
  const NAV = path.join(__dirname, '..', 'lib', 'docs', 'generated', 'navTree.json')

  it('search index matches the content (run `yarn docs:generate` if this fails)', function () {
    if (!fs.existsSync(INDEX)) {
      this.skip()
      return
    }
    resetDocsCache()
    if (JSON.stringify(buildSearchIndex()) !== fs.readFileSync(INDEX, 'utf8')) {
      throw new Error('public/doc-search-index.json is stale; run `yarn docs:generate`')
    }
  })

  it('nav tree matches the content (run `yarn docs:generate` if this fails)', function () {
    if (!fs.existsSync(NAV)) {
      this.skip()
      return
    }
    resetDocsCache()
    if (JSON.stringify(buildNavTree()) !== fs.readFileSync(NAV, 'utf8')) {
      throw new Error('lib/docs/generated/navTree.json is stale; run `yarn docs:generate`')
    }
  })

  it('does not ship the nav tree in page props', () => {
    resetDocsCache()
    const page = getDocPage('About/FAQ') as unknown as Record<string, unknown>
    if (page && 'tree' in page) {
      throw new Error('page props still carry `tree`; it belongs in the generated module')
    }
  })

  it('indexes every page with a title and href', () => {
    resetDocsCache()
    const index = buildSearchIndex()
    const corpus = loadCorpus()
    expectEqual(index.length, corpus.files.length, 'entry count')
    for (const entry of index) {
      if (!entry.title) throw new Error(`missing title: ${entry.slug}`)
      if (!entry.href.startsWith('/docs')) throw new Error(`bad href: ${entry.href}`)
    }
  })
})

describe('docs.moondao.com legacy host', () => {
  it('sends the old Quartz root and a nested page to /docs on the main site', () => {
    expectEqual(legacyDocsHostDestination('/'), `${DOCS_CANONICAL_ORIGIN}/docs`, 'root')
    expectEqual(
      legacyDocsHostDestination('/Reference/Nested-Docs/About-Pablo-Moncada'),
      `${DOCS_CANONICAL_ORIGIN}/docs/Reference/Nested-Docs/About-Pablo-Moncada`,
      'pablo'
    )
    expectEqual(
      legacyDocsHostDestination('/Reference/Nested-Docs/About-Pablo-Moncada/'),
      `${DOCS_CANONICAL_ORIGIN}/docs/Reference/Nested-Docs/About-Pablo-Moncada`,
      'trailing slash'
    )
    expectEqual(
      legacyDocsHostDestination('/Governance/Constitution', '?ref=old'),
      `${DOCS_CANONICAL_ORIGIN}/docs/Governance/Constitution?ref=old`,
      'query'
    )
  })

  it('does not prefix a path that is already under /docs', () => {
    expectEqual(legacyDocsHostDestination('/docs'), `${DOCS_CANONICAL_ORIGIN}/docs`, 'docs root')
    expectEqual(
      legacyDocsHostDestination('/docs/About/FAQ'),
      `${DOCS_CANONICAL_ORIGIN}/docs/About/FAQ`,
      'already prefixed'
    )
    expectEqual(
      legacyDocsHostDestination('/documentation/About/FAQ'),
      `${DOCS_CANONICAL_ORIGIN}/docs/About/FAQ`,
      'internal prefix'
    )
  })

  it('rewrites the two slugs Quartz published that this app renamed', () => {
    for (const [from, to] of Object.entries(INTENTIONAL_SLUG_CHANGES)) {
      expectEqual(
        legacyDocsHostDestination(`/${from}`),
        `${DOCS_CANONICAL_ORIGIN}/docs/${to}`,
        from
      )
      expectEqual(
        legacyDocsHostDestination(`/docs/${from}`),
        `${DOCS_CANONICAL_ORIGIN}/docs/${to}`,
        `prefixed ${from}`
      )
    }
    // NextRequest.pathname keeps this sequence encoded, so the lookup has to
    // decode before it can see the curly apostrophe.
    expectEqual(
      legacyDocsHostDestination('/Reference/Nested-Docs/MoonDAO%E2%80%99s-Quarterly-Rewards'),
      `${DOCS_CANONICAL_ORIGIN}/docs/Reference/Nested-Docs/MoonDAOs-Quarterly-Rewards`,
      'encoded apostrophe'
    )
  })

  it('sends removed Press URLs to /press in one hop', () => {
    expectEqual(
      legacyDocsHostDestination('/Press/Press-Kit'),
      `${DOCS_CANONICAL_ORIGIN}/press`,
      'press kit'
    )
    expectEqual(
      legacyDocsHostDestination('/Press'),
      `${DOCS_CANONICAL_ORIGIN}/press`,
      'press folder'
    )
    expectEqual(
      legacyDocsHostDestination('/tags/press'),
      `${DOCS_CANONICAL_ORIGIN}/press`,
      'press tag'
    )
    expectEqual(
      legacyDocsHostDestination('/docs/tags/media'),
      `${DOCS_CANONICAL_ORIGIN}/press`,
      'prefixed media tag'
    )
  })

  it('maps every Quartz contentIndex slug onto a page this app still serves', () => {
    if (!fs.existsSync(FIXTURE)) return
    resetDocsCache()
    const produced = new Set(allProducedSlugs())
    const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Record<string, unknown>
    const removedTargets = new Set(Object.values(REMOVED_DOC_REDIRECTS))
    const misses: string[] = []
    for (const slug of Object.keys(fixture)) {
      const destination = legacyDocsHostDestination(`/${slug}`)
      const path = new URL(destination).pathname
      if (removedTargets.has(path)) continue
      const out =
        path === '/docs' ? 'index' : path.startsWith('/docs/') ? path.slice('/docs/'.length) : ''
      if (!out || (!produced.has(out) && !produced.has(`${out}/index`))) {
        misses.push(`${slug} -> ${destination}`)
      }
    }
    if (misses.length > 0) {
      throw new Error(`Legacy docs host URLs do not land on a live page:\n${misses.join('\n')}`)
    }
  })

  it('middleware matches docs.moondao.com paths and redirects that host', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'middleware.ts'), 'utf8')
    if (!src.includes(LEGACY_DOCS_HOST)) throw new Error('middleware does not name the docs host')
    if (!src.includes('legacyDocsHostDestination')) {
      throw new Error('middleware does not redirect the docs host')
    }
    const { config } = require('../middleware') as { config: { matcher: string[] } }
    const sources = config.matcher
    if (!sources.includes('/')) throw new Error('middleware does not match /')
    // next-translate injects i18n, and Next prefixes the default locale before
    // testing matchers. Compile the same way production does.
    const { getMiddlewareMatchers } = require('next/dist/build/analysis/get-page-static-info')
    const {
      getMiddlewareRouteMatcher,
    } = require('next/dist/shared/lib/router/utils/middleware-route-matcher')
    const compiled = getMiddlewareMatchers(sources, {
      i18n: { locales: ['en'], defaultLocale: 'en' },
    })
    const matches = getMiddlewareRouteMatcher(compiled)
    const req = { headers: {} }
    const shouldMatch = [
      '/en',
      '/en/Reference/Nested-Docs/About-Pablo-Moncada',
      '/en/Governance/Constitution',
      '/en/docs/About/FAQ',
      '/en/Reference/Bios/@name.get',
      '/en/Reference/Glossary-(dynamic)',
    ]
    for (const sample of shouldMatch) {
      if (!matches(sample, req, {})) throw new Error(`matcher does not cover ${sample}`)
    }
    const shouldSkip = [
      '/en/api/health',
      '/en/_next/static/chunk.js',
      '/en/favicon.ico',
      '/en/metadata-image.png',
      '/en/sitemap.xml',
    ]
    for (const sample of shouldSkip) {
      if (matches(sample, req, {})) throw new Error(`matcher should skip ${sample}`)
    }
  })
})

describe('docs corpus vs Quartz contentIndex', () => {
  it('produces every slug Quartz published, bar two documented exceptions', function () {
    if (!fs.existsSync(FIXTURE)) {
      this.skip()
      return
    }
    resetDocsCache()
    const produced = new Set(allProducedSlugs())
    const fixture = JSON.parse(fs.readFileSync(FIXTURE, 'utf8')) as Record<string, unknown>
    const missing = Object.keys(fixture).filter(
      (k) => !produced.has(k) && !(k in INTENTIONAL_SLUG_CHANGES) && !(k in REMOVED_DOC_REDIRECTS)
    )
    if (missing.length > 0) {
      throw new Error(`Missing Quartz slugs:\n${missing.join('\n')}`)
    }
    // The exceptions must still resolve to a real page under their new slug.
    for (const replacement of Object.values(INTENTIONAL_SLUG_CHANGES)) {
      if (!produced.has(replacement)) {
        throw new Error(`replacement slug not produced: ${replacement}`)
      }
    }
  })

  it('redirects every removed doc slug instead of rendering it', async () => {
    resetDocsCache()
    const produced = new Set(allProducedSlugs())
    const prerendered = new Set(allStaticPaths().map((entry) => entry.params.slug.join('/')))
    for (const [slug, destination] of Object.entries(REMOVED_DOC_REDIRECTS)) {
      if (produced.has(slug)) throw new Error(`removed slug ${slug} is still produced`)
      // A prerendered path cannot return `redirect` from getStaticProps; the
      // production build fails with gsp-redirect-during-prerender.
      if (prerendered.has(slug)) throw new Error(`removed slug ${slug} is still prerendered`)
      const folder = slug.endsWith('/index') ? slug.slice(0, -'/index'.length) : undefined
      if (folder && prerendered.has(folder)) {
        throw new Error(`removed folder ${folder} is still prerendered`)
      }
      const result = (await getDocStaticProps(slug)) as { redirect?: { destination: string } }
      if (result.redirect?.destination !== destination) {
        throw new Error(`/docs/${slug} does not redirect to ${destination}`)
      }
      for (const prefix of ['/docs', '/documentation']) {
        const pathname = `${prefix}/${slug}`
        if (removedDocRedirectForPathname(pathname) !== destination) {
          throw new Error(`${pathname} does not redirect to ${destination}`)
        }
        if (folder && removedDocRedirectForPathname(`${prefix}/${folder}`) !== destination) {
          throw new Error(`${prefix}/${folder} does not redirect to ${destination}`)
        }
      }
    }
  })

  it('middleware matches every removed doc URL', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'middleware.ts'), 'utf8')
    const matchers = [...src.matchAll(/'([^']+)'/g)].map((match) => match[1])
    const covers = (pathname: string) =>
      matchers.some((matcher) => {
        if (matcher.endsWith('/:path*')) {
          const prefix = matcher.slice(0, -'/:path*'.length)
          return pathname.startsWith(`${prefix}/`)
        }
        return pathname === matcher
      })
    for (const slug of Object.keys(REMOVED_DOC_REDIRECTS)) {
      for (const prefix of ['/docs', '/documentation']) {
        const paths = [`${prefix}/${slug}`]
        if (slug.endsWith('/index')) paths.push(`${prefix}/${slug.slice(0, -'/index'.length)}`)
        for (const pathname of paths) {
          if (!covers(pathname)) {
            throw new Error(`middleware matcher does not cover ${pathname}`)
          }
        }
      }
    }
  })

  it('emits only route-safe slugs (ASCII, no parentheses)', () => {
    resetDocsCache()
    const unsafe = allProducedSlugs().filter((s) => !isRouteSafeSlug(s))
    if (unsafe.length > 0) {
      throw new Error(`Route-unsafe slugs would break the Vercel deploy:\n${unsafe.join('\n')}`)
    }
  })

  it('emits no route-unsafe content filenames either', () => {
    resetDocsCache()
    const corpus = loadCorpus()
    const unsafe = corpus.files.map((f) => f.filePath).filter((p) => /[^A-Za-z0-9._@\- /]/.test(p))
    if (unsafe.length > 0) {
      throw new Error(`Rename these files (see sanitizeVaultPath):\n${unsafe.join('\n')}`)
    }
  })

  it('loads the imported markdown files', () => {
    resetDocsCache()
    const corpus = loadCorpus()
    if (corpus.files.length < 70) {
      throw new Error(`expected >= 70 files, got ${corpus.files.length}`)
    }
    if (!corpus.bySlug.has('About/FAQ')) throw new Error('missing About/FAQ')
    if (!corpus.bySlug.has('Governance/Constitution')) throw new Error('missing Constitution')
    if (!corpus.bySlug.has('index')) throw new Error('missing index')
  })
})

describe('docs contract addresses', () => {
  const PAGE = path.join(__dirname, '..', 'content', 'docs', 'About', 'Contracts.md')
  const NETWORK_KEYS: Record<string, string> = {
    Ethereum: 'ethereum',
    Arbitrum: 'arbitrum',
    Base: 'base',
    Polygon: 'polygon',
    Sepolia: 'sepolia',
    'Arbitrum Sepolia': 'arbitrum-sepolia',
  }
  const SOURCES: Record<string, Record<string, string>> = {
    'MOONEY Token': config.MOONEY_ADDRESSES,
    'vMOONEY Token': config.VMOONEY_ADDRESSES,
    Citizen: config.CITIZEN_ADDRESSES,
    'Citizen Table': config.CITIZEN_TABLE_ADDRESSES,
    'Citizen Whitelist': config.CITIZEN_WHITELIST_ADDRESSES,
    'Citizen Discountlist': config.CITIZEN_DISCOUNTLIST_ADDRESSES,
    'Citizen Row Controller': config.CITIZEN_ROW_CONTROLLER_ADDRESSES,
    'Citizen Checkout': config.CITIZEN_CHECKOUT_ADDRESSES,
    'Citizen Checkout V2': config.CITIZEN_CHECKOUT_V2_ADDRESSES,
    'Citizen Checkout V3': config.CITIZEN_CHECKOUT_V3_ADDRESSES,
    'Citizen Cross-Chain Mint': config.CITIZEN_CROSS_CHAIN_MINT_ADDRESSES,
    'Citizen Cross-Chain Receiver': config.CITIZEN_CROSS_CHAIN_RECEIVER_ADDRESSES,
    Team: config.TEAM_ADDRESSES,
    'Team Creator': config.TEAM_CREATOR_ADDRESSES,
    'Team Table': config.TEAM_TABLE_ADDRESSES,
    'Team Whitelist': config.TEAM_WHITELIST_ADDRESSES,
    'Team Discountlist': config.TEAM_DISCOUNTLIST_ADDRESSES,
    Project: config.PROJECT_ADDRESSES,
    'Project Creator': config.PROJECT_CREATOR_ADDRESSES,
    'Project Table': config.PROJECT_TABLE_ADDRESSES,
    'Proposals Table': config.PROPOSALS_ADDRESSES,
    'Non-Project Proposals Table': config.NON_PROJECT_PROPOSAL_ADDRESSES,
    'Votes Table': config.VOTES_TABLE_ADDRESSES,
    Contributions: config.CONTRIBUTIONS_ADDRESSES,
    'Mission Creator': config.MISSION_CREATOR_ADDRESSES,
    'Mission Table': config.MISSION_TABLE_ADDRESSES,
    'DePrize Registry': config.DEPRIZE_REGISTRY_ADDRESSES,
    'DePrize Mint': config.DEPRIZE_MINT_ADDRESSES,
    'DePrize Redeem': config.DEPRIZE_REDEEM_ADDRESSES,
    'DePrize Fee Router': config.DEPRIZE_FEE_ROUTER_ADDRESSES,
    'Forecasts Table': config.FORECASTS_TABLE_ADDRESSES,
    'LMSR with TWAP Factory': config.LMSR_WITH_TWAP_FACTORY_ADDRESSES,
    'Competitor Table': config.COMPETITOR_TABLE_ADDRESSES,
    'LMSR with TWAP': config.LMSR_WITH_TWAP_ADDRESSES,
    'Conditional Token': config.CONDITIONAL_TOKEN_ADDRESSES,
    'Collateral Token': config.COLLATERAL_TOKEN_ADDRESSES,
    'Jobs Table': config.JOBS_TABLE_ADDRESSES,
    'Marketplace Table': config.MARKETPLACE_TABLE_ADDRESSES,
    'Distribution Table': config.DISTRIBUTION_TABLE_ADDRESSES,
    'Voting Escrow Depositor': config.VOTING_ESCROW_DEPOSITOR_ADDRESSES,
  }

  it('match const/config.ts (update About/Contracts.md if this fails)', () => {
    const problems: string[] = []
    const documented = new Set<string>()
    let networks: string[] = []

    for (const line of fs.readFileSync(PAGE, 'utf8').split('\n')) {
      if (!line.startsWith('|') || line.startsWith('| -')) continue
      const [label, ...cells] = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim().replace(/`/g, ''))
      if (label === 'Contract') {
        networks = cells
        continue
      }

      const source = SOURCES[label]
      if (!source) {
        problems.push(`${label}: add its config map to SOURCES`)
        continue
      }
      documented.add(label)

      networks.forEach((network, i) => {
        const key = NETWORK_KEYS[network]
        if (!key) {
          problems.push(`${label}: unknown network column "${network}"`)
          return
        }
        const expected = source[key] || '-'
        if ((cells[i] || '-').toLowerCase() !== expected.toLowerCase()) {
          problems.push(`${label} on ${network}: page has ${cells[i]}, config has ${expected}`)
        }
      })
    }

    for (const label of Object.keys(SOURCES)) {
      if (!documented.has(label)) problems.push(`${label}: missing from the page`)
    }
    if (problems.length > 0) throw new Error(`\n${problems.join('\n')}`)
  })
})
