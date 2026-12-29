# Citizen signup in the EU, EEA, and UK

Off by default. With `NEXT_PUBLIC_EUROPE_SIGNUP` unset, European visitors see the same restriction notice as before.

## How it works

People in the EU, the EEA, and the UK (with Gibraltar, Jersey, Guernsey, and the Isle of Man) use the normal paid signup. Their NFT gets fixed placeholder text (`MoonDAO Citizen`, the default badge, every other field blank). Their real profile goes to private storage that MoonDAO can delete, and the site shows it in place of the placeholder when they choose to be public.

| | On-chain, permanent | Private storage, deletable |
| --- | --- | --- |
| Wallet, token id, payment, expiry | Yes | Wallet only |
| Name, bio, city, links, photo | No | Yes |
| Email, newsletter choice, signup country | No | Yes |

- Profiles start hidden. A hidden citizen appears as `Citizen #<id>`, also in what the owner posts or links while signed in.
- Owners use the same pages as everyone: `/citizen/edit` for the profile, `/citizen/settings` for the email, visibility, newsletter, download, and deletion. Neither needs a transaction. After citizenship ends, both pages still offer everything in settings, until the profile is erased.
- The newsletter box starts unticked. There is no Discord announcement and no AI portrait.
- An email that was already on the newsletter is only unsubscribed for its owner: someone who signs in with that address. Otherwise anyone could type in another person's address and unsubscribe them. When we can't unsubscribe an address, the settings page says so and points to the link in the newsletter.
- Invite links and free months are not offered.
- The server decides the region from the visitor's location. It asks for a country only when the location is unknown.
- A profile that starts private stays off-chain.

## Retention

`.github/workflows/private-profile-care.yml` runs daily and calls `/api/cron/private-profile-care`.

| Data | Deleted |
| --- | --- |
| Unfinished signup | 30 days after it was last saved |
| Profile of a lapsed citizen | 12 months after expiry, and at least 30 days after a warning email |
| Any profile | Immediately, when its owner deletes it |

- **Cancelled citizenship.** The contract then reports no expiry, so the 12 months run from the first daily run that notices it.
- **Address that doesn't exist.** After three runs in which the mail server refuses the address, the warning counts as given and the 30 days start. Outages and sending limits never count.
- **Long runs.** A run that runs out of time reports a problem, and the next one continues where it stopped.

After deletion only the token id and the deletion date remain. Database and bucket backups follow the provider's own retention, so check those settings before launch.

## Settings

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_EUROPE_SIGNUP` | `true` opens signup. Needs a rebuild. |
| `EUROPE_REDIS_URL`, `EUROPE_REDIS_TOKEN` | A separate Upstash database in an EU region. Never the shared one. |
| `EUROPE_PHOTO_BUCKET` | A private Google Cloud Storage bucket in an EU region. |
| `GCS_CREDENTIALS` | Existing. The account needs object access to the new bucket. |
| `CRON_SECRET` | Existing. |

In production, signup stays closed if any storage setting is missing. Turning the flag off closes signup only: existing citizens can still see, edit, download, and delete their data.

## Test on localhost

Run `next dev` with `NEXT_PUBLIC_EUROPE_SIGNUP=true`, `NEXT_PUBLIC_CHAIN=testnet`, and `GEO_FROM_CONNECTION=true`. The last one makes localhost use the country your internet connection comes out in, so a system-wide VPN works. A VPN browser extension does not, because the server does the lookup. Leave it out to pick a country by hand.

Without the storage settings below, profiles and photos are kept in memory and disappear when the server stops.

## Setup

Adding these does not open signup. Only the launch switch does.

1. **Database.** In the [Upstash console](https://console.upstash.com), create a Redis database. Choose Frankfurt (`eu-central-1`) as the primary region and add no read regions outside the EU. Do not reuse the existing database.
2. **Photo bucket.** Done: `moondao-citizen-photos-eu` is in `europe-west1`. Public access is blocked, and versioning and soft delete are off.
3. **Vercel.** In the project's Settings > Environment Variables, add these for Production:

   | Name | Value |
   | --- | --- |
   | `EUROPE_REDIS_URL` | The database's REST URL |
   | `EUROPE_REDIS_TOKEN` | The database's REST token. Mark it sensitive. |
   | `EUROPE_PHOTO_BUCKET` | `moondao-citizen-photos-eu` |

   To test on a preview deployment, create a second EU database and bucket and add them for Preview. Do not point previews at the production ones.
4. Confirm that `GCS_CREDENTIALS` and `CRON_SECRET` are set for Production.

## Before launch

1. Counsel approves the flow, the privacy text, the retention periods, and the use of a placeholder that only Europeans receive.
2. Sign data processing agreements with every provider that touches the data, and decide whether EU and UK representatives are required.
3. Check the database's backup settings against the policy.
4. Publish the updated privacy policy and change `PRIVACY_NOTICE_VERSION` to match it.
5. Test on a preview deployment and a testnet: sign up, pay, edit, show, hide, change the photo, download, and delete. Confirm that a deleted photo's address stops working.
6. Run the daily workflow once by hand and confirm that it succeeds and does not report `skipped`.
7. Make one real mint on Arbitrum. Sepolia has a lower price and no checkout contract, so a testnet run does not cover the MOONEY purchase or the production payment path.

## Launch switch

1. In Vercel, set `NEXT_PUBLIC_EUROPE_SIGNUP` to `true` for Production.
2. Redeploy. The value is built into the site, so changing it does nothing until the next build.
3. Open `/api/geo/country?stated=DE` from a European connection. `citizenSignup` should be `private`. If it is still `restricted`, a storage setting is missing.

To close signup again, set it to `false` and redeploy. Existing citizens keep access to their data. Leave the storage settings in place, because they are also what lets people delete their data.

## Draft privacy text for counsel

> **Citizens in the EU, EEA, and UK.** We store your name, email, photo, and profile details privately, not on the blockchain. Your profile is hidden unless you choose to show it. You can change, download, or delete it at any time in your settings. We delete it 12 months after your citizenship ends, and we email you first. We delete unfinished signups after 30 days.
>
> Your wallet address, your Citizen NFT, and your payment are recorded on a public blockchain. They are permanent, and we cannot change or delete them.
