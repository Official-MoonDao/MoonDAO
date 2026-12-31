import AdminPage from '../../components/admin/AdminPage'
import CitizenInvites from '../../components/admin/CitizenInvites'

export default function CitizenInvitesAdmin() {
  return (
    <AdminPage
      title="Citizen invite links"
      intro="One-time links that discount the first year of citizenship."
      description="Generate one-time citizenship invite links at 100%, 50%, or 20% off."
      signIn="Sign in with an operator wallet to make citizen invite links."
      notAllowed="This wallet isn’t on the operator allowlist. Ask an admin to add your address."
    >
      <CitizenInvites />
    </AdminPage>
  )
}
