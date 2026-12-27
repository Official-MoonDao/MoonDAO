import Image from 'next/image'
import { Fragment, useState } from 'react'
import type { Face, FeedPost } from '@/lib/dashboard/types'
import { renderDiscordMessageContent } from '@/lib/discord/formatDiscordMessage'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import Avatar from './Avatar'
import PeerPick from './PeerPick'
import SmartLink from './SmartLink'
import d from './Dashboard.module.css'

const FIRST_SHOWN = 5

function relativeTime(ms: number): string {
  const mins = Math.floor((Date.now() - ms) / 60_000)
  if (mins < 60) return mins <= 1 ? 'just now' : `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 7) return `${days}d ago`
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function Name({ face }: { face: Face }) {
  return face.href ? (
    <SmartLink href={face.href} className={d.author}>
      {face.name}
    </SmartLink>
  ) : (
    <span className={d.author}>{face.name}</span>
  )
}

/** "A", "A and B" or "A, B and 2 others". */
function Names({ faces, others = 0 }: { faces: Face[]; others?: number }) {
  return (
    <>
      {faces.map((face, i) => (
        <Fragment key={face.href ?? face.name}>
          {i > 0 && (i === faces.length - 1 && !others ? ' and ' : ', ')}
          <Name face={face} />
        </Fragment>
      ))}
      {others > 0 && ` and ${others} ${others === 1 ? 'other' : 'others'}`}
    </>
  )
}

const HAPPENED: Record<FeedPost['kind'], string> = {
  work: 'Shared their work',
  townhall: 'Posted a recording',
  citizens: 'Joined MoonDAO',
  team: 'Joined as a team',
  news: 'Published news',
  announcement: 'Posted on Discord',
  backing: 'Backed a mission',
}

const ACTION: Partial<Record<FeedPost['kind'], string>> = {
  work: 'See the work',
  news: 'Read it',
  announcement: 'Open on Discord',
  backing: 'See the mission',
}

function Post({ post }: { post: FeedPost }) {
  const [pictureFailed, setPictureFailed] = useState(false)
  const { kind, faces, others, title, body, mentions, picture, video, href, at } = post
  const action = ACTION[kind]
  return (
    <article className={d.panel} data-testid={`post-${kind}`}>
      <header className={d.postHead}>
        <span className={d.faces}>
          {kind === 'townhall' || kind === 'news' ? (
            <span className={`${d.avatar} ${d.moon}`} aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/MoonDAO-Logo-White.svg" alt="" />
            </span>
          ) : (
            faces.slice(0, 3).map((face) => <Avatar key={face.href ?? face.name} face={face} />)
          )}
        </span>
        <p className={d.byline}>
          <Names faces={faces} others={others} />
          <span className={d.when}>
            {HAPPENED[kind]}, {relativeTime(at)}
          </span>
        </p>
      </header>
      {title && <h3 className={d.postTitle}>{title}</h3>}
      {body && (
        <p className={`${d.postBody} ${d.clamp}`}>
          {kind === 'announcement' ? renderDiscordMessageContent(body, mentions) : body}
        </p>
      )}
      {action && href && !video && (
        <SmartLink href={href} className={d.seeWork}>
          {action}
        </SmartLink>
      )}
      {picture && href && (video || !pictureFailed) && (
        <SmartLink
          href={href}
          className={d.still}
          aria-label={`${video ? 'Watch' : 'Open'}: ${title ?? 'this post'}`}
        >
          {!pictureFailed && (
            <Image
              src={picture}
              alt=""
              fill
              sizes="(min-width: 700px) 640px, 100vw"
              onError={() => setPictureFailed(true)}
            />
          )}
          {video && <span className={d.play} aria-hidden />}
        </SmartLink>
      )}
    </article>
  )
}

/** What people across MoonDAO have been doing, newest first. */
export default function Feed({
  posts,
  address,
  onSubscribe,
}: {
  posts: FeedPost[]
  address?: string
  onSubscribe: () => void
}) {
  const [all, setAll] = useState(false)
  const [first, second, ...rest] = (all ? posts : posts.slice(0, FIRST_SHOWN)).map((post) => (
    <Post key={post.key} post={post} />
  ))
  return (
    <section className={d.feed} data-cta-location="dashboard-feed">
      <div className={d.feedHead}>
        <h2 className={d.sectionTitle}>Latest</h2>
        <button type="button" onClick={onSubscribe} className={d.quiet}>
          Get the newsletter
        </button>
      </div>
      {first}
      {second}
      <PeerPick address={address} posts={posts} />
      {rest}
      {!all && posts.length > FIRST_SHOWN ? (
        <button type="button" onClick={() => setAll(true)} className={d.more}>
          Show more
        </button>
      ) : (
        <CitizenButton href="/this-week" variant="link">
          Read this week&apos;s summary
        </CitizenButton>
      )}
    </section>
  )
}
