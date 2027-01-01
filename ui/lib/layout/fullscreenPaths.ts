/**
 * Routes that render edge to edge. `Layout` wraps every other route in a
 * `max-w-7xl` column with horizontal padding, so pages that do not appear
 * here must not add their own side padding on top of it.
 */
export const FULLSCREEN_PATHS: string[] = [
  '/marketplace/[id]',
  '/launch',
  '/home',
  '/governance-proposals',
  '/about',
  '/faq',
  '/constitution',
  '/privacy-policy',
  '/terms-of-service',
  '/project-system-docs',
  '/docs',
  '/documentation/[...slug]',
  '/news',
  '/updates',
  '/updates/[slug]',
  '/press',
  '/mission/[tokenId]',
  '/project/[tokenId]',
  '/marketplace',
  '/jobs',
  '/jobs/[id]',
  '/network',
  '/join',
  '/citizenship/[[...angle]]',
  '/citizen',
  '/citizen/[tokenIdOrName]',
  '/citizen/edit',
  '/citizen/settings',
  '/privacy-choices',
  '/team',
  '/team/[tokenIdOrName]',
  '/invite',
  '/invite/[citizen]',
  '/renew/[type]/[id]',
  '/dude-perfect',
  '/mooney',
  '/governance',
  '/treasury',
  '/projects-overview',
  '/projects/audit',
  '/projects/retro-audit',
  '/projects/thank-you',
  '/projects',
  '/proposals',
  '/proposal/[proposal]',
  '/elections/[slug]',
  '/overview-path-vote',
  '/proposal-template',
  '/partnerships',
  '/partnerships/[prize]',
  '/get-mooney',
  '/lock',
  '/fees',
  '/admin',
  '/admin/analytics',
  '/admin/citizen-invites',
  '/admin/financial-overview',
  '/admin/renewals',
  '/admin/sponsors',
  '/final-reports',
  '/contributions',
  '/contributions/evaluate',
  '/contributions/[cycle]',
  '/submit',
  '/dashboard',
  '/quests',
  '/deprize',
  '/deprize/[id]',
  '/deprize/arb',
  '/deprize/arb/[id]',
  '/deprize/sep',
  '/deprize/sep/[id]',
  '/deprize/how-it-works',
  '/deprize-play',
  '/bridge',
  '/townhall',
  '/resources',
  '/info',
  '/this-week',
  '/join-us',
  '/linktree',
  '/roadmap',
  '/partnerships/for/[token]',
  '/moonbase',
  '/moonbase/[projectId]',
  '/moonbase/leaderboard',
  '/moonbase/mine',
  '/moonbase/base/[id]',
  '/moonbase/touchdown',
  '/404',
  '/gate',
  '/thank-you',
  '/almost-there',
  '/coming-soon',
  '/touchdown',
  '/starship',
  '/rover',
]

/**
 * True when the address holds a secret, such as the token of a pitch page.
 * Matches anywhere in the path and in any letter case, because a locale prefix
 * or a mistyped link still shows the token.
 */
export function isUntrackedAddress(address: string): boolean {
  return /\/partnerships\/for\//i.test(address.split(/[?#]/)[0])
}

/**
 * Pages whose address is a secret. No analytics loads on them, because every
 * analytics tool records the address. The address counts as well as the route:
 * an error renders /_error and a mangled link renders /404, both with the
 * secret still in the address bar.
 */
export function isUntrackedPath(pathname: string, asPath = ''): boolean {
  return isUntrackedAddress(pathname) || isUntrackedAddress(asPath)
}

export function isLayoutPadded(pathname: string): boolean {
  if (pathname === '/' || pathname === '/moonbase/tour') return false
  return !FULLSCREEN_PATHS.includes(pathname)
}
