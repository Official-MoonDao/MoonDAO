# What the redesigned pages have in common

About twenty pages were moved to the homepage's look in pull requests #2043 to
#2064. The same few shapes and the same few changes came up each time. Start from
the shape that fits, then do what the page needs.

Some files named here arrive with those pull requests. If one isn't on `main` yet,
take it from the open pull request rather than writing another.

## Four shapes

| Page | Order on the screen | Examples |
|---|---|---|
| **List** | Header, one row of controls, items, paging | Jobs, Projects, News |
| **Profile or detail** | Picture and name, the one action, key facts, then the long text | Team, Citizen, Project, Job, Item |
| **Tool** | Header, the tool, then help below it | Get MOONEY, Bridge, Final report |
| **Explainer** | Header, what to do now, how it works, then reference facts and history | MOONEY, Roadmap, Governance, Press |

## The frame

```tsx
<>
  <WebsiteHead title="Jobs" description="What a searcher gets here, in one sentence." />
  <DirectoryShell title="Jobs" intro="One sentence." artwork="/assets/home-print/foil-lines.webp" details={…}>
    …
  </DirectoryShell>
  <NoticeFooter … isFullwidth />
</>
```

- Add the route to `lib/layout/fullscreenPaths.ts`, or the page sits inside the old
  side margins.
- `DirectoryShell` prints the only `h1`. Sections use `h2`, items `h3`.
- Put the header's buttons in `details`, under the sentence. `action` sits beside the title
  and only fits two or three words on a phone.
- Artwork needs a `focus` when its subject isn't in the middle. Look at the wide
  desktop crop as well as the phone: the subject can be out of view there.
- `LinkList` is for rows of links, each with a line on what it leads to.
- Page styles go in one CSS module that uses the `.root` tokens. Rows split by thin
  lines (`border-top: 1px solid var(--rule)`) replaced nearly every card.

## What nearly every page needed

1. **Cut first.** The usual finds: the same fact two or three times, a "key features"
   row repeating the steps below it, the same two buttons at the top and bottom, and
   filters that outnumber the items.
2. **Put what people came for first.** Current things before history. The apply, buy
   or submit button visible on the first phone screen, with the price beside it.
3. **Say it plainly.** Replace insider words ("canonical template", "geometric
   decay") with what they mean to someone new.
4. **Load on the server.** Lists and details arrive in the HTML, and the browser only
   adds what depends on who is signed in.
5. **Return three states from the loader**: items, none, and failed.

```ts
export const getStaticProps = async () => {
  try {
    return { props: { items: await load(), failed: false, builtAt: Date.now() }, revalidate: 60 }
  } catch (error) {
    console.error('Loading jobs failed:', error)
    return { props: { items: [], failed: true, builtAt: Date.now() }, revalidate: 10 }
  }
}
```

   Without `revalidate` on the failed branch, one bad read leaves the page empty until
   the next deploy. Use `builtAt` for anything that compares with "now", so the server
   and the browser agree.
6. **Long lists stay in the HTML.** Show some, keep the rest with `hidden`, and add
   search. News went from 71,000px tall on a phone to 6,000px without losing a link.
7. **Finish the job.** Fixing a page's bugs is not redesigning it. If old cards, gradients or
   shared parts are still inside, it isn't done.
8. **Leave money, votes and permissions alone.** Change how they look, not how they
   decide. Report bugs in them separately.

## Working on several pages at once

- Each pull request branches from `main` and can be undone alone. Take shared files
  byte for byte from the branch that has them, so the copies merge cleanly.
- Parallel branches collide on lists such as `fullscreenPaths.ts` and
  `.mocharc-cypress-unit.json`. Put each new line in a different place, and try the
  merge with `git merge-tree --write-tree <branch> <branch>`.
- Merge them all into one local branch, build that, and look at the result. Styles that
  clash and tests that only pass alone show up there.
- When something else merges, check again that each still merges with `main`.
- Pure logic goes in `lib/`: the unit tests can't import a component that imports CSS.
