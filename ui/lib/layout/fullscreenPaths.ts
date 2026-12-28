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
  '/citizen/edit',
  '/citizen/settings',
  '/team',
  '/invite/[citizen]',
  '/partnerships/for/[token]',
  '/dude-perfect',
  '/mooney',
  '/governance',
  '/projects-overview',
  '/get-mooney',
  '/lock',
  '/dashboard',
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
