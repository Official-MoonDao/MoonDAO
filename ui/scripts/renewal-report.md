# Arbitrum renewal report

Run from `ui/` with the app's Yarn dependencies installed. No credentials,
wallet, environment file or messaging service are needed. The only network
operations are public Arbitrum block and event reads. Nothing is sent to
members, and no individual records are printed or saved.

```sh
# Latest finalized block; last 90 fully mature UTC expiry dates
yarn --silent renewal:report

# Reproduce the audit: Oct 1 through Nov 11, 2026 inclusive
yarn --silent renewal:report --block 532509142 --since 2026-10-01

# Offline checks
yarn test:renewal-report
```

Keep the JSON `block` and `matureExpiryWindow.fromInclusive` date to repeat
a run. `--block` is inclusive; `--since` is an inclusive UTC date. The end
is midnight UTC on the snapshot date minus 30 days, exclusive. Use a block
after both contracts started emitting updates. A full history scan can take
a minute. If a read fails, retry the same block; no partial JSON is emitted.

- `tokensObserved` counts distinct token IDs with a `SubscriptionUpdate`
  on that contract. `unexpired` counts latest expirations strictly after the
  snapshot. These are subscriptions, not people or verified owners.
- `mature.expiries` counts distinct scheduled expirations per token in the
  window, including those extended early. The next increase before expiry is
  an early extension; from expiry through exactly 30 days later it is a
  winback within 30 days. Both count toward `extendedByDay30` and its
  percentage (`null` without expiries). Later winbacks and expiries still
  not extended at the snapshot are separate. An extension is **not evidence
  of payment**. Duplicate expirations are ignored; a decrease stops the
  report because it would invalidate this counting model.
- `upcoming.byUtcMonth` counts the remaining current month and the next
  three calendar months using latest expirations only. `nextThreeFullMonths`
  sums those three months. `next30Days` is a separate overlapping rolling
  window, including the instant 30 days from the snapshot.
