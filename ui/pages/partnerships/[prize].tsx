import {
  MOONDAO_PROOF,
  NIGHT_SHIFT_OPERATIONS,
  OPERATIONS_COVERS,
  PARTNERSHIPS_EMAIL,
  PRIZE_STATUS_NOTE,
  SPONSORED_PRIZES,
  SPONSOR_CALL_URL,
  SPONSOR_PACKAGES,
  SPONSOR_TERMS,
  formatUSD,
  prizeSummary,
} from 'const/prizeSponsorship'
import type { GetStaticPaths, GetStaticProps } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import { trackSponsorCtaClick } from '@/lib/analytics/ga4'
import home from '@/components/home/citizen/CitizenHome.module.css'
import WebsiteHead from '@/components/layout/Head'
import { NoticeFooter } from '@/components/layout/NoticeFooter'
import styles from '@/components/project/Partnerships.module.css'

type Props = { slug: string }

export const getStaticPaths: GetStaticPaths = () => ({
  paths: SPONSORED_PRIZES.map(({ slug }) => ({ params: { prize: slug } })),
  fallback: false,
})

export const getStaticProps: GetStaticProps<Props> = ({ params }) => ({
  props: { slug: String(params?.prize) },
})

// One Letter or A4 page when printed. The site chrome around it comes from
// Layout, so print hides everything except the sheet.
export default function PrizeBrief({ slug }: Props) {
  const prize = SPONSORED_PRIZES.find((item) => item.slug === slug)
  if (!prize) return null
  const isNightShift = prize.slug === 'night-shift'

  return (
    <>
      <WebsiteHead
        title={`${prize.name} sponsor brief`}
        description={`${prizeSummary(
          prize
        )} One page on how a team wins, the sponsorships and the terms.`}
      />
      <div className={`${home.root} ${styles.briefPage}`}>
        <div className={styles.briefWrap}>
          <div className={styles.briefTop}>
            <div className={styles.links}>
              <Link href="/partnerships">All prizes to sponsor</Link>
            </div>
            <button
              type="button"
              className={home.button}
              onClick={() => {
                trackSponsorCtaClick({ action: 'print_brief', cta_location: `brief_${prize.slug}` })
                window.print()
              }}
            >
              Print or save as PDF
            </button>
          </div>

          <article className="brief">
            <header>
              <div>
                <h1>{prize.name}</h1>
                <p className="sub">Sponsor brief</p>
              </div>
              <Image src="/Original_Black.png" alt="MoonDAO" width={150} height={42} priority />
            </header>

            <p className="lead">{prizeSummary(prize)}</p>

            <h2>The problem</h2>
            <p>{prize.problem.join(' ')}</p>

            <h2>How a team wins</h2>
            <dl className="grid2">
              {prize.requirements.map(({ title, detail }) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{detail}</dd>
                </div>
              ))}
            </dl>

            <h2>Ways to sponsor</h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">Sponsorship</th>
                  <th scope="col" className="num">
                    Price
                  </th>
                  <th scope="col" className="num">
                    To the purse
                  </th>
                  <th scope="col" className="num">
                    To run it
                  </th>
                  <th scope="col">What you get</th>
                </tr>
              </thead>
              <tbody>
                {SPONSOR_PACKAGES.map((item) => (
                  <tr key={item.id}>
                    <th scope="row">
                      {item.name}
                      <span>{item.availability}</span>
                    </th>
                    <td className="num" data-label="Price">
                      {formatUSD(item.priceUSD)}
                    </td>
                    <td className="num" data-label="To the purse">
                      {formatUSD(item.purseUSD)}
                    </td>
                    <td className="num" data-label="To run it">
                      {formatUSD(item.operationsUSD)}
                    </td>
                    <td>{item.includes.join('. ')}.</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="note">
              {isNightShift ? `${OPERATIONS_COVERS} ${NIGHT_SHIFT_OPERATIONS}` : OPERATIONS_COVERS}
            </p>

            <h2>Terms</h2>
            <dl className="grid2">
              {SPONSOR_TERMS.map(({ question, answer, nightShiftNote }) => (
                <div key={question}>
                  <dt>{question}</dt>
                  <dd>{isNightShift && nightShiftNote ? `${answer} ${nightShiftNote}` : answer}</dd>
                </div>
              ))}
            </dl>

            <h2>About MoonDAO</h2>
            <p>
              An open community working toward a lasting human presence on the Moon.{' '}
              {MOONDAO_PROOF.map(({ value, label }) => `${value} ${label}`).join('. ')}.
            </p>

            <footer>
              <p>
                <strong>Next step:</strong> book a call with Pablo, MoonDAO’s founder, at{' '}
                <a href={SPONSOR_CALL_URL}>{SPONSOR_CALL_URL.replace('https://', '')}</a>, or write
                to <a href={`mailto:${PARTNERSHIPS_EMAIL}`}>{PARTNERSHIPS_EMAIL}</a>.
              </p>
              <p className="note">{PRIZE_STATUS_NOTE[prize.status]}</p>
            </footer>
          </article>
        </div>
      </div>
      <NoticeFooter isFullwidth />

      <style jsx>{`
        .brief {
          background: #fff;
          color: #1c1f2b;
          padding: 40px 44px;
          border-radius: 12px;
          font-size: 16px;
          line-height: 1.5;
        }
        header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 24px;
          border-bottom: 2px solid #1c1f2b;
          padding-bottom: 14px;
        }
        h1 {
          font-size: 38px;
          font-weight: 700;
          line-height: 1.1;
          color: #1c1f2b;
        }
        .sub {
          margin-top: 2px;
          color: #555b6e;
        }
        .lead {
          margin-top: 16px;
          font-size: 19px;
          line-height: 1.45;
        }
        h2 {
          margin: 24px 0 6px;
          font-size: 18px;
          font-weight: 700;
          color: #1c1f2b;
        }
        .grid2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px 28px;
        }
        dt {
          font-weight: 600;
        }
        dd {
          color: #3c4254;
        }
        table {
          width: 100%;
          border-collapse: collapse;
        }
        th,
        td {
          padding: 7px 14px 7px 0;
          border-bottom: 1px solid #d5d8e0;
          text-align: left;
          vertical-align: top;
          font-weight: 400;
        }
        thead th {
          color: #555b6e;
          white-space: nowrap;
        }
        tbody th {
          font-weight: 600;
          white-space: nowrap;
        }
        tbody th span {
          display: block;
          font-weight: 400;
          color: #555b6e;
        }
        .num {
          text-align: right;
          font-variant-numeric: tabular-nums;
          white-space: nowrap;
        }
        .note {
          margin-top: 6px;
          color: #555b6e;
        }
        footer {
          margin-top: 20px;
          border-top: 2px solid #1c1f2b;
          padding-top: 12px;
        }
        a {
          text-decoration: underline;
        }
        @media (max-width: 640px) {
          .brief {
            padding: 24px 20px;
          }
          h1 {
            font-size: 30px;
          }
          header {
            flex-wrap: wrap;
            gap: 8px 16px;
          }
          header :global(img) {
            width: 110px;
            height: auto;
          }
          .grid2 {
            grid-template-columns: 1fr;
          }
        }
        /* No room for five columns: each sponsorship becomes a block of its own. */
        @media screen and (max-width: 720px) {
          thead {
            position: absolute;
            width: 1px;
            height: 1px;
            overflow: hidden;
            clip-path: inset(50%);
          }
          tbody tr {
            display: grid;
            grid-template-columns: repeat(3, auto);
            justify-content: space-between;
            gap: 8px 12px;
            padding: 14px 0;
            border-bottom: 1px solid #d5d8e0;
          }
          tbody th,
          tbody td {
            padding: 0;
            border: 0;
            text-align: left;
          }
          tbody th,
          tbody td:last-child {
            grid-column: 1 / -1;
          }
          td[data-label]::before {
            content: attr(data-label);
            display: block;
            color: #555b6e;
          }
        }
      `}</style>
      <style jsx global>{`
        @media print {
          @page {
            margin: 10mm 12mm;
          }
          html,
          body {
            background: #fff !important;
          }
          body *:not(:has(.brief)):not(.brief):not(.brief *) {
            display: none !important;
          }
          body *:has(.brief) {
            display: block !important;
            position: static !important;
            width: auto !important;
            max-width: none !important;
            height: auto !important;
            min-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #fff !important;
            overflow: visible !important;
          }
          .brief {
            padding: 0 !important;
            border-radius: 0 !important;
            font-size: 11.5px !important;
            line-height: 1.4 !important;
          }
          .brief table {
            font-size: 11.5px !important;
            line-height: 1.4 !important;
          }
          .brief h1 {
            font-size: 28px !important;
          }
          .brief .lead {
            margin-top: 10px !important;
            font-size: 15px !important;
          }
          .brief h2 {
            margin: 10px 0 4px !important;
            font-size: 14px !important;
          }
          .brief .grid2 {
            gap: 6px 28px !important;
          }
          .brief th,
          .brief td {
            padding-top: 5px !important;
            padding-bottom: 5px !important;
          }
          .brief footer {
            margin-top: 12px !important;
            padding-top: 8px !important;
          }
        }
      `}</style>
    </>
  )
}
