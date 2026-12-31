import Link from 'next/link'
import Backdrop from '@/components/home/citizen/Backdrop'
import CitizenButton from '@/components/home/citizen/CitizenButton'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/not-found/NotFound.module.css'

const PLACES = [
  { href: '/projects', label: 'Projects' },
  { href: '/launch', label: 'Missions' },
  { href: '/network', label: 'Citizens' },
  { href: '/news', label: 'News' },
]

export default function NotFound() {
  return (
    <>
      <WebsiteHead title="Page not found" robots="noindex" />
      <div className={home.root}>
        <section className={`${home.print} ${styles.scene}`}>
          <Backdrop src="/assets/home-print/earthrise.webp" focus="68% 40%" priority>
            <div className={styles.shade} />
          </Backdrop>
          <div className={home.wrap}>
            <h1 className={home.display}>This page isn’t here</h1>
            <p className={`${home.lead} ${styles.lead}`}>
              It may have moved or been taken down, or the address may have a typo.
            </p>
            <nav className={styles.links} aria-label="Places to go next">
              <CitizenButton href="/">Go to the homepage</CitizenButton>
              {PLACES.map(({ href, label }) => (
                <Link key={href} href={href}>
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </section>
      </div>
      <NoticeFooter isFullwidth />
    </>
  )
}
