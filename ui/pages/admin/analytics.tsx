import AdminPage from '../../components/admin/AdminPage'
import AnalyticsDashboard from '@/components/executive/AnalyticsDashboard'

// Operator-only site analytics. Gated to the `OPERATORS` allowlist by `AdminPage` and again
// on `/api/operator/analytics` via `isOperator`, which is the real gate since the page shell
// carries no data of its own.
export default function Analytics() {
  return (
    <AdminPage
      title="Site analytics"
      intro="Who visits moondao.com, how they find it, and what they do there."
      description="Google Analytics overview for MoonDAO operators."
      signIn="Sign in with an operator wallet to see the site’s analytics."
      notAllowed="This wallet can’t see the site’s analytics. They are open to MoonDAO operators only."
    >
      <AnalyticsDashboard />
    </AdminPage>
  )
}
