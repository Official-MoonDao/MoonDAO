import AdminPage from '../../components/admin/AdminPage'
import ExecutiveFinancials from '@/components/executive/ExecutiveFinancials'

// Executive-only financial overview. Gated to the `OPERATORS` allowlist in `const/config.ts` by
// `AdminPage` and again on `/api/eb/financial-summary` via the `isOperator` middleware. The page
// shell carries no numbers of its own, so the API gate is the real one.
export default function FinancialOverview() {
  return (
    <AdminPage
      title="Financial overview"
      intro="What MoonDAO holds, spends and earns, and how long the money lasts."
      description="Executive Branch financial overview: assets, burn rate, revenue and runway."
      signIn="Sign in with an Executive Branch wallet to see the financial overview."
      notAllowed="This wallet can’t see the financial overview. It is open to the Executive Branch only."
    >
      <ExecutiveFinancials />
    </AdminPage>
  )
}
