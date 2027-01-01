import CtaButton from '@/components/home/landing/CtaButton'
import c from '@/components/join/Campaign.module.css'

type JoinBarFrameProps = {
  shown: boolean
  ctaLocation: string
  title: string
  note?: string
  href: string
  cta: string
}

/** The bar that follows phone visitors down a campaign page. */
export default function JoinBarFrame({
  shown,
  ctaLocation,
  title,
  note,
  href,
  cta,
}: JoinBarFrameProps) {
  return (
    <aside
      className={c.bar}
      data-shown={shown}
      data-cta-location={ctaLocation}
      aria-label="Join MoonDAO"
    >
      <div className={c.barRow}>
        <p className={c.barWords}>
          <b>{title}</b>
          {note && <span>{note}</span>}
        </p>
        <CtaButton href={href} className={c.barButton}>
          {cta}
        </CtaButton>
      </div>
    </aside>
  )
}
