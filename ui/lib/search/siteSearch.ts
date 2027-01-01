import type { DocsSearchEntry } from '@/lib/docs/types'

/** What the search in the header looks through: these pages, and the docs. */

export type SitePage = {
  title: string
  description: string
  href: string
  keywords: string[]
}

export type SearchHit = {
  title: string
  description: string
  href: string
  isDoc: boolean
}

// prettier-ignore
export const SITE_PAGES: SitePage[] = [
  // Projects
  {
    title: 'How projects work',
    description: 'How MoonDAO chooses and pays for projects each quarter.',
    href: '/projects-overview',
    keywords: [
      'projects overview', 'project system', 'how projects work', 'project grants',
      'quarterly grants', 'what we fund',
    ],
  },
  {
    title: 'Projects',
    description: 'What MoonDAO is funding now, and what it funded before.',
    href: '/projects',
    keywords: [
      'projects', 'explore projects', 'project rewards', 'fund project', 'active projects',
      'current projects', 'project voting', 'vote project', 'project funding', 'rewards cycle',
      'distributions',
    ],
  },
  {
    title: 'Propose a project',
    description: 'Ask MoonDAO to fund your project.',
    href: '/proposals',
    keywords: [
      'propose project', 'submit proposal', 'project proposal', 'request funding', 'get funded',
      'create proposal', 'nance', 'new proposal', 'project application',
    ],
  },
  {
    title: 'Proposal template',
    description: 'What to write in each part of a project proposal.',
    href: '/proposal-template',
    keywords: [
      'proposal template', 'project template', 'novelty prior art', 'lunar bridge',
      'proposal checklist', 'how to write proposal', 'grant template',
    ],
  },
  {
    title: 'Final reports',
    description: 'Hand in the report for a finished project.',
    href: '/final-reports',
    keywords: [
      'final report', 'project report', 'submit report', 'project completion', 'deliverables',
      'project outcomes', 'close project', 'end project',
    ],
  },
  {
    title: 'Contributions',
    description: 'Submit space work you did for a share of the quarterly rewards.',
    href: '/contributions',
    keywords: [
      'contribute', 'contribution', 'retroactive rewards', 'community rewards',
      'quarterly rewards', 'submit work', 'submit contribution', 'earn usdc', 'earn rewards',
      'earn vmooney', 'impact reward',
    ],
  },
  {
    title: 'Submit your work',
    description: 'Propose a project, submit work you did, or hand in a final report.',
    href: '/submit',
    keywords: [
      'submit', 'collaborate', 'contribute page', 'how to contribute', 'participate',
      'submit proposal or contribution',
    ],
  },
  {
    title: 'Project system docs',
    description: 'How projects are funded, tracked and rewarded, in detail.',
    href: '/project-system-docs',
    keywords: [
      'project system', 'project docs', 'project documentation', 'how projects work',
      'project guide', 'project lifecycle', 'project incentives', 'project tracking',
    ],
  },

  // Voting and the token
  {
    title: 'Governance',
    description: 'How members vote on projects, budgets and rules.',
    href: '/governance',
    keywords: [
      'governance', 'govern', 'dao', 'decentralized', 'voting hub', 'treasury governance',
      'citizen governance', 'community decisions', 'how governance works', 'city hall',
    ],
  },
  {
    title: 'Proposals',
    description: 'Votes on how MoonDAO runs, open and past.',
    href: '/governance-proposals',
    keywords: [
      'proposals', 'governance proposals', 'governance vote', 'non-project proposal',
      'policy change', 'amendment', 'snapshot vote', 'offchain vote', 'governance ballot',
    ],
  },
  {
    title: 'Constitution',
    description: "MoonDAO's founding rules.",
    href: '/constitution',
    keywords: [
      'constitution', 'rules', 'laws', 'charter', 'bylaws', 'founding principles',
      'governance structure', 'how moondao works', 'operating agreement',
    ],
  },
  {
    title: 'MOONEY',
    description: "MoonDAO's voting token: how to get it, lock it and vote.",
    href: '/mooney',
    keywords: [
      'mooney', 'token', 'tokenomics', 'fixed supply', 'mooney info', 'what is mooney',
      'token details', 'multi-chain token', 'mooney overview', 'quadratic voting token',
    ],
  },
  {
    title: 'Get MOONEY',
    description: 'Swap other tokens for MOONEY.',
    href: '/get-mooney',
    keywords: [
      'get mooney', 'buy mooney', 'purchase mooney', 'acquire mooney', 'swap for mooney',
      'how to buy', 'where to buy', 'mooney token swap', 'buy token', 'get token',
    ],
  },
  {
    title: 'Lock MOONEY',
    description: 'Lock MOONEY to get voting power.',
    href: '/lock',
    keywords: [
      'lock mooney', 'locking', 'vmooney', 'voting power', 'stake', 'staking', 'escrow',
      'earn voting power', 've token', 'lock tokens', 'get vmooney',
    ],
  },
  {
    title: 'Weekly rewards',
    description: 'Hold vMOONEY and check in each week for a share of the trading fees.',
    href: '/fees',
    keywords: ['weekly rewards', 'fees', 'trading fees', 'check in', 'fee distribution', 'claim'],
  },
  {
    title: 'Bridge to Arbitrum',
    description: 'Move ETH, MOONEY or USDC from Ethereum to Arbitrum.',
    href: '/bridge',
    keywords: [
      'bridge', 'bridge mooney', 'arbitrum bridge', 'ethereum to arbitrum', 'cross chain',
      'transfer mooney', 'move tokens', 'layer 2', 'usdc bridge', 'lower fees',
    ],
  },
  {
    title: 'Treasury',
    description: 'What MoonDAO holds, and where it goes.',
    href: '/treasury',
    keywords: [
      'treasury', 'analytics', 'finances', 'funds', 'budget', 'financial health',
      'treasury holdings', 'aum', 'transaction history', 'moondao money',
    ],
  },

  // People, work and shopping
  {
    title: 'Citizens and teams',
    description: "Find people and teams in MoonDAO's network.",
    href: '/network',
    keywords: [
      'network', 'explore network', 'community', 'citizens', 'teams', 'members',
      'space acceleration network', 'san', 'discover people', 'browse members', 'directory',
    ],
  },
  {
    title: 'Map',
    description: 'Where Citizens are, on a globe.',
    href: '/network?tab=map',
    keywords: [
      'map', 'member map', 'citizen map', 'world map', 'interactive globe', 'earth map',
      'where are citizens', 'citizen locations', 'globe', 'find nearby',
    ],
  },
  {
    title: 'Join MoonDAO',
    description: 'What Citizenship gives you, and how to get it.',
    href: '/join',
    keywords: [
      'join', 'citizen', 'become citizen', 'citizenship', 'membership', 'register', 'sign up',
      'join moondao', 'how to join', 'citizen nft', 'citizen pass', 'get citizen',
    ],
  },
  {
    title: 'Create a team',
    description: 'Set up a page and a shared treasury for your team.',
    href: '/team',
    keywords: [
      'team', 'create team', 'form team', 'start team', 'organization', 'group', 'collaborate',
      'team nft', 'moondao team', 'build team',
    ],
  },
  {
    title: 'Jobs',
    description: 'Open roles with the teams and projects in our network.',
    href: '/jobs',
    keywords: [
      'jobs', 'job board', 'careers', 'employment', 'work', 'opportunities', 'hiring',
      'space jobs', 'space careers', 'find work', 'team jobs',
    ],
  },
  {
    title: 'Marketplace',
    description: 'Gear, training and services from the teams in our network.',
    href: '/marketplace',
    keywords: [
      'marketplace', 'shop', 'store', 'merchandise', 'products', 'nft listings', 'buy items',
      'sell items', 'shopping', 'goods', 'moondao merch',
    ],
  },
  {
    title: 'For organizations',
    description: 'Sponsor a prize for the technology a lunar settlement needs.',
    href: '/partnerships',
    keywords: [
      'partnerships', 'partner', 'sponsor', 'sponsorship', 'organizations', 'companies',
      'lunar prize', 'brand',
    ],
  },
  {
    title: 'Quests',
    description: 'Complete quests to earn XP.',
    href: '/quests',
    keywords: [
      'quests', 'quest', 'xp', 'experience points', 'earn xp', 'challenges', 'reputation',
      'contributor reputation',
    ],
  },

  // Missions
  {
    title: 'Launchpad',
    description: 'Crowdfund a space mission.',
    href: '/launch',
    keywords: [
      'launchpad', 'launch', 'mission', 'create mission', 'start mission', 'fundraise',
      'space venture', 'mission creator', 'launch mission', 'fund mission', 'raise capital',
      'crowdfund',
    ],
  },
  {
    title: 'Send Frank to space',
    description: 'The mission to fly Frank White, who named the Overview Effect.',
    href: '/mission/4',
    keywords: [
      'frank white', 'send frank', 'overview effect', 'overview flight', 'overview mission',
      'overview token', 'space ticket',
    ],
  },
  {
    title: 'Fly with Frank leaderboard',
    description: 'Who may fly beside Frank White, and how to back one of them.',
    href: '/mission/4?tab=leaderboard',
    keywords: [
      'leaderboard', 'fly with frank', 'overview vote', 'fly to space', 'send citizen to space',
      'astronaut vote', 'vote astronaut', 'overview token', 'overview delegation',
      'overview mission', 'space ticket', 'citizen vote space',
    ],
  },
  {
    title: 'Moon Base Zero',
    description: 'Explore a Moon base in 3D.',
    href: '/moonbase',
    keywords: ['moon base zero', 'moonbase', 'moon base', 'moon map', 'south pole', 'lunar atlas'],
  },
  {
    title: 'My Moonbase',
    description: 'Build your own base from the hardware you think will win each race to the Moon.',
    href: '/moonbase/mine',
    keywords: ['my moonbase', 'build a moonbase', 'moonbase game', 'my base'],
  },
  {
    title: 'DePrize',
    description: 'Prizes for reaching goals on the Moon, and predictions on who will.',
    href: '/deprize',
    keywords: [
      'deprize', 'prize', 'prizes', 'predict', 'predictions', 'forecast', 'race to the moon',
      'competition',
    ],
  },

  // Reading
  {
    title: 'News',
    description: 'What MoonDAO has been doing.',
    href: '/news',
    keywords: [
      'news', 'announcements', 'blog', 'articles', 'updates', 'latest news', 'recent updates',
      "what's new", 'newsletter',
    ],
  },
  {
    title: 'Town Hall',
    description: 'Our weekly live call: when it is, and past ones to watch or read.',
    href: '/townhall',
    keywords: [
      'townhall', 'town hall', 'town hall meeting', 'weekly meeting', 'community call',
      'meeting recording', 'meeting summary', 'watch meeting', 'town hall video', 'events',
    ],
  },
  {
    title: 'Roadmap',
    description: 'What MoonDAO has done, and what comes next.',
    href: '/roadmap',
    keywords: [
      'roadmap', 'milestones', 'phases', 'timeline', 'future plans', 'upcoming', 'schedule',
      'genesis phase', 'phase 0', 'what is next', 'moondao plan',
    ],
  },
  {
    title: 'Learn about MoonDAO',
    description: 'News, docs, events and the treasury in one place.',
    href: '/info',
    keywords: [
      'info', 'information center', 'information', 'news updates', 'town hall summaries',
      'treasury info', 'faq info', 'learn more',
    ],
  },
  {
    title: 'Resources',
    description: 'Data, software and communities for people working on space.',
    href: '/resources',
    keywords: [
      'resources', 'space resources', 'space data', 'nasa', 'space links', 'reference',
      'external links', 'space archives', 'research',
    ],
  },
  {
    title: 'Press',
    description: 'Facts, photos and people to talk to, for journalists.',
    href: '/press',
    keywords: [
      'press', 'press kit', 'media', 'media kit', 'press release', 'coverage', 'journalist',
      'logo', 'brand assets', 'boilerplate', 'in the news', 'interview',
    ],
  },
  {
    title: 'FAQ',
    description: 'Answers to common questions.',
    href: '/faq',
    keywords: [
      'faq', 'frequently asked questions', 'help', 'support', 'common questions', 'how to',
      'tutorial', 'guide', 'getting started', 'assistance',
    ],
  },
  {
    title: 'Documentation',
    description: 'How MoonDAO works, in full.',
    href: '/docs',
    keywords: [
      'documentation', 'docs', 'wiki', 'handbook', 'knowledge base', 'about', 'about moondao',
      'what is moondao', 'mission', 'vision', 'story', 'history', 'who is moondao',
    ],
  },
  {
    title: 'Your privacy choices',
    description: 'Choose what this site may measure.',
    href: '/privacy-choices',
    keywords: ['privacy', 'privacy choices', 'cookies', 'opt out', 'do not sell', 'tracking'],
  },
]

/** Pages to offer before anything is typed. */
export const START_PAGES = ['/network', '/projects', '/get-mooney', '/jobs', '/faq'].map(
  (href) => SITE_PAGES.find((page) => page.href === href)!
)

/** How well a phrase answers what was typed, from 0 to 1. */
export function matchScore(query: string, text: string): number {
  const typed = query.toLowerCase().trim()
  const phrase = text.toLowerCase().trim()
  if (!typed) return 0
  if (phrase === typed) return 1

  const words = phrase.split(/\s+/)
  if (phrase.includes(typed)) {
    const share = 0.9 * (typed.length / phrase.length)
    // One or two letters are a small share of any word, but they are how every search starts.
    const startsWord = words.some((word) => word.startsWith(typed)) || phrase.startsWith(typed)
    return startsWord ? Math.max(share, 0.35) : share
  }

  const typedWords = typed.split(/\s+/)
  const total = typedWords.reduce((sum, typedWord) => {
    const best = words.reduce((found, word) => {
      if (word === typedWord) return 1
      if (word.includes(typedWord)) return Math.max(found, 0.8 * (typedWord.length / word.length))
      // "citizens" finds "citizen", but "mooney" doesn't find every page about the Moon.
      if (typedWord.startsWith(word) && word.length / typedWord.length > 0.7)
        return Math.max(found, 0.6 * (word.length / typedWord.length))
      return found
    }, 0)
    return sum + best
  }, 0)
  return total / typedWords.length
}

function docScore(query: string, entry: DocsSearchEntry): number {
  const typed = query.toLowerCase().trim()
  const title = entry.title.toLowerCase()
  if (title === typed) return 1
  if (title.startsWith(typed)) return 0.9
  if (title.includes(typed)) return 0.7
  if (entry.headings.some((heading) => heading.toLowerCase().includes(typed))) return 0.5
  if (entry.description.toLowerCase().includes(typed)) return 0.4
  if (entry.body.toLowerCase().includes(typed)) return 0.28
  return 0
}

/** The best matches for what was typed, each address once. */
export function searchSite(query: string, docs: DocsSearchEntry[] = [], limit = 8): SearchHit[] {
  if (!query.trim()) return []

  const pages = SITE_PAGES.map((page) => ({
    title: page.title,
    description: page.description,
    href: page.href,
    isDoc: false,
    score: Math.max(
      ...page.keywords.map((keyword) => matchScore(query, keyword)),
      matchScore(query, page.title) * 0.95,
      matchScore(query, page.description) * 0.4
    ),
  })).filter((hit) => hit.score > 0.2)

  const entries = docs
    .map((entry) => ({
      title: entry.title,
      description: entry.description,
      href: entry.href,
      isDoc: true,
      score: docScore(query, entry),
    }))
    .filter((hit) => hit.score > 0)

  const best: SearchHit[] = []
  for (const { score, ...hit } of [...pages, ...entries].sort((a, b) => b.score - a.score)) {
    if (!best.some((found) => found.href === hit.href)) best.push(hit)
    if (best.length === limit) break
  }
  return best
}
