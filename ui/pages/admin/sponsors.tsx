import AdminPage from '@/components/admin/AdminPage'
import SponsorPipeline from '@/components/executive/SponsorPipeline'

// Operator-only sponsor pipeline. Gated to the `OPERATORS` allowlist by `AdminPage` and again on
// `/api/operator/sponsors` via `isOperator`. The page shell carries no data of its own, so the
// API gate is the real one.
export default function Sponsors() {
  return (
    <AdminPage
      title="Sponsors"
      intro="Who we’re talking to, what’s next, and the page each company sees."
      description="Sponsor pipeline for MoonDAO operators."
      signIn="Sign in with an operator wallet to see sponsors."
      notAllowed="This wallet can’t see sponsors. They are open to MoonDAO operators only."
    >
      <SponsorPipeline />
    </AdminPage>
  )
}
