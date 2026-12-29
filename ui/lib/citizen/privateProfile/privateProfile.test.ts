import { expect } from 'chai'
import { readFileSync } from 'fs'
import sharp from 'sharp'
import { inviteLink } from '@/lib/citizen/referralTrial'
import { EU_EEA_COUNTRIES } from '@/lib/geo'
import { citizenSignupMode, resolveSignupCountry } from '@/lib/geo/citizenSignup'
import { ISO_COUNTRY_CODES } from '@/lib/geo/countryCodes'
import { citizenActions } from '@/lib/navigation/citizenActions'
import { buildCitizenSearchClause } from '@/lib/network/utils'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import { citizenRowToNFT } from '@/lib/tableland/convertRow'
import { isCitizenTableQuery } from '@/lib/tableland/isCitizenTableQuery'
import { getImgProps } from 'next/dist/shared/lib/get-img-props'
import { imageConfigDefault } from 'next/dist/shared/lib/image-config'
import defaultLoader from 'next/dist/shared/lib/image-loader'
import { careEmail, isUnknownAddress, MAX_REFUSALS, runProfileCare, type CareDeps } from './care'
import { attachOwnProfile, ownerView, withOwnProfile } from './client'
import * as photos from './photos'
import { mergePrivateProfiles, searchPublicProfileIds } from './read'
import * as service from './service'
import * as shared from './shared'
import * as store from './store'

const WALLET = '0x' + 'a'.repeat(40)
const USER = 'did:privy:test'
const DAY = 86_400
const REAL = 'Amélie Dupont'

const input = (over: Partial<shared.PrivateProfileInput> = {}): shared.PrivateProfileInput => ({
  name: REAL,
  bio: 'Rocket engineer',
  city: 'Toulouse, France',
  discord: 'amelie',
  twitter: '',
  instagram: '',
  linkedin: '',
  website: '',
  email: 'amelie@example.com',
  isPublic: false,
  newsletter: false,
  ...over,
})

const draft = (over: Partial<store.PrivateDraft> = {}): store.PrivateDraft => ({
  ...input(),
  wallet: WALLET,
  photo: false,
  country: 'FR',
  noticeVersion: shared.PRIVACY_NOTICE_VERSION,
  emailVerified: true,
  createdAt: 1,
  updatedAt: 1,
  ...over,
})

const row = (id: number, over: Record<string, unknown> = {}) => ({
  id,
  name: shared.PLACEHOLDER_CITIZEN_NAME,
  description: '',
  image: 'ipfs://badge',
  location: '',
  website: '',
  discord: '',
  twitter: '',
  view: 'public',
  formId: '',
  owner: WALLET,
  ...over,
})

const testPhoto = () =>
  sharp({ create: { width: 40, height: 40, channels: 3, background: '#336699' } })
    .withMetadata({ exif: { IFD0: { Copyright: 'SECRET-EXIF' } } })
    .jpeg()
    .toBuffer()

describe('Private citizen profiles', () => {
  beforeEach(() => store.setProfileDbForTests(store.createMemoryDb()))
  after(() => store.setProfileDbForTests(null))

  describe('who gets which signup', () => {
    it('changes nothing while Europe is closed', () => {
      for (const c of ['DE', 'FR', 'NO', 'GB']) {
        expect(citizenSignupMode(c, false)).to.equal('restricted')
      }
      for (const c of ['US', 'RU', 'CH', null]) {
        expect(citizenSignupMode(c, false)).to.equal('standard')
      }
    })
    it('opens the EU, EEA, and UK, and asks when unknown', () => {
      for (const c of ['DE', 'fr', 'NO', 'IS', 'LI', 'GB', 'GI', 'JE', 'GG', 'IM']) {
        expect(citizenSignupMode(c, true)).to.equal('private')
      }
      expect(citizenSignupMode('US', true)).to.equal('standard')
      expect(citizenSignupMode(null, true)).to.equal('ask')
    })
    it('gives every other country the normal signup, open or closed', () => {
      const others = ISO_COUNTRY_CODES.filter((c) => !EU_EEA_COUNTRIES.has(c))
      expect(others.length).to.be.greaterThan(200)
      for (const c of others) {
        expect(citizenSignupMode(c, false), c).to.equal('standard')
        expect(citizenSignupMode(c, true), c).to.equal('standard')
      }
    })
    it('never lets a stated country override a detected one', () => {
      expect(resolveSignupCountry('DE', 'US')).to.equal('DE')
      expect(resolveSignupCountry(null, 'de')).to.equal('DE')
      expect(resolveSignupCountry(null, 'Germany')).to.equal(null)
      expect(resolveSignupCountry(null, ['DE'])).to.equal(null)
    })
  })

  describe('what goes on-chain', () => {
    it('sends only fixed text', () => {
      expect(shared.placeholderMintFields()).to.deep.equal({
        name: 'MoonDAO Citizen',
        bio: '',
        location: '',
        discord: '',
        twitter: '',
        website: '',
        view: 'public',
        formId: '',
      })
    })
    it('builds every mint and gas estimate from the safe values', () => {
      const code = readFileSync('lib/onboarding/useCitizenCheckout.ts', 'utf8')
      const between = (from: string, to: string) => {
        const start = code.indexOf(from)
        const end = code.indexOf(to, start)
        expect(start, from).to.be.greaterThan(-1)
        expect(end, to).to.be.greaterThan(start)
        return code.slice(start, end)
      }
      expect(between('const executeFreeMint', 'const handlePostMint')).to.not.match(/citizenData/i)
      const estimate = between('const estimateMintGas', 'const restoredForRef')
      expect(estimate.match(/typed\.\w+/g)).to.deep.equal(['typed.name', 'typed.formResponseId'])
      expect(estimate.match(/isPrivate \? placeholder\.\w+ : typed/g)).to.have.length(2)
      // The geocoder is only reachable through the helper that checks first.
      expect(code.match(/buildCitizenProfileMintFields\(/g)).to.have.length(1)
      expect(between('const buildMintProfile', 'return buildCitizenProfileMintFields(')).to.include(
        'if (isPrivate) return placeholderMintFields()'
      )
    })
  })

  describe('validation', () => {
    it('treats both choices as off unless they are really true', () => {
      const parsed = shared.validatePrivateProfile({
        ...input(),
        isPublic: 'true',
        newsletter: 1,
      })
      expect(parsed.ok && parsed.value.isPublic).to.equal(false)
      expect(parsed.ok && parsed.value.newsletter).to.equal(false)
    })
    it('turns handles into links and rejects script links', () => {
      const ok = shared.validatePrivateProfile(input({ twitter: '@amelie', website: 'a.fr' }))
      expect(ok.ok && ok.value.twitter).to.equal('https://x.com/amelie')
      expect(ok.ok && ok.value.website).to.equal('https://a.fr')
      const bad = shared.validatePrivateProfile(input({ website: 'javascript:alert(1)' }))
      expect(bad.ok).to.equal(false)
    })
    it('requires a name and an email', () => {
      expect(shared.validatePrivateProfile(input({ name: ' ' })).ok).to.equal(false)
      expect(shared.validatePrivateProfile(input({ email: 'nope' })).ok).to.equal(false)
      expect(shared.validatePrivateProfile(null).ok).to.equal(false)
    })
  })

  describe('what the site shows', () => {
    const link = async (id: number, over: Partial<store.PrivateDraft> = {}) => {
      await store.saveDraft(USER, draft(over))
      await service.linkDraft(USER, id, WALLET)
    }

    it('labels placeholders everywhere and leaves other rows alone', () => {
      const normal = { id: 1, name: 'Ryan' }
      const [a, b] = shared.labelPlaceholderRows([row(271), normal]) as any[]
      expect(a.name).to.equal('Citizen #271')
      expect(a.offchain).to.equal(true)
      expect(b).to.equal(normal)
      expect(shared.labelPlaceholderRows(null)).to.equal(null)
    })
    it('hides a hidden profile completely', async () => {
      await link(271)
      const [shown] = await mergePrivateProfiles([row(271)])
      expect(shown.name).to.equal('Citizen #271')
      expect(JSON.stringify(shown)).to.not.match(/Am|Toulouse|amelie|Rocket/)
      expect(await searchPublicProfileIds('Toulouse')).to.deep.equal([])
    })
    it('shows a public profile, but never the email', async () => {
      await link(271, { isPublic: true })
      const [shown] = await mergePrivateProfiles([row(271)])
      expect(shown.name).to.equal(REAL)
      expect(shown.location).to.deep.equal({ name: 'Toulouse, France' })
      expect(JSON.stringify(shown)).to.not.include('example.com')
      expect(await searchPublicProfileIds('toulouse')).to.deep.equal([271])
      const attributes = citizenRowToNFT(shown).metadata.attributes as any[]
      expect(attributes.find((a) => a.trait_type === 'offchain').value).to.equal('true')
    })
    it('ignores whatever the public table says about a private citizen', async () => {
      await link(271)
      const [shown] = await mergePrivateProfiles([row(271, { name: 'Forged', description: 'x' })])
      expect(shown.name).to.equal('Citizen #271')
      expect(shown.description).to.equal('')
    })
    it('returns only the columns that were asked for', async () => {
      await link(271, { isPublic: true })
      const [shown] = await mergePrivateProfiles([
        { id: 271, owner: WALLET, image: 'ipfs://badge' },
      ])
      expect(shown).to.deep.equal({ id: 271, owner: WALLET, image: 'ipfs://badge', offchain: true })
    })
    it('falls back to the label when storage is down', async () => {
      const db = store.createMemoryDb()
      db.hkeys = async () => {
        throw new Error('down')
      }
      store.setProfileDbForTests(db)
      const [shown] = await mergePrivateProfiles([row(271)])
      expect(shown.name).to.equal('Citizen #271')
    })
    it('leaves normal citizens untouched', async () => {
      const normal = row(5, { name: 'Ryan' })
      expect((await mergePrivateProfiles([normal]))[0]).to.deep.equal(normal)
      expect(citizenRowToNFT(normal).metadata.attributes).to.have.length(8)
    })
    it('only treats plain citizen-table reads as citizens', () => {
      const t = 'CITIZENTABLE_42161_98'
      expect(isCitizenTableQuery(`SELECT * FROM ${t} WHERE id = 1`, t)).to.equal(true)
      expect(isCitizenTableQuery('SELECT * FROM TEAMTABLE_42161_1 WHERE id = 1', t)).to.equal(false)
      expect(isCitizenTableQuery(`SELECT a.id FROM X a JOIN ${t} b`, t)).to.equal(false)
      expect(isCitizenTableQuery(`SELECT id FROM X UNION SELECT id FROM ${t}`, t)).to.equal(false)
    })
    it('adds private matches to the search without changing it otherwise', () => {
      expect(buildCitizenSearchClause('x')).to.not.include(' id IN')
      expect(buildCitizenSearchClause('x', [271, 5])).to.include('OR id IN (271,5))')
    })
  })

  describe('linking a paid signup', () => {
    it('only links for the wallet that signed up', async () => {
      await store.saveDraft(USER, draft())
      expect(await service.linkDraft(USER, 271, '0x' + 'b'.repeat(40))).to.equal(null)
      expect(await store.readProfile(271)).to.equal(null)
    })
    it('moves the photo once, even when two tabs race', async () => {
      await store.saveDraft(USER, draft({ photo: true }))
      await photos.saveDraftPhoto(USER, await photos.cleanPhoto(await testPhoto()))
      await Promise.all([
        service.linkDraft(USER, 271, WALLET),
        service.linkDraft(USER, 271, WALLET),
      ])
      const record = (await store.readProfile(271)) as store.StoredProfile
      expect(record.photoId).to.be.a('string')
      expect(await photos.readProfilePhoto(271, record.photoId!)).to.be.instanceOf(Buffer)
      expect(await store.readDraft(USER)).to.equal(null)
    })
    it('never overwrites later edits or an erased profile', async () => {
      await store.saveDraft(USER, draft())
      const first = (await service.linkDraft(USER, 271, WALLET)) as store.StoredProfile
      await service.updateProfile(271, first, input({ name: 'New' }), {
        wallet: WALLET,
        country: null,
        emailVerified: true,
      })
      await store.saveDraft(USER, draft())
      const again = (await service.linkDraft(USER, 271, WALLET)) as store.StoredProfile
      expect(again.name).to.equal('New')
      await service.eraseProfile(271)
      expect((await service.linkDraft(USER, 271, WALLET))?.status).to.equal('erased')
    })
  })

  describe('photos', () => {
    it('drops metadata such as where a photo was taken', async () => {
      const original = await testPhoto()
      expect(original.includes('SECRET-EXIF')).to.equal(true)
      const cleaned = await photos.cleanPhoto(original)
      expect(cleaned.includes('SECRET-EXIF')).to.equal(false)
      expect((await sharp(cleaned).metadata()).exif).to.equal(undefined)
    })
    it('rejects files that are not photos', async () => {
      const failed = await photos.cleanPhoto(Buffer.from('<html>')).then(
        () => false,
        () => true
      )
      expect(failed).to.equal(true)
    })
    it('never goes through the image optimizer, which would keep a copy', () => {
      for (const src of [shared.privatePhotoUrl(271, 'abc'), photos.ownerPhotoUrl(271, 'abc')]) {
        const { props } = getImgProps(
          { src, alt: '', width: 10, height: 10 },
          { defaultLoader, imgConf: imageConfigDefault as any }
        )
        expect(props.src).to.equal(src)
      }
    })
    it('signs owner links for one photo and one hour', () => {
      const now = 1_800_000_000_000
      const url = new URL(photos.ownerPhotoUrl(271, 'abc', now), 'https://x.test')
      const e = Number(url.searchParams.get('e'))
      const s = url.searchParams.get('s')!
      expect(photos.isValidOwnerLink(271, 'abc', e, s, now)).to.equal(true)
      expect(photos.isValidOwnerLink(272, 'abc', e, s, now)).to.equal(false)
      expect(photos.isValidOwnerLink(271, 'abc', e + 1, s, now)).to.equal(false)
      expect(photos.isValidOwnerLink(271, 'abc', e, s, now + 3_601_000)).to.equal(false)
      expect(photos.isValidOwnerLink(271, 'abc', e, 'short', now)).to.equal(false)
    })
  })

  describe('erasing', () => {
    it('keeps nothing but the token id and the date', async () => {
      await store.saveDraft(USER, draft({ isPublic: true, photo: true }))
      await photos.saveDraftPhoto(USER, await photos.cleanPhoto(await testPhoto()))
      const record = (await service.linkDraft(USER, 271, WALLET)) as store.StoredProfile
      await service.eraseProfile(271, 99)
      expect(await store.readProfile(271)).to.deep.equal({ status: 'erased', erasedAt: 99 })
      expect(await photos.readProfilePhoto(271, record.photoId!)).to.equal(null)
      expect((await mergePrivateProfiles([row(271)]))[0].name).to.equal('Citizen #271')
    })
  })

  describe('overlapping changes', () => {
    const start = async () => {
      await store.saveDraft(USER, draft())
      return (await service.linkDraft(USER, 271, WALLET)) as store.StoredProfile
    }
    it('never writes a deleted profile back', async () => {
      const seen = await start()
      const origin = { wallet: WALLET, country: null, emailVerified: true }
      const photo = await photos.cleanPhoto(await testPhoto())
      await Promise.all([
        service.eraseProfile(271),
        service.updateProfile(271, seen, input({ name: 'Late edit' }), origin),
        service.setPhoto(271, photo),
        service.markSent(271, 'k', 1),
      ])
      expect((await store.readProfile(271))?.status).to.equal('erased')
      expect(await service.updateProfile(271, seen, input(), origin)).to.equal(null)
      expect(await service.setPhoto(271, photo)).to.equal(null)
    })
    it('releases the lock when a step fails', async () => {
      const failed = await store
        .withProfileLock(1, async () => {
          throw new Error('x')
        })
        .catch((e) => e.message)
      expect(failed).to.equal('x')
      expect(await store.withProfileLock(1, async () => 'free')).to.equal('free')
    })
  })

  describe('newsletter', () => {
    it("only leaves a list for an address we added or know is the citizen's", async () => {
      const base = { ...draft(), status: 'active' as const, photoId: null, sent: {} }
      const may = (emailVerified: boolean, kitAdded: boolean) =>
        service.mayLeaveKit({ ...base, emailVerified, kitAdded })
      expect([may(false, false), may(true, false), may(false, true)]).to.deep.equal([
        false,
        true,
        true,
      ])
    })
    it('says when leaving is up to the person themselves', () => {
      const stored = { ...draft(), status: 'active' as const, photoId: null, sent: {} }
      const before = { ...stored, newsletter: true, emailVerified: false, kitAdded: false }
      const must = service.mustUnsubscribeThemselves
      const stays = { newsletter: true, email: before.email }
      expect(must(before, { ...stays, newsletter: false })).to.equal(true)
      expect(must(before, { ...stays, email: 'new@example.com' })).to.equal(true)
      expect(must(before, null)).to.equal(true)
      expect(must(before, stays)).to.equal(false)
      expect(must({ ...before, kitAdded: true }, null)).to.equal(false)
      expect(must({ ...before, newsletter: false }, null)).to.equal(false)
      expect(must(null, null)).to.equal(false)
    })
  })

  describe('links', () => {
    const nft = (id: number) =>
      citizenRowToNFT(shared.labelPlaceholderRows([row(id)] as any[])[0] as any) as any
    const own = (tokenId: number, isPublic: boolean) =>
      ({ ...input({ isPublic }), tokenId, image: '/p', createdAt: 1, updatedAt: 1 } as any)

    it('gives placeholder citizens a link that keeps its id', () => {
      const path = (name: string, id: number) =>
        new URL(`/citizen/${generatePrettyLinkWithId(name, id)}`, 'https://m.test')
      expect(path('Citizen #271', 271).href).to.equal('https://m.test/citizen/271')
      const odd = path('Who? #1 fan', 12)
      expect([odd.pathname, odd.search, odd.hash]).to.deep.equal(['/citizen/who-1-fan-12', '', ''])
    })
    it('keeps a hidden name out of what the rest of the site reads', () => {
      const citizen = attachOwnProfile(nft(900), own(900, false))
      expect(JSON.stringify(citizen.metadata)).to.not.match(/Am|Toulouse|amelie|Rocket/)
      expect(citizen.metadata.name).to.equal('Citizen #900')
      expect(ownerView(citizen).metadata.name).to.equal(REAL)
      expect(ownerView(citizen).metadata.image).to.equal('/p')
      expect(attachOwnProfile(nft(900), own(900, true)).metadata.name).to.equal(REAL)
      // Somebody else's profile never lands on this citizen.
      expect(attachOwnProfile(nft(900), own(899, true)).metadata.name).to.equal('Citizen #900')
    })
    it('leaves regular citizens as they are', () => {
      const regular = citizenRowToNFT(row(5, { name: 'Ryan', formId: 'x' }) as any)
      expect(attachOwnProfile(regular, own(5, false))).to.equal(regular)
      expect(ownerView(regular)).to.equal(regular)
      expect(ownerView(undefined)).to.equal(undefined)
    })
    it("keeps a hidden citizen's name out of profile and invite links", () => {
      expect(withOwnProfile(nft(901), own(901, false)).metadata.name).to.equal(REAL)
      expect(generatePrettyLinkWithId(REAL, 901)).to.equal('901')
      expect(inviteLink('https://m.test', { id: 901, name: REAL })).to.equal(
        'https://m.test/invite/901'
      )
      withOwnProfile(nft(902), own(902, true))
      expect(inviteLink('https://m.test', { id: 902, name: REAL })).to.include('amelie-dupont-902')
    })
    it('does not mistake a regular citizen with the same name for a placeholder', () => {
      const [r] = shared.labelPlaceholderRows([row(5, { formId: 'abc' })]) as any[]
      expect(r.offchain).to.equal(undefined)
    })
  })

  it('keeps Settings in the account menu after a private citizenship ends', () => {
    const row = { id: 900, name: shared.PLACEHOLDER_CITIZEN_NAME, formId: '', owner: '0x1' }
    const lapsed = citizenRowToNFT(shared.labelPlaceholderRows([row])[0] as any)
    const regular = citizenRowToNFT({ ...row, name: 'Ada', formId: 'nat_1' } as any)
    const links = (...who: [any, any]) => citizenActions(...who).map(({ href }) => href)
    expect(links(undefined, lapsed)).to.deep.equal(['/citizen/settings'])
    expect(links(undefined, regular)).to.deep.equal([])
    expect(links(undefined, undefined)).to.deep.equal([])
    expect(links(lapsed, undefined)).to.deep.equal(['/citizen/edit', '/citizen/settings'])
  })

  describe('production safety', () => {
    const KEYS = [
      'NEXT_PUBLIC_EUROPE_SIGNUP',
      'NEXT_PUBLIC_ENV',
      'EUROPE_REDIS_URL',
      'EUROPE_REDIS_TOKEN',
      'EUROPE_PHOTO_BUCKET',
      'GCS_CREDENTIALS',
    ]
    const saved: Record<string, string | undefined> = {}
    beforeEach(() => KEYS.forEach((key) => (saved[key] = process.env[key])))
    afterEach(() =>
      KEYS.forEach((key) => {
        if (saved[key] === undefined) delete process.env[key]
        else process.env[key] = saved[key]
      })
    )
    it('stays closed in production without its own storage', () => {
      store.setProfileDbForTests(null)
      process.env.NEXT_PUBLIC_EUROPE_SIGNUP = 'true'
      process.env.NEXT_PUBLIC_ENV = 'prod'
      delete process.env.EUROPE_REDIS_URL
      delete process.env.EUROPE_REDIS_TOKEN
      expect(store.profileStorageReady()).to.equal(false)
      expect(store.europeSignupReady()).to.equal(false)
      store.setProfileDbForTests(store.createMemoryDb())
      delete process.env.EUROPE_PHOTO_BUCKET
      expect(store.europeSignupReady()).to.equal(false)
      process.env.EUROPE_PHOTO_BUCKET = 'b'
      process.env.GCS_CREDENTIALS = 'c'
      expect(store.europeSignupReady()).to.equal(true)
      process.env.NEXT_PUBLIC_EUROPE_SIGNUP = 'false'
      expect(store.europeSignupReady()).to.equal(false)
      // Switching signup off must not lock existing citizens out of their data.
      expect(store.profileStorageReady()).to.equal(true)
    })
  })

  describe('daily upkeep', () => {
    const now = 1_800_000_000
    let mails: { to: string; subject: string; text: string }[]
    const deps = (over: Partial<CareDeps> = {}): CareDeps => ({
      now: () => now * 1000,
      ownedCitizenId: async () => null,
      isPlaceholder: async () => true,
      citizenExpiry: async () => now + 200 * DAY,
      sendMail: async (mail) => void mails.push(mail),
      origin: 'https://moondao.test',
      ...over,
    })
    const linked = async () => {
      await store.saveDraft(USER, draft())
      return (await service.linkDraft(USER, 271, WALLET)) as store.StoredProfile
    }
    beforeEach(() => (mails = []))

    it('finishes signups that were paid for but never linked', async () => {
      await store.saveDraft(USER, draft())
      expect((await runProfileCare(deps({ ownedCitizenId: async () => 271 }))).linked).to.equal(1)
      expect((await store.readProfile(271))?.status).to.equal('active')
    })
    it('never attaches a leftover signup to a regular citizenship', async () => {
      await store.saveDraft(USER, draft())
      const report = await runProfileCare(
        deps({ ownedCitizenId: async () => 5, isPlaceholder: async () => false })
      )
      expect(report.linked).to.equal(0)
      expect(await store.readProfile(5)).to.equal(null)
    })
    it('removes the photo once an abandoned signup has expired', async () => {
      await store.saveDraft(USER, draft({ photo: true }))
      await photos.saveDraftPhoto(USER, await photos.cleanPhoto(await testPhoto()))
      expect((await runProfileCare(deps())).abandoned).to.equal(0)
      const db = store.createMemoryDb()
      store.setProfileDbForTests(db)
      await db.sadd('europe:drafts', USER) // indexed, but its text has expired
      expect((await runProfileCare(deps())).abandoned).to.equal(1)
      expect(await photos.promoteDraftPhoto(USER, 1)).to.equal(null)
      expect(await store.listDraftUserIds()).to.deep.equal([])
    })
    it('sends each renewal reminder once, and one at a time', async () => {
      await linked()
      const expiresAt = now + 5 * DAY
      const soon = deps({ citizenExpiry: async () => expiresAt })
      await runProfileCare(soon)
      await runProfileCare(soon)
      expect(mails).to.have.length(1)
      expect(mails[0].to).to.equal('amelie@example.com')
      expect(mails[0].text).to.include('https://moondao.test/citizen/271')
    })
    it('warns 30 days ahead and never deletes without a warning', async () => {
      await linked()
      // Far past the year, but the warning has not gone out yet.
      const late = deps({ citizenExpiry: async () => now - 500 * DAY })
      const first = await runProfileCare(late)
      expect([first.warned, first.erased]).to.deep.equal([1, 0])
      const early = await runProfileCare({ ...late, now: () => (now + 29 * DAY) * 1000 })
      expect([early.warned, early.erased]).to.deep.equal([0, 0])
      const due = await runProfileCare({ ...late, now: () => (now + 30 * DAY) * 1000 })
      expect(due.erased).to.equal(1)
      expect((await store.readProfile(271))?.status).to.equal('erased')
    })
    it('keeps the data and reports a problem when it cannot read the expiry', async () => {
      await linked()
      const report = await runProfileCare(deps({ citizenExpiry: async () => null }))
      expect(report.problems).to.deep.equal(['citizen 271: expiry unreadable'])
      expect((await store.readProfile(271))?.status).to.equal('active')
    })
    it('deletes a cancelled citizenship a year after noticing it', async () => {
      await linked()
      const cancelled = (days: number) =>
        runProfileCare(deps({ citizenExpiry: async () => 0, now: () => (now + days * DAY) * 1000 }))
      expect(await cancelled(0)).to.include({ warned: 0, erased: 0 })
      expect((await cancelled(0)).problems).to.deep.equal([])
      expect((await cancelled(334)).warned).to.equal(0)
      expect((await cancelled(335)).warned).to.equal(1)
      expect((await cancelled(364)).erased).to.equal(0)
      expect((await cancelled(365)).erased).to.equal(1)
    })
    it('forgets a cancellation once the citizenship is paid again', async () => {
      await linked()
      await runProfileCare(deps({ citizenExpiry: async () => 0 }))
      expect(((await store.readProfile(271)) as store.StoredProfile).endedAt).to.equal(now)
      await runProfileCare(deps())
      expect(((await store.readProfile(271)) as store.StoredProfile).endedAt).to.equal(undefined)
    })
    it('still deletes when the address does not exist, after full notice', async () => {
      await linked()
      const at = (days: number) =>
        runProfileCare(
          deps({
            citizenExpiry: async () => now - 340 * DAY,
            now: () => (now + days * DAY) * 1000,
            sendMail: async () => {
              throw Object.assign(new Error('rejected <amelie@example.com>'), {
                code: 'EENVELOPE',
                response: '550-5.1.1 The email account that you tried to reach does not exist.',
              })
            },
          })
        )
      for (let run = 0; run < MAX_REFUSALS; run++) {
        const report = await at(run)
        expect(report.problems).to.deep.equal(['citizen 271: email address refused'])
      }
      const warned = MAX_REFUSALS - 1
      expect((await at(warned + 29)).erased).to.equal(0)
      expect((await at(warned + 30)).erased).to.equal(1)
    })
    it('never takes an outage or a sending limit for a missing address', () => {
      expect(isUnknownAddress({ code: 'EAUTH', response: '535 5.7.8 Bad credentials' })).to.equal(
        false
      )
      const limit = '550 5.4.5 Daily user sending limit exceeded'
      expect(isUnknownAddress({ code: 'EENVELOPE', response: limit })).to.equal(false)
      expect(isUnknownAddress(new Error('smtp down'))).to.equal(false)
      expect(isUnknownAddress(null)).to.equal(false)
    })
    it('carries on where a run that ran out of time stopped', async () => {
      const ids = [11, 12, 13, 14]
      for (const id of ids) {
        await store.saveDraft(USER, draft())
        await service.linkDraft(USER, id, WALLET)
      }
      const seen: number[] = []
      const realNow = Date.now
      const start = realNow()
      let spent = 0
      Date.now = () => start + spent
      const run = () => {
        spent = 0
        return runProfileCare(
          deps({
            citizenExpiry: async (id) => {
              seen.push(id)
              spent += 60
              return now + 200 * DAY
            },
          }),
          start + 100
        )
      }
      try {
        expect((await run()).problems).to.deep.equal([
          'profiles: ran out of time; the next run continues',
        ])
        await run()
      } finally {
        Date.now = realNow
      }
      expect(seen).to.deep.equal([11, 12, 13, 14])
    })
    it('does not count a warning whose email failed', async () => {
      await linked()
      const report = await runProfileCare(
        deps({
          citizenExpiry: async () => now - 340 * DAY,
          sendMail: async () => {
            throw new Error('smtp down')
          },
        })
      )
      expect(report.warned).to.equal(0)
      expect(report.problems).to.deep.equal(['citizen 271: email not sent (unknown error)'])
      expect(((await store.readProfile(271)) as store.StoredProfile).sent).to.deep.equal({})
    })
    it('writes clear emails without personal details', () => {
      const mail = careEmail({ type: 'deletion-warning', key: 'k' }, 271, now, 'https://m.test')
      expect(mail.subject).to.equal('We will delete your MoonDAO profile in 30 days')
      expect(mail.text).to.not.include(REAL)
    })
  })
})
