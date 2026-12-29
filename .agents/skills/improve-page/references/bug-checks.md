# Bugs this site has had, and how to look for them

Each came from a real pull request (number in brackets). Go through the parts that
fit your page. They are leads, not a complete list.

## Contents
- Any page
- Lists, search and paging
- Prices, counts and live data
- 3D, maps and heavy pages
- Shared parts and layout
- Accounts, forms and payments
- After a merge

## Any page

- **One failing widget takes down the page.** An error while drawing reaches
  `PageErrorBoundary` and replaces everything with "Something went wrong". Give
  risky widgets their own boundary. (#2016, #2035)
- **A blank first view.** Compare the page with JavaScript off. Mission pages sent
  only the menu, because everything sat inside a browser-only provider; an ad landing
  page hid its headline until its fade-in script ran. If you
  render people's own HTML on the server to fix this, strip it to text: scripts in
  it would run. (#1997, #2039)
- **Blank while loading.** Delay the chunks and images. If the space stays empty for
  seconds, visitors report it as broken. (#2035)
- **A failure that looks like an empty list.** Block the request. "Nothing for
  sale" is false if the read failed. (#2036)
- **Two versions of the same thing**, one of them forgotten. (#2035)
- **Page titles** with the site name twice: `Head` adds it already.

## Lists, search and paging

- **Past the end:** open `?page=99`. It should land on the last page. (#2031, #2037)
- **Search promises more than it does:** compare the placeholder with the fields it
  searches. Try a team name, a seller, a tag. (#2036, #2037)
- **Counts that disagree with the list:** expired, hidden and blocked records must be
  left out of both, in the build-time query as well as the live one. (#2031, #2037)
- **Managers still need what visitors shouldn't see**, such as expired posts to
  renew. (#2037)
- **Changing page or tab** should reset what no longer applies and survive the back
  button and a reload.

## Prices, counts and live data

- **Made-up fallbacks.** Search the page's code for `FALLBACK`, `|| 0`, `?? 0` and
  hardcoded rates. A fixed $3,500 ETH price once produced a false $126 on every
  pricing page. Mock three states: both reads work, only the contract, neither. (#2042)
- **Reads that always fail quietly.** If a section has never shown live data, check
  that it can: race odds passed a whole contract file where its ABI belonged. (#2025)
- **Stale caches.** Something cached mid-change, like a membership date, needs
  confirming against the source. (#2010)
- **Work in a hidden tab.** Pausing it is good; refresh when the tab returns. (#2021)
- **Missing locations** are placed in Antarctica on purpose. Expect a cluster of dots
  there, and don't list it as a place. (#2035)

## 3D, maps and heavy pages

- **No WebGL:** run `check-page.mjs --only no-webgl`. The page must stay up and still
  offer the content some other way. (#2016, #2035)
- **Clicks on the drawing itself:** test several points by mouse and by touch, after
  scrolling, not just the list beside it.
- **Phones and texture size:** 8192px textures are heavy and some devices can't use
  them, but 4096px looked soft on a zoomed Moon. Check both ends. (#2021, #2023)
- **Hidden globes** keep drawing. Pause them, but don't unmount: that loses the
  WebGL context and replays the opening.
- **Server code in the browser:** one import from a server module pulled a whole SDK
  into `/network`. Compare the page's JavaScript size before and after. (#2021)

## Shared parts and layout

- **`Modal` moves `backdrop-blur` to a separate full-screen layer**, so a bar or sheet
  built on it can end up see-through. Give it a solid background. (#2038)
- **Fixed bars and banners** covering buttons, or still taking taps while hidden.
  (#2025, #2038)
- **Text over pictures** that reads well at one width and not another. (#2024)
- **Handlers on every scroll event** that re-render the header. (#2025)
- **Icons and links without names**, or with the wrong icon or destination. Click
  every link once. (#2037)

## Accounts, forms and payments

Most of this needs a session you won't have. Read the code, test with mocks, and put
the live check in the pull request. Don't make a real payment: previews run on
mainnet, so payments there are real. (#2004)

- **Errors that blame the user.** Keep the service's reason: a phone number linked to
  another account was reported as a mistyped code. (#2018)
- **Double submits and reloads** halfway through a payment. (#2004)
- **Signed in, signed out, Citizen, manager:** four versions of most pages. Look for
  a Join button shown to people who have joined.

## After a merge

- **Conflict leftovers that aren't conflict markers.** #2033 left the top of an old
  `join.tsx` on a new one, and `main` stopped building. After merging `main` in, read
  the merged files and run the type check. (#2035)
- **Old addresses:** redirect removed routes, and update links that point to them. Use
  a temporary redirect unless the change is certain, because browsers remember
  permanent ones. (#2035, #2036)
