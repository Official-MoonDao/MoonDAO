/**
 * Routes that render edge to edge. `Layout` wraps every other route in a
 * `max-w-7xl` column with horizontal padding, so pages that do not appear
 * here must not add their own side padding on top of it.
 */
export const FULLSCREEN_PATHS: string[] = [
  '/launch',
  '/home',
  '/about',
  '/faq',
  '/constitution',
  '/privacy-policy',
  '/terms-of-service',
  '/project-system-docs',
  '/docs',
  '/documentation/[...slug]',
  '/news',
  '/mission/[tokenId]',
  '/marketplace',
  '/network',
  '/join',
  '/citizenship/[[...angle]]',
  '/citizen',
  '/citizen/[tokenIdOrName]',
  '/citizen/edit',
  '/citizen/settings',
  '/team',
  '/team/[tokenIdOrName]',
  '/invite/[citizen]',
  '/dude-perfect',
  '/mooney',
  '/governance',
  '/projects-overview',
  '/projects',
  '/get-mooney',
  '/lock',
  '/dashboard',
  '/deprize',
  '/deprize/[id]',
  '/deprize/arb',
  '/deprize/arb/[id]',
  '/deprize/sep',
  '/deprize/sep/[id]',
  '/deprize/how-it-works',
  '/bridge',
  '/roadmap',
  '/moonbase',
  '/moonbase/[projectId]',
  '/moonbase/mine',
  '/moonbase/base/[id]',
  '/moonbase/touchdown',
  '/touchdown',
  '/starship',
  '/rover',
]

export function isLayoutPadded(pathname: string): boolean {
  if (pathname === '/' || pathname === '/moonbase/tour') return false
  return !FULLSCREEN_PATHS.includes(pathname)
}
