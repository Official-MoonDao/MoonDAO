# Bugs this site has had, and how to look for them

Each came from a real pull request (number in brackets). Go through the parts that
fit your page. They are leads, not a complete list.

## Contents
- Any page
- Lists, search and paging
- Prices, counts and live data
- Dates, time zones and events
- Profile and detail pages
- 3D, maps and heavy pages
- Shared parts and layout
- Forms and pop-ups
- Accounts and payments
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
- **Page titles** with the site name twice: `Head` adds it already. A second `Head`
  inside a component replaces the page's own title. (#2062)
- **Stuck on failed.** A static page whose error branch has no `revalidate` stays empty
  until the next deploy. (#2062)
- **One failed read hiding the rest.** Look for `Promise.all` over unrelated data. (#2043, #2052)
- **Loading that never ends**, or a 0 shown while loading. Fail each request and wait.
  Check `res.ok`: `fetch` doesn't throw on a 500. (#2043, #2057, #2062)
- **Helpers that swallow errors** and return `[]`. The page can't tell a failure from
  nothing, so make the helper throw. (#2059)
- **Hidden until scrolled.** Take a full-page screenshot without scrolling. Blank bands
  mean content waits for an animation. (#2063, #2064)
- **Something takes focus on load**, which scrolls a phone down and opens its keyboard.
  After loading, `document.activeElement` should be `body`. (#2062)
- **Two statements that disagree**, on one page or between two. Compare totals, dates
  and who decides what. (#2061, #2063)
- **Out-of-date facts**: "last updated" lines, charts that stop in an earlier year,
  hardcoded counts, links to projects that closed. (#2059, #2063)
- **Links that go somewhere else than they say.** Compare each label with where it
  leads, "Template" links above all. (#2062, #2064)

- **Dead ends.** An "On this page" link to a section that is gone, a button hidden for the
  visitor its label is written for. Click every one. (#2054, #2066)
- **Blank when a feature is switched off.** A page whose service isn't set up should say
  so. The Moonbase leaderboard showed an empty box. (#2108)
- **A failed refresh wiping a loaded page.** Block the second request, not the first. Keep
  what was there and say it may be old. (#2066, #2068)
- **Only broken with reduced motion on.** The server can't know the setting, so the first
  browser render must match it. Load every page once with it on and read the console. (#2054, #2068)
- **Styles that vanish with a deleted component.** Tailwind only makes the classes it reads
  in `pages/`, `components/` and the `lib/` files listed in `tailwind.config.js`. Add any
  other `lib/` file that names classes to that list. (#2105, #2108)
- **Privacy and status text that no longer matches the code.** Read the code behind the
  sentence. (#2067)

## Lists, search and paging

- **Past the end:** open `?page=99`. It should land on the last page. (#2031, #2037)
- **Search promises more than it does:** compare the placeholder with the fields it
  searches. Try a team name, a seller, a tag. (#2036, #2037)
- **Counts that disagree with the list:** expired, hidden and blocked records must be
  left out of both, in the build-time query as well as the live one. (#2031, #2037)
- **Managers still need what visitors shouldn't see**, such as expired posts to
  renew. (#2037)
- **Slow replies overwriting newer ones.** Type quickly on a slow connection. Cancel the
  earlier request. (#2059)
- **The first search hit treated as the person.** Match on the exact id or name. (#2044)
- **Test records in live tables**, unfilled templates and never-approved rows mixed in
  with finished ones. (#2045)
- **Labels that ignore the result.** A stored status can contradict the recorded votes.
  Work it out from the record, and report the mismatch. (#2045, #2052)
- **"Be the first" on a failure.** An invitation is only right when the list really is
  empty. (#2062)
- **Raw Markdown, template instructions or HTML entities** in summaries, and words
  glued together where tags were removed. Read ten live ones. (#2045, #2059)
- **Keyboard focus lost** when "Show more" replaces the button that was pressed. (#2061)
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
- **Unknown shown as a number**: `$undefined`, `NaN`, or a small amount rounded to 0.
  (#2045, #2057)
- **A label from one period on a figure from another.** A Q1 budget was titled Q4. (#2064)
- **The same result in two places.** They drift apart, most of all after the visitor acts.
  Keep one. (#2047, #2068)
- **The same fact on several pages.** Search the site for each figure you keep. One page
  said 80 projects, two said 100+. Read them from one constant. (#2054)
- **Bars drawn against the leader instead of 100.** A 25% chance filled the whole bar.
  (#2108)
- **Today's setting shown as history.** An audit of an old quarter fell back to the
  current budget and showed it as what was paid. Open the oldest record too. (#2069)
- **Features nobody could use.** Run them on the last forty real records. A budget form
  looked for a heading the template doesn't have, and a real $2,500 request was read
  as $0. (#2064)
- **Scam tokens** sent to a public wallet: don't print their names. (#2057)
- **Work in a hidden tab.** Pausing it is good; refresh when the tab returns. (#2021)
- **Missing locations** are placed in Antarctica on purpose. Expect a cluster of dots
  there, and don't list it as a place. (#2035)

## Dates, time zones and events

- **A day early:** dates formatted without a `timeZone`. (#2059)
- **A fixed "CST"** in summer, and `hour12: false` printing 24 at midnight. (#2059)
- **During the event**, does the page still say it's on, or has it skipped to next
  week? Set the clock to before, during and just after. (#2059)
- **"Invalid Date"** from an empty field. (#2043)
- **A closing date that ends the day before.** Decide once, in one helper, that it lasts
  through its day. (#2049)
- **"Now" inside a query** changes every second, so the page never stops reloading. Fix
  the time once. If the server and browser both need it, pass it from the server. (#2044)

## Profile and detail pages

- **Odd ids:** try `/abc`, `/12abc`, `/99999999` and a very long number. All should be
  404, never a 500 and never someone else's record: `parseInt` accepts `12abc`. An edit
  link with a bad id must not open a blank new form. (#2044, #2047, #2064)
- **Failed is not missing.** A read that fails must not answer 404, or search engines
  drop the page. (#2047, #2049, #2050)
- **Old names:** does the address still work after the record is renamed? (#2044)
- **`undefined === undefined`** making a signed-out visitor the owner.
- **Owner-only requests** sent for every visitor. Watch the network tab. (#2044)
- **Closed or expired records** still offering Apply or Buy. (#2049, #2050)
- **Hidden records and people who opted out** still listed on a sibling page or by
  search engines. (#2044)
- **Contact details in the page's data** when the page hides them. Search the HTML.
  (#2048)
- **No picture, or one that no longer exists.** Each has crashed a page or left an empty
  box. (#2043, #2061)
- **Links people typed:** missing `https://`, a private admin link, a bare word. Only
  let web and email addresses through. (#2043, #2044, #2049)
- **Text saved before a fix.** Mending an importer helps only what is saved afterwards.
  Proposals and reports already stored keep the old shape, so mend it where the text is
  shown too. Then run the repair over every stored text and read what it changes: one
  proposal with broken tables turned out to be 25.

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
- **Cut-off controls that no sideways-scroll test finds.** `.root` clips overflow, so
  the page never scrolls. Measure each control's right edge against the screen. (#2061)
- **Links beside plain text sitting at different heights.** Padding on the links alone
  shifts them. Give both the same box and compare their tops. Signed out, one of them
  may be missing, so check the full row. (#2043)
- **Overlaps at 320px**, such as a name running under the picker beside it, or a menu
  opening off the left edge. Open every menu at that width. (#2053)
- **Old styling inside a new page**: step diagrams, swap boxes and menus brought in from
  shared components. Scroll the whole page before calling it done. (#2045, #2053)
- **Long unbroken text**, such as a wallet address, widening a grid. Use
  `minmax(0, 1fr)` and `overflow-wrap: anywhere`. (#2057)
- **Cards you can't reach with the keyboard**: a `div` with `onClick`, or a clickable
  card with links inside it. (#2059)
- **Animations that move on after someone picks a step.** (#2064)
- **A heading over nothing**, when the part below it renders `null`. (#2045)
- **Icons and links without names**, or with the wrong icon or destination. Click
  every link once. (#2037)
- **Site menus inside artwork.** A picture captured from a page can include its header.
  Look at the picture files themselves, not only the page. (#2108)

- **Equal styles from two CSS modules on one element.** Which one wins depends on load
  order, so it can look right in the preview and wrong once built, or after visiting
  another page first. Double the class (`.a.a`) in the one that must win. (#2047, #2054, #2068)
- **A class name the component library also uses.** DaisyUI styles `table`, `card`, `steps`
  and others, so a wrapper called `table` got 12px headers. CSS modules avoid this. (#2064)
- **`position: sticky` that never sticks.** The site's `body` hides overflow, which turns it
  off. Add `body:has(.panel) { overflow: clip }`, then scroll and look. (#2069)
- **Print.** Larger text on screen can push a one-page sheet onto two. Save it as PDF in
  Letter and A4 and count the pages. (#2064)

## Forms and pop-ups

- **Editing that loses fields.** Everything the form saves, it must load first. Editing a
  proposal dropped its budget and its type. (#2064)
- **An edit announced as new**, in Discord or by email. (#2064)
- **Editing that changes who can see it.** Saving a private team made it public. (#2108)
- **Typing lost to an animation.** A step that fades out can redraw an older copy of the
  form and wipe the last key. Type quickly right after a step changes. (#2108)
- **"Try again" after it already worked.** Once the record exists, a later error must not
  ask for it again. After a lost connection, say where to look first. (#2064, #2066)
- **Lost drafts.** Close the form, reload, and come back. (#2062, #2064)
- **Values the site or contract will refuse.** If a minimum is stated, it must be
  selectable. A disabled button says why. (#2054, #2068)
- **Shares that must add up to 100.** 33.4 + 33.3 + 33.3 isn't exactly 100 in JavaScript.
  Round before comparing. (#2069)
- **What the system read from someone's document** should be shown back to them before
  they send it. (#2064)
- **The first problem gets the focus**, with its message beside it. (#2064)
- **Single-key shortcuts** firing on Ctrl or Cmd, or while a key is held. Ctrl+S once
  cast a vote. (#2062)
- **Pop-ups lose the page's look.** They are drawn outside it, so tokens and dark mode are
  missing. Use `SiteDialog`, and check Escape, Tab and focus with a second one open.
  (#2062, #2068)
- **Editors from a package** bring a black box and small text. (#2062)

## Accounts and payments

Most of this needs a session you won't have. Read the code, test with mocks, and put
the live check in the pull request. Don't make a real payment: previews run on
mainnet, so payments there are real. (#2004)

- **Errors that blame the user.** Keep the service's reason: a phone number linked to
  another account was reported as a mistyped code. (#2018)
- **Controls that do nothing**: a title box that ignores typing, a refresh that only
  reloads data passed in from the page. (#2043, #2062)
- **Signed-out visitors hitting wallet code.** Watch the console for unhandled errors
  while signed out. (#2053)
- **Double submits and reloads** halfway through a payment. (#2004)
- **The button that comes back after it worked.** Make the step after the payment slow or
  fail, then look at the button. A second press of Launch would have made a second
  mission. (#2108)
- **Money sent on the wallet's network, not the chosen one.** Compare the network named in
  the pop-up with the one the transaction goes to. (#2108)
- **A receipt isn't a success.** A transaction can be confirmed and still have failed.
  Check its status before saying "sent". (#2108)
- **"Nothing was sent" after an unconfirmed payment.** Nobody knows that yet. Link the
  transaction instead. (#2066)
- **Limits checked against real fees.** Simulate the call with `eth_call` on the live
  contract. Report what fails; don't change it on a design branch. (#2068)
- **Money wording** that promises more than the published terms. (#2068)
- **A sign-in wall on something harmless.** Let visitors try a calculator first. (#2054)
- **Signed in, signed out, Citizen, manager:** four versions of most pages. Look for
  a Join button shown to people who have joined.

## After a merge

- **Conflict leftovers that aren't conflict markers.** #2033 left the top of an old
  `join.tsx` on a new one, and `main` stopped building. After merging `main` in, read
  the merged files and run the type check. (#2035)
- **Old addresses:** redirect removed routes, and update links that point to them. Use
  a temporary redirect unless the change is certain, because browsers remember
  permanent ones. (#2035, #2036)
