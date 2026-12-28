import { XMarkIcon } from '@heroicons/react/24/outline';
import { useRouter } from 'next/router';
import { useState, useEffect, useMemo, useRef } from 'react';
import { planForJoinHref, trackJoinCtaClick } from '@/lib/analytics/ga4';


// Search mappings for intelligent routing
const searchMappings = [
  // ── Governance ────────────────────────────────────────────────────────────
  {
    keywords: [
      'governance', 'govern', 'dao', 'decentralized', 'voting hub', 'treasury governance',
      'citizen governance', 'community decisions', 'how governance works', 'city hall',
    ],
    title: 'Governance',
    description: "MoonDAO's governance hub — project proposals, governance votes, constitution and more",
    link: '/governance',
    category: 'Governance',
  },
  {
    keywords: [
      'constitution', 'rules', 'laws', 'charter', 'bylaws', 'founding principles',
      'governance structure', 'how moondao works', 'operating agreement',
    ],
    title: 'Constitution',
    description: "Read MoonDAO's Constitution — our founding principles and governance rules",
    link: '/constitution',
    category: 'Governance',
  },
  {
    keywords: [
      'governance proposals', 'governance vote', 'non-project proposal', 'policy change',
      'amendment', 'snapshot vote', 'offchain vote', 'governance ballot',
    ],
    title: 'Governance Proposals',
    description: 'Vote on non-project governance proposals — amendments, policy changes, and more',
    link: '/governance-proposals',
    category: 'Governance',
  },
  {
    keywords: [
      'propose project', 'submit proposal', 'project proposal', 'request funding',
      'get funded', 'create proposal', 'nance', 'new proposal', 'project application',
    ],
    title: 'Propose a Project',
    description: 'Submit a proposal to receive financing or permissions from the MoonDAO community',
    link: '/proposals',
    category: 'Governance',
  },
  {
    keywords: [
      'proposal template', 'project template', 'novelty prior art', 'lunar bridge',
      'proposal checklist', 'how to write proposal', 'grant template',
    ],
    title: 'Project Proposal Template',
    description: 'Canonical markdown template with novelty, lunar bridge, budget classes, and checklist',
    link: '/proposal-template',
    category: 'Governance',
  },
  {
    keywords: [
      'projects overview', 'project system', 'how projects work', 'project grants',
      'quarterly grants', 'what we fund',
    ],
    title: 'Project System Overview',
    description: 'How MoonDAO funds projects, max budget, what we fund, and how to submit',
    link: '/projects-overview',
    category: 'Governance',
  },
  {
    keywords: [
      'projects', 'project rewards', 'fund project', 'active projects', 'current projects',
      'project voting', 'vote project', 'project funding', 'rewards cycle', 'distributions',
    ],
    title: 'Project Rewards',
    description: 'Browse active and past projects — vote on funding distributions each quarter',
    link: '/projects',
    category: 'Governance',
  },

  // ── Token & Economy ───────────────────────────────────────────────────────
  {
    keywords: [
      'get mooney', 'buy mooney', 'purchase mooney', 'acquire mooney', 'swap for mooney',
      'how to buy', 'where to buy', 'mooney token swap', 'buy token', 'get token',
    ],
    title: 'Get $MOONEY',
    description: 'Swap for MOONEY tokens — available on Ethereum, Arbitrum, Polygon and Base',
    link: '/get-mooney',
    category: 'Token',
  },
  {
    keywords: [
      'mooney', 'token', 'tokenomics', 'fixed supply', 'mooney info', 'what is mooney',
      'token details', 'multi-chain token', 'mooney overview', 'quadratic voting token',
    ],
    title: 'MOONEY Token',
    description: 'Learn about MOONEY — fixed supply of 2.53B, quadratic voting, multi-chain',
    link: '/mooney',
    category: 'Token',
  },
  {
    keywords: [
      'lock mooney', 'locking', 'vmooney', 'voting power', 'stake', 'staking', 'escrow',
      'earn voting power', 've token', 'lock tokens', 'get vmooney',
    ],
    title: 'Lock $MOONEY',
    description: 'Lock MOONEY to earn vMOONEY voting power for governance participation',
    link: '/lock',
    category: 'Token',
  },
  {
    keywords: [
      'bridge', 'bridge mooney', 'arbitrum bridge', 'ethereum to arbitrum', 'cross chain',
      'transfer mooney', 'move tokens', 'layer 2', 'faster transactions', 'lower fees',
    ],
    title: 'Bridge MOONEY',
    description: 'Bridge MOONEY from Ethereum mainnet to Arbitrum for faster, cheaper transactions',
    link: '/bridge',
    category: 'Token',
  },

  // ── Network & Community ───────────────────────────────────────────────────
  {
    keywords: [
      'network', 'explore network', 'community', 'citizens', 'teams', 'members',
      'space acceleration network', 'san', 'discover people', 'browse members', 'directory',
    ],
    title: 'Network Directory',
    description: 'Discover citizens and teams building the future of space exploration',
    link: '/network',
    category: 'Network',
  },
  {
    keywords: [
      'join', 'become citizen', 'citizenship', 'membership', 'register', 'sign up',
      'join moondao', 'how to join', 'citizen nft', 'citizen pass', 'get citizen',
    ],
    title: 'Join MoonDAO',
    description: 'Become a Citizen of the Space Acceleration Network',
    link: '/join',
    category: 'Network',
  },
  {
    keywords: [
      'team', 'create team', 'form team', 'start team', 'organization', 'group',
      'collaborate', 'team nft', 'moondao team', 'build team',
    ],
    title: 'Create a Team',
    description: 'Form a team to collaborate on space projects within MoonDAO',
    link: '/team',
    category: 'Network',
  },
  {
    keywords: [
      'map', 'member map', 'citizen map', 'world map', 'interactive globe', 'earth map',
      'moon map', 'where are citizens', 'citizen locations', 'globe', 'find nearby',
    ],
    title: 'Network Map',
    description: 'Interactive globe showing where citizens in the Space Acceleration Network are located',
    link: '/network?tab=map',
    category: 'Network',
  },

  // ── Launchpad & Missions ──────────────────────────────────────────────────
  {
    keywords: [
      'launchpad', 'launch', 'mission', 'create mission', 'start mission', 'fundraise',
      'space venture', 'mission creator', 'launch mission', 'fund mission', 'raise capital',
    ],
    title: 'Launchpad',
    description: 'Launch a space mission or venture and raise funding from the MoonDAO community',
    link: '/launch',
    category: 'Launchpad',
  },
  {
    keywords: [
      'overview vote', 'frank white', 'fly to space', 'send citizen to space', 'astronaut vote',
      'overview token', 'overview delegation', 'space ticket', 'vote astronaut', 'overview mission',
      'leaderboard', 'citizen vote space',
    ],
    title: 'Fly with Frank Leaderboard',
    description: 'View standings and back a citizen to fly to space alongside Frank White using $OVERVIEW',
    link: '/frank?tab=leaderboard',
    category: 'Launchpad',
  },

  // ── Contribute & Earn ─────────────────────────────────────────────────────
  {
    keywords: [
      'contribute', 'contribution', 'retroactive rewards', 'community rewards', 'quarterly rewards',
      'submit work', 'submit contribution', 'earn usdc', 'earn rewards', 'earn vmooney', 'impact reward',
    ],
    title: 'Submit Contribution',
    description: 'Submit independent space work for quarterly rewards, and evaluate what other Citizens submitted',
    link: '/contributions',
    category: 'Contribute',
  },
  {
    keywords: [
      'submit', 'collaborate', 'contribute page', 'how to contribute', 'participate',
      'submit proposal or contribution',
    ],
    title: 'Collaborate & Contribute',
    description: 'Submit project proposals or contribution reports — two ways to work with MoonDAO',
    link: '/submit',
    category: 'Contribute',
  },
  {
    keywords: [
      'final report', 'project report', 'submit report', 'project completion', 'deliverables',
      'project outcomes', 'close project', 'end project',
    ],
    title: 'Submit Project Report',
    description: 'Submit a final report for your completed project — outcomes and deliverables',
    link: '/final-reports',
    category: 'Contribute',
  },
  {
    keywords: [
      'quests', 'quest', 'xp', 'experience points', 'earn xp', 'missions tasks', 'challenges',
      'reputation', 'contributor reputation', 'multiplanetary',
    ],
    title: 'Quests',
    description: 'Complete quests to earn XP and build your reputation in the Space Acceleration Network',
    link: '/quests',
    category: 'Contribute',
  },
  {
    keywords: [
      'jobs', 'job board', 'careers', 'employment', 'work', 'opportunities', 'hiring',
      'space jobs', 'space careers', 'find work', 'team jobs',
    ],
    title: 'Jobs Board',
    description: 'Find job opportunities with teams building the future of space exploration',
    link: '/jobs',
    category: 'Contribute',
  },

  // ── Learn & Info ──────────────────────────────────────────────────────────
  {
    keywords: [
      'info', 'information center', 'information', 'news updates', 'town hall summaries',
      'treasury info', 'faq info', 'learn more',
    ],
    title: 'Information Center',
    description: 'MoonDAO information hub — news, town halls, treasury and FAQs all in one place',
    link: '/info',
    category: 'Learn',
  },
  {
    keywords: [
      'townhall', 'town hall', 'town hall meeting', 'weekly meeting', 'community call',
      'meeting recording', 'meeting summary', 'watch meeting', 'town hall video',
    ],
    title: 'Town Hall Summaries',
    description: 'Watch recordings and read AI summaries of MoonDAO weekly town hall meetings',
    link: '/townhall',
    category: 'Learn',
  },
  {
    keywords: [
      'roadmap', 'milestones', 'phases', 'timeline', 'future plans', 'upcoming', 'schedule',
      'genesis phase', 'phase 0', 'what is next', 'moondao plan',
    ],
    title: 'Roadmap',
    description: "See what MoonDAO has done, what comes next and who builds the Moon base",
    link: '/roadmap',
    category: 'Learn',
  },
  {
    keywords: [
      'resources', 'space resources', 'space data', 'nasa', 'space links', 'reference',
      'documentation', 'external links', 'space archives', 'research',
    ],
    title: 'Resources',
    description: 'Curated space research resources — NASA data, archives and external tools',
    link: '/resources',
    category: 'Learn',
  },
  {
    keywords: [
      'news', 'announcements', 'blog', 'articles', 'updates', 'latest news',
      'recent updates', "what's new",
    ],
    title: 'News',
    description: 'Stay updated with the latest MoonDAO news and announcements',
    link: '/news',
    category: 'Learn',
  },
  {
    keywords: [
      'press', 'press kit', 'media', 'media kit', 'press release', 'coverage',
      'journalist', 'logo', 'brand assets', 'boilerplate', 'in the news', 'interview',
    ],
    title: 'Press',
    description: 'Press releases, media coverage and downloadable press kit assets',
    link: '/press',
    category: 'Learn',
  },
  {
    keywords: [
      'treasury', 'analytics', 'finances', 'funds', 'budget', 'financial health',
      'treasury holdings', 'aum', 'transaction history', 'moondao money',
    ],
    title: 'Treasury',
    description: 'Transparent analytics on treasury holdings, transaction history and financial health',
    link: '/treasury',
    category: 'Learn',
  },
  {
    keywords: [
      'faq', 'frequently asked questions', 'help', 'support', 'common questions',
      'how to', 'tutorial', 'guide', 'getting started', 'assistance',
    ],
    title: 'FAQ',
    description: 'Answers to frequently asked questions about MoonDAO',
    link: '/faq',
    category: 'Learn',
  },
  {
    keywords: [
      'documentation', 'docs', 'wiki', 'handbook', 'knowledge base', 'obsidian',
      'quartz', 'native docs', 'about', 'about moondao', 'what is moondao',
      'mission', 'vision', 'story', 'history', 'who is moondao',
    ],
    title: 'Documentation',
    description: 'MoonDAO documentation — governance, legal, onboarding, and reference',
    link: '/docs',
    category: 'Learn',
  },
  {
    keywords: [
      'project system', 'project docs', 'project documentation', 'how projects work',
      'project guide', 'project lifecycle', 'project incentives', 'project tracking',
    ],
    title: 'Project System Docs',
    description: 'Learn how the MoonDAO project funding, tracking and incentive system works',
    link: '/project-system-docs',
    category: 'Learn',
  },

  // ── Marketplace ───────────────────────────────────────────────────────────
  {
    keywords: [
      'marketplace', 'shop', 'store', 'merchandise', 'products', 'nft listings',
      'buy items', 'sell items', 'shopping', 'goods', 'moondao merch',
    ],
    title: 'Marketplace',
    description: 'Buy and sell MoonDAO merchandise and NFT listings',
    link: '/marketplace',
    category: 'Shop',
  },
]

// Enhanced fuzzy matching function
function fuzzyMatch(query: string, text: string): number {
  const queryLower = query.toLowerCase().trim()
  const textLower = text.toLowerCase().trim()
  
  // Exact match gets highest score
  if (textLower === queryLower) return 1.0
  if (textLower.includes(queryLower)) {
    return 0.9 * (queryLower.length / textLower.length)
  }
  
  // Check for phrase matches (multiple words in sequence)
  const queryWords = queryLower.split(/\s+/)
  const textWords = textLower.split(/\s+/)
  
  // Look for consecutive word matches
  if (queryWords.length > 1) {
    for (let i = 0; i <= textWords.length - queryWords.length; i++) {
      const textSlice = textWords.slice(i, i + queryWords.length).join(' ')
      if (textSlice === queryLower) {
        return 0.8
      }
      if (textSlice.includes(queryLower)) {
        return 0.7
      }
    }
  }
  
  // Check for partial word matches with better scoring
  let matches = 0
  let totalWords = queryWords.length
  
  for (const queryWord of queryWords) {
    let bestMatch = 0
    for (const textWord of textWords) {
      if (textWord === queryWord) {
        bestMatch = 1.0
        break
      } else if (textWord.includes(queryWord)) {
        bestMatch = Math.max(bestMatch, 0.8 * (queryWord.length / textWord.length))
      } else if (queryWord.includes(textWord) && textWord.length > 2) {
        bestMatch = Math.max(bestMatch, 0.6 * (textWord.length / queryWord.length))
      }
    }
    matches += bestMatch
  }
  
  return matches / totalWords
}

type DocsSearchHit = {
  title: string
  slug: string
  href: string
  description: string
  headings: string[]
  body: string
  category: string
}

function scoreDocsEntry(query: string, entry: DocsSearchHit): number {
  const q = query.toLowerCase()
  const title = entry.title.toLowerCase()
  if (title === q) return 1
  if (title.startsWith(q)) return 0.9
  if (title.includes(q)) return 0.7
  if (entry.headings.some((heading) => heading.toLowerCase().includes(q))) return 0.5
  if (entry.description.toLowerCase().includes(q)) return 0.4
  if (entry.body.toLowerCase().includes(q)) return 0.28
  return 0
}

// Enhanced search function
function searchMappingsFunction(query: string, docsIndex: DocsSearchHit[] = []) {
  if (!query.trim()) return []

  const results = searchMappings
    .map((mapping) => {
      const keywordScore = Math.max(
        ...mapping.keywords.map((keyword) => fuzzyMatch(query, keyword))
      )
      const titleScore = fuzzyMatch(query, mapping.title) * 0.9
      const descriptionScore = fuzzyMatch(query, mapping.description) * 0.4

      const totalScore = Math.max(keywordScore, titleScore, descriptionScore)

      return { ...mapping, score: totalScore }
    })
    .filter((result) => result.score > 0.2)

  const docsHits = docsIndex
    .map((entry) => ({
      title: entry.title,
      description: entry.description,
      link: entry.href,
      category: 'Docs',
      score: scoreDocsEntry(query, entry),
    }))
    .filter((result) => result.score > 0.27)

  // A destination can be in both the static shortcuts and the docs index.
  // Keep its best match so each keyboard selection has exactly one row.
  const ranked = [...results, ...docsHits].sort((a, b) => b.score - a.score)
  const unique: typeof ranked = []
  for (const hit of ranked) {
    if (!unique.some((item) => item.link === hit.link)) unique.push(hit)
    if (unique.length === 8) break
  }
  return unique
}

export default function GlobalSearch({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [selectedLink, setSelectedLink] = useState<string | null>(null)
  const [docsIndex, setDocsIndex] = useState<DocsSearchHit[]>([])
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const results = useMemo(
    () => (query.trim() ? searchMappingsFunction(query, docsIndex) : []),
    [query, docsIndex]
  )
  // The documentation index can arrive after keyboard navigation has begun.
  const selectedIndex = results.findIndex((result) => result.link === selectedLink)

  useEffect(() => {
    inputRef.current?.focus()
    let cancelled = false
    fetch('/doc-search-index.json')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) setDocsIndex(data)
      })
      .catch(() => {
        if (!cancelled) setDocsIndex([])
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    resultsRef.current?.children[selectedIndex]?.scrollIntoView({ block: 'nearest' })
  }, [selectedIndex])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!results.length) return

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        if (selectedIndex < results.length - 1) setSelectedLink(results[selectedIndex + 1].link)
        break
      case 'ArrowUp':
        e.preventDefault()
        setSelectedLink(results[selectedIndex - 1]?.link ?? null)
        break
      case 'Enter':
        e.preventDefault()
        // Never substitute the first result if the chosen one fell out of the top eight.
        if (selectedLink === null) handleResultClick(results[0])
        else if (selectedIndex >= 0) handleResultClick(results[selectedIndex])
        break
    }
  }

  const handleResultClick = (result: (typeof results)[number]) => {
    const joinPlan = planForJoinHref(typeof result.link === 'string' ? result.link : '')
    if (joinPlan) trackJoinCtaClick({ cta_location: 'search', plan: joinPlan })
    onClose()
    // Docs live at /docs/* via a rewrite onto /documentation/[...slug], so the
    // client router has no matching route and router.push would fall back to a
    // full load anyway. Navigate directly. See components/docs/DocsLink.tsx.
    if (typeof result.link === 'string' && result.link.startsWith('/docs')) {
      window.location.assign(result.link)
      return
    }
    router.push(result.link)
  }

  return (
    <div className="absolute right-2 top-full z-50 mt-2 w-[min(20rem,calc(100vw-1rem))] sm:right-4">
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none z-10">
          <svg
            className="h-4 w-4 text-white/50"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
            />
          </svg>
        </div>
        <input
          ref={inputRef}
          type="text"
          aria-label="Search MoonDAO"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setSelectedLink(null)
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search MoonDAO..."
          className="w-full pl-10 pr-12 py-2.5 bg-gradient-to-br from-dark-cool to-darkest-cool backdrop-blur-md border border-white/10 rounded-xl text-base sm:text-sm text-white placeholder-white/40 focus:outline-none focus:border-light-cool/40 focus:ring-1 focus:ring-light-cool/20 transition-all"
        />
        <div className="absolute inset-y-0 right-0 flex items-center">
          <button
            type="button"
            aria-label="Close search"
            onClick={onClose}
            className="grid h-11 w-11 place-items-center text-white/70 hover:text-white transition-colors"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {results.length > 0 && (
        <div
          ref={resultsRef}
          className="absolute top-full mt-2 max-h-[calc(100dvh-9rem)] w-full overflow-y-auto overscroll-contain bg-gradient-to-b from-dark-cool to-darkest-cool backdrop-blur-xl border border-white/10 rounded-xl shadow-2xl"
        >
          {results.map((result, index) => (
            <button
              key={`${result.link}-${index}`}
              onClick={() => handleResultClick(result)}
              className={`w-full px-4 py-3 text-left transition-all border-b border-white/5 last:border-b-0 group ${
                index === selectedIndex ? 'bg-white/5' : 'hover:bg-white/5'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-0.5">
                    <span
                      className={`text-sm font-medium truncate transition-colors ${
                        index === selectedIndex
                          ? 'text-light-cool'
                          : 'text-white group-hover:text-light-cool'
                      }`}
                    >
                      {result.title}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 bg-white/5 text-white/50 rounded shrink-0 uppercase tracking-wide font-medium">
                      {result.category}
                    </span>
                  </div>
                  <p className="text-xs text-white/40 line-clamp-1">{result.description}</p>
                </div>
                <svg
                  className={`h-4 w-4 shrink-0 mt-0.5 transition-all ${
                    index === selectedIndex
                      ? 'text-light-cool/60 translate-x-0'
                      : 'text-white/20 -translate-x-1 opacity-0 group-hover:translate-x-0 group-hover:opacity-100'
                  }`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}