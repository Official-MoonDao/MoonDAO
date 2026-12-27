import MailingList from '@/components/layout/MailingList'
import Reveal from './Reveal'
import styles from './CitizenHome.module.css'
import s from './Sections.module.css'

/** For people who read the whole page and are not ready to pay yet. */
export default function NewsletterStrip() {
  return (
    <section
      className={`${s.newsletter} ${styles.print}`}
      data-testid="newsletter"
      aria-labelledby="newsletter-title"
    >
      <Reveal className={`${styles.wrap} ${s.newsletterRow}`}>
        <div>
          <h2 id="newsletter-title" className={styles.title}>
            Not ready yet?
          </h2>
          <p className={`${styles.body} mt-2`}>Follow along with our free newsletter.</p>
        </div>
        <MailingList submitLabel="Subscribe" compact ctaLocation="home_newsletter" />
      </Reveal>
    </section>
  )
}
