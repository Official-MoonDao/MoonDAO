import AdminPage from '@/components/admin/AdminPage'
import RenewalsDashboard from '@/components/executive/RenewalsDashboard'

// Operator-only renewals list. Gated to the `OPERATORS` allowlist by `AdminPage` and again on
// `/api/operator/renewals` via `isOperator`. The page shell carries no data of its own, so the
// API gate is the real one.
export default function Renewals() {
  return (
    <AdminPage
      title="Renewals"
      intro="Who is due to renew, what it’s worth, and what to send them."
      description="Team and Citizen renewals for MoonDAO operators."
      signIn="Sign in with an operator wallet to see renewals."
      notAllowed="This wallet can’t see renewals. They are open to MoonDAO operators only."
    >
      <RenewalsDashboard />
    </AdminPage>
  )
}
