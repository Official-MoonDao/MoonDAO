import MailingList from '@/components/layout/MailingList'
import SiteDialog from '@/components/layout/SiteDialog'

/** Newsletter signup in a pop-up. It stays open to say what to do next. */
export function NewsletterSubModal({ setEnabled }: { setEnabled: (open: boolean) => void }) {
  return (
    <SiteDialog
      id="newsletter-sub-modal-backdrop"
      title="Get the newsletter"
      intro="Updates from MoonDAO, by email."
      onClose={() => setEnabled(false)}
    >
      <MailingList ctaLocation="modal" />
    </SiteDialog>
  )
}
