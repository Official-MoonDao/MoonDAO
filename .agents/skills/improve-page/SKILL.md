---
name: improve-page
description: How MoonDAO redesigns a page of its website and finds and fixes what is broken on it, from first look to live check. Use it whenever someone asks to improve, redesign, restyle, clean up, simplify or modernize any page, section or component in ui/, to make it work better on phones, to make it match the homepage, or says something on moondao.com looks wrong, looks off, is slow, blank or "isn't working", even when they only paste a screenshot or a link. Also use it to look a page over for bugs. Not for contracts, API-only work, copy-only edits or docs.
---

# Improve a page

A good result here is a page that looks like the homepage, tells the truth, and
still works for the visitor with a slow phone, no 3D graphics or an old link.
Redesigns and bug hunts are one job: past redesigns kept turning up bugs, and
opening the page as different visitors finds ones that reading the code misses.

Three references, read when you reach the step that needs them:

- `references/design-system.md`: the look, shared parts and wording. Before designing.
- `references/page-patterns.md`: the four page shapes, the frame and what nearly every
  page needed. Before designing a whole page.
- `references/bug-checks.md`: bugs this site has really had, and how to find each. Before the bug hunt.

## 1. Find the right page and its history

- **Map every way in.** Look for the route in `lib/navigation/nav-config.ts`,
  `components/layout/GlobalSearch.tsx` and the redirects in `next.config.js`. The
  same feature may live at two addresses: "the map" was both `/network?tab=map`
  and an older `/map`, and the menu opened the one nobody had redesigned.
- **Read why it is the way it is.** Run `git log --oneline -8 -- <file>` on each
  file you will change, assets included, and read the pull requests behind it. The
  Moon texture was raised to 8192px on purpose because 4096px looked soft up
  close (#2023); a redesign the next day shrank it again without noticing (#2035).
- **Check open pull requests** that touch the same files, and start from a fresh
  `origin/main`.
- **Check that `main` is healthy** (build check and Vercel status on its latest
  commit). A bad merge once left `main` unable to build, which blocks everyone.

## 2. See it as a visitor

Look before you plan. Take "before" screenshots of the live page, or a local one:

```bash
.agents/skills/improve-page/scripts/preview.sh            # from the repo root; leave it running
cd ui && node ../.agents/skills/improve-page/scripts/check-page.mjs /network --out <scratch dir>
```

`check-page.mjs` opens the page on two phone sizes, a tablet and two desktops,
then without WebGL, on a slow connection and without JavaScript. It reports the
crash screen, sideways scrolling, broken images and nameless buttons. Then open
the screenshots yourself: the script cannot see ugly, empty or misleading. An "ok"
only means none of its few checks failed.

Locally there is no sign-in, wallet or chain access, and some hosts may be blocked.
Before calling something a bug, check that it isn't one of those.

Click through it too, the way a visitor arrives. A direct link to a tab can work
while clicking the tab does not.

If someone reported a bug, reproduce that first. If it won't reproduce, say so.
Fix the real causes you find that could look like it, and tell them which ones
you confirmed, instead of announcing that you found their bug.

Write down what is wrong, in the visitor's terms, before touching code: what they
came for, what is in the way, what is false, what is missing.

## 3. Design it

Read `references/design-system.md`, and `references/page-patterns.md` for a whole page.
The short version:

- **Use the house style, not a new one.** Start from the homepage's tokens and the
  shared directory parts. Consistency across pages is the goal.
- **Content first.** The first real item should appear high on a phone screen. Cut
  before you decorate: review rounds on the homepage kept removing text, repeated
  figures and extra buttons.
- **Design phone and desktop separately.** Each gets a layout that suits it.
- **Design every state**: loading, empty, failed, no picture, very long name, one
  item, hundreds of items.
- For motion, press and hover detail, read `.agents/skills/emil-design-eng/SKILL.md`.
  The other skill the homepage used, `design-taste-frontend`, is too large to keep
  in the repo. `skills-lock.json` names its source and git history has a copy. Use
  its guidance on layout and hierarchy, but not to generate a new look.

Choose sensible defaults and keep going. Ask only when the answer is the person's
to give, such as dropping a feature or changing what a number claims.

## 4. Hunt for bugs

Go through `references/bug-checks.md` for the kind of page you have. Fix what is
on the page you are changing. Report, but don't fix, problems elsewhere, and
problems whose fix has side effects: repairing one shared price reader would also
have switched on automated Discord posts.

When you find a kind of bug that isn't in the checklist, add it there with the pull
request's number, in the same plain style.

When one page has a bug, look for it on the pages like it. Team, Citizen, Job and
Item pages shared most of theirs.

Changing a shared component changes every page that uses it. Find its users with
`git grep`, add an optional prop whose default keeps the old behavior, and look at
one of those pages afterwards.

## 5. Prove it

- **Write a test that fails without the fix.** Behavior in a browser goes in
  `playwright/<page>.spec.ts`, for phone and desktop. Pure logic goes in
  `scripts/<name>.test.ts`, which also has to be listed in
  `scripts/.mocharc-cypress-unit.json` or it never runs. A `.tsx` test goes in the
  `test:feature-logic` script in `package.json` instead.
- **Run what covers the change**, from `ui/`:
  `yarn lint`, `yarn test:cypress-unit`, `npx tsc --noEmit`,
  `npx cypress run --component --spec "<paths>"`, and the Playwright spec with
  `PLAYWRIGHT_BASE_URL=http://127.0.0.1:3000`. Type errors already exist in files
  you didn't touch; what matters is none in yours.
- **Run heavy things one at a time.** The preview, the unit suite and WebGL
  browsers together have run a cloud machine out of memory and killed the server.
- **Run `check-page.mjs` again** and look at every screenshot. Compare with "before".
- **When a check fails, find out whether the page or the check is wrong.** Eight
  missed clicks on the globe once turned out to be a script that measured it
  before the page scrolled. Don't dismiss it, and don't "fix" a working page.
- **See the signed-in states anyway.** In a throwaway copy, hardcode an address and mock the
  APIs, then walk through sending, failing and editing. Take it out again before you
  commit.
- For 3D, code splitting or anything that behaves differently once built, test a
  production build. Stop the dev server first (they share `.next`), run
  `preview.sh --build`, then `preview.sh 3100 --prod`. Only there does the
  no-JavaScript view have its styles.

## 6. Hand it over

Commit to a branch from `main`, and open a pull request when the person wants one.
Follow `.cursor/rules/05-no-stacked-prs.mdc` and `06-merge-into-main.mdc`: one
task, one pull request, always into `main`. Merging is the person's call.

Describe it for someone who has not seen the work:

- **A link to every page you changed, on the preview**, as the first line, so one click
  opens the page to review. See "Link the changed pages" below.
- **What changes**, for visitors first.
- **Worth checking**: anything that behaves differently now, such as a moved
  button, a changed link or a trimmed address.
- **Testing**: what ran, with counts, and a plain **Not tested** line. Signed-in
  views, payments and real phones usually can't be tested here, so make those a
  short checklist for the preview.

Show the person the new screenshots with your summary.

After it merges, wait for the deploy and look at the live page. Vercel may answer
scripts with a security checkpoint (a 403 with `x-vercel-mitigated: challenge`).
That is not a broken page, and it is not something to get around: test a local
production build and ask the person to open the live one. Say which of the two you
saw.

### Link the changed pages

```markdown
**Preview:** [`/jobs`](https://<preview host>/jobs) · [`/jobs/28`](https://<preview host>/jobs/28)
```

- **The host** is the "Preview" link in Vercel's comment on the pull request, which
  appears a few minutes after it opens. Open the pull request, wait for that comment,
  then add the line. Don't guess the address: it is usually
  `moondao-git-<branch>-moondao.vercel.app`, but not always.
- **If the host has no `-git-` in it**, it shows one commit only. Update the line after
  each push.
- **Link the page itself, not the homepage.** For a page such as `/team/[id]`, choose a
  real one that shows the change, and check that it opens on moondao.com.
- **For a shared part**, link one or two pages that use it.
- **Say so in brackets** when a page needs a sign-in, a role or a setting, or when nothing
  looks different.
- **Leave the line out** when no page changes, such as for docs or a skill.
- **To add it to an existing description**, read the description again first and change
  nothing else in it. Other tools write there too.
