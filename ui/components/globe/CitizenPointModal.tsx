import { XMarkIcon } from '@heroicons/react/24/outline'
import Image from 'next/image'
import Link from 'next/link'
import { useEffect } from 'react'
import { getIPFSGateway } from '@/lib/ipfs/gateway'
import { generatePrettyLinkWithId } from '@/lib/subscription/pretty-links'
import Modal from '../layout/Modal'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './CitizenPointModal.module.css'

type CitizenPointModalProps = {
  selectedPoint: any
  setEnabled: (enabled: boolean) => void
}

/** The Citizens who live at one place on the map. */
export default function CitizenPointModal({ selectedPoint, setEnabled }: CitizenPointModalProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEnabled(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setEnabled])

  const citizens = selectedPoint?.citizens ?? []

  return (
    <Modal
      id="point-modal"
      setEnabled={setEnabled}
      showCloseButton={false}
      className="fixed inset-0 z-[9999] flex animate-fadeIn items-center justify-center overflow-auto bg-[#03051ccc] p-4"
    >
      <div
        className={`${home.root} ${styles.card}`}
        role="dialog"
        aria-modal="true"
        aria-label={selectedPoint?.formattedAddress}
      >
        <div className={styles.top}>
          <div>
            <h2 className={home.title}>{selectedPoint?.formattedAddress}</h2>
            <p className={styles.count}>
              {citizens.length} {citizens.length === 1 ? 'Citizen' : 'Citizens'}
            </p>
          </div>
          <button
            id="close-modal"
            type="button"
            aria-label="Close"
            className={styles.close}
            onClick={() => setEnabled(false)}
          >
            <XMarkIcon aria-hidden="true" />
          </button>
        </div>

        <div className={styles.people}>
          {citizens.map((c: any) => {
            const imageSrc = getIPFSGateway(c.image)
            return (
              <Link
                className={styles.person}
                href={`/citizen/${generatePrettyLinkWithId(c.name, c.id)}`}
                key={c.id}
              >
                <span className={styles.face}>
                  {imageSrc && <Image src={imageSrc} alt={c.name} width={160} height={160} />}
                </span>
                <p className={styles.name}>{c.name}</p>
              </Link>
            )
          })}
        </div>
      </div>
    </Modal>
  )
}
