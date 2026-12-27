import Image from 'next/image'
import { Fragment, useState } from 'react'
import type { Face, FeedPost } from '@/lib/dashboard/types'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import Avatar from './Avatar'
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

/** "A", "A and B" or "A, B and C". */
function Names({ faces }: { faces: Face[] }) {
  return (
    <>
      {faces.map((face, i) => (
        <Fragment key={face.href ?? face.name}>
          {i > 0 && (i === faces.length - 1 ? ' and ' : ', ')}
          <Name face={face} />
        </Fragment>
      ))}
    </>
  )
}

const HAPPENED: Record<FeedPost['kind'], string> = {
  work: 'Shared their work',
  townhall: 'Posted a recording',
  citizens: 'Joined MoonDAO',
  team: 'Joined as a team',
}

function Post({ post }: { post: FeedPost }) {
  const [stillFailed, setStillFailed] = useState(false)
  const { kind, faces, title, body, videoStill, href, at } = post
  return (
    <article className={d.panel} data-testid={`post-${kind}`}>
      <header className={d.postHead}>
        <span className={d.faces}>
          {kind === 'townhall' ? (
            <span className={`${d.avatar} ${d.moon}`} aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/assets/MoonDAO-Logo-White.svg" alt="" />
            </span>
          ) : (
            faces.slice(0, 3).map((face) => <Avatar key={face.href ?? face.name} face={face} />)
          )}
        </span>
        <p className={d.byline}>
          <Names faces={faces} />
          <span className={d.when}>
            {HAPPENED[kind]}, {relativeTime(at)}
          </span>
        </p>
      </header>
      {title && <h3 className={d.postTitle}>{title}</h3>}
      {body && <p className={`${d.postBody} ${d.clamp}`}>{body}</p>}
      {videoStill && href && (
        <SmartLink href={href} className={d.still} aria-label={`Watch: ${title ?? 'the video'}`}>
          {!stillFailed && (
            <Image
              src={videoStill}
              alt=""
              fill
              sizes="(min-width: 700px) 640px, 100vw"
              onError={() => setStillFailed(true)}
            />
          )}
          <span className={d.play} aria-hidden />
        </SmartLink>
      )}
      {kind === 'work' && href && !videoStill && (
        <SmartLink href={href} className={d.seeWork}>
          See the work
        </SmartLink>
      )}
    </article>
  )
}

/** What people across MoonDAO have been doing, newest first. */
export default function Feed({ posts }: { posts: FeedPost[] }) {
  const [all, setAll] = useState(false)
  if (posts.length === 0) return null
  return (
    <section className={d.feed} data-cta-location="dashboard-feed">
      <h2 className={d.sectionTitle}>Latest</h2>
      {(all ? posts : posts.slice(0, FIRST_SHOWN)).map((post) => (
        <Post key={post.key} post={post} />
      ))}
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
