# The look, and the parts that already exist

Paths are under `ui/`. These files change often, so open the one you are about to
use and trust it over this page.

## Contents
- Where the style lives
- Shared parts
- Layout
- Artwork and pictures
- Words and numbers
- Motion and touch

## Where the style lives

`components/home/citizen/CitizenHome.module.css` holds the design tokens in `.root`:
night blue background, `--sun` for the one warm accent, `--muted` and `--faint` for
quieter text, plus easing, gutter and page width. Bricolage Grotesque sets headings
and Instrument Sans everything else. It also has the type classes (`display`,
`heading`, `title`, `lead`, `body`) and `wrap`, `button`, `ghost`, `link`, `print`.

Put `.root` on the page's outer element and use the tokens. Avoid new hex values.
Something rendered in a portal, such as a pop-up, sits outside `.root` and needs the
class itself. Pages not yet moved over use Tailwind on black or dark blue panels,
often with purple gradients. That is the old look to replace, not to extend.

## Shared parts

| Need | Use |
|---|---|
| Header, artwork and frame for a list page | `components/directory/DirectoryShell` |
| Tabs or a two-way switch | `components/directory/Segmented` |
| Search, sort or filter, paging | `DirectorySearch`, `DirectorySelect`, `DirectoryPages` |
| Nothing found or failed to load, with a way out | `DirectoryEmpty` |
| Picture that falls back to an initial | `DirectoryImage` |
| Rows of links, each with a note | `components/directory/LinkList` |
| Main button | `components/home/citizen/CitizenButton` |
| Pop-up | `components/layout/SiteDialog` |
| Small animated example of a step | `components/explainer/scene`, showing its finished state with reduced motion |
| Section artwork | `components/home/citizen/Backdrop`, inside an element with `print` |
| Fonts and motion flag on other pages | `components/home/citizen/PrintHead` |
| Fade in on scroll | `components/home/citizen/Reveal` |
| Anything 3D | wrap in `components/globe/GlobeErrorBoundary`, with a useful `fallback` |

`pages/marketplace/index.tsx` and `pages/network.tsx` are the best examples of a
list page. When a second page needs a part, move it somewhere shared instead of
copying it.

## Layout

- Check 320, 390, 820, 1440 and 1920px. Nothing may scroll sideways.
- On phones, keep the header short and one row of controls per decision, then
  content. The site's top bar already has a Join button, so a second one near it is
  noise; put the page's own after the content.
- On desktop, use the width: more columns, controls on one row. Avoid a narrow
  phone layout floating in the middle.
- Fill the last row: page sizes that divide by each column count (20 for 2, 4, 5).
- Avoid boxes inside boxes. Space and type separate things well enough.
- Text over artwork needs a dark gradient or a solid label behind it, at every
  width. Aim for WCAG AA contrast, 4.5:1 for normal text.
- Two long numbers side by side need room to stack at 320px.
- Reserve space for things that load late, so nothing moves under a tap.
- Leave space between the header artwork and the first thing under it, whatever that is:
  text, a picture, tabs, a form. The shared headers do this in their `.content` rule, so
  don't add it again on a page. A page with its own header needs the same rule, and its
  grain has to fade out with the artwork or it ends on a visible line. (#2057)

## Artwork and pictures

- Reuse `public/assets/home-print/` first.
- Prefer real photos of people, crews and hardware. Past reviews replaced AI
  avatars with portraits. Leave real photos unaltered apart from crop and tone.
- Artwork needs a clear source: made by a script, NASA, Natural Earth, or supplied
  by the person. Reference images show a mood; don't copy or ship them.
- Photos and textures as WebP, at the size they are shown. Before shrinking one,
  look at it at the closest zoom the page allows.
- Load the header artwork with `priority`, and nothing below the fold.
- On a phone the header artwork sits behind the words. Pick a picture that stays quiet
  there: Earth ended up under the intro text. (#2064)

## Words and numbers

- Say what a visitor gets, in short plain sentences, once per page.
- **Never invent a number.** No placeholder price, count or date, ever. Show the
  live figure. If it can't be read, show a true lesser fact (the ETH amount without
  dollars), a dated figure someone verified, or leave the line out.
- Claims must hold on the day they are read. Use dates from shared constants, and
  hide a deadline once it passes. List only things that have happened as achievements.
- Expired jobs, sold-out items and test records are not content. Filter them out of
  lists and out of the counts beside them.
- Errors say what happened and what to do, next to where it happened.

## Motion and touch

- Animate `transform` and `opacity`, briefly, with the easing tokens. Honor
  `prefers-reduced-motion`, and keep hover effects inside `@media (hover: hover)`.
- Content must be visible without JavaScript; `Reveal` handles this.
- Don't hijack scrolling. The wheel and an up or down swipe move the page, even
  over a globe. Give zoom its own buttons.
- Tap targets around 44px, visible keyboard focus, Escape closes pop-ups.
- Search fields need 16px text or larger, or iPhones zoom in on tap.
- Fixed bars at the bottom of a phone need a solid background and room for the home
  indicator (`env(safe-area-inset-bottom)`).
