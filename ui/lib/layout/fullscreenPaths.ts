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
  '/invite/[citizen]',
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
  '/proposal-template',
  '/partnerships',
  '/partnerships/[prize]',
  '/get-mooney',
  '/lock',
  '/final-reports',
  '/contributions',
  '/contributions/evaluate',
  '/contributions/[cycle]',
  '/submit',
  '/dashboard',
  '/deprize',
  '/deprize/[id]',
  '/deprize/arb',
  '/deprize/arb/[id]',
  '/deprize/sep',
  '/deprize/sep/[id]',
  '/deprize/how-it-works',
  '/bridge',
  '/townhall',
  '/resources',
  '/roadmap',
  '/partnerships/for/[token]',
  '/moonbase',
  '/moonbase/[projectId]',
  '/moonbase/mine',
  '/moonbase/base/[id]',
  '/moonbase/touchdown',
  '/404',
  '/touchdown',
  '/starship',
  '/rover',
]

/**
 * Pages whose address is a secret. No analytics loads on them, because every
 * analytics tool records the address.
 */
export function isUntrackedPath(pathname: string): boolean {
  return pathname === '/partnerships/for/[token]'
}

export function isLayoutPadded(pathname: string): boolean {
  if (pathname === '/' || pathname === '/moonbase/tour') return false
  return !FULLSCREEN_PATHS.includes(pathname)
}
