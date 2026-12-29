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
  '/final-reports',
  '/contributions',
  '/contributions/evaluate',
  '/contributions/[cycle]',
  '/submit',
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

export function isLayoutPadded(pathname: string): boolean {
  if (pathname === '/' || pathname === '/moonbase/tour') return false
  return !FULLSCREEN_PATHS.includes(pathname)
}
