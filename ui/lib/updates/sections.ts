/**
 * A post's title is the page's only `h1`. Most posts write their sections with `##`; an older one
 * uses `#`, and there every heading has to move down a level.
 */
export function startsAtTopLevel(body: string): boolean {
  return /^# /m.test(body)
}

/** How many sections the post has, whichever way it writes them. */
export function countSections(body: string): number {
  return (body.match(startsAtTopLevel(body) ? /^# /gm : /^## /gm) || []).length
}
