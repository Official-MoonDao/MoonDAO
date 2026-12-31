import { useNavBars } from '@/lib/layout/useNavBars'

function Bars() {
  const { mobile, desktop } = useNavBars()
  return (
    <>
      {mobile && <p>mobile bar</p>}
      {desktop && <p>desktop bar</p>}
    </>
  )
}

describe('useNavBars', () => {
  it('mounts only the bar the screen shows', () => {
    cy.viewport(1279, 800)
    cy.mount(<Bars />)
    cy.contains('desktop bar').should('not.exist')
    cy.contains('mobile bar')
  })

  it('keeps a bar that has been shown, so turning a tablet closes no dialog', () => {
    cy.viewport(1280, 800)
    cy.mount(<Bars />)
    cy.contains('mobile bar').should('not.exist')
    cy.contains('desktop bar')
    cy.viewport(1024, 1280)
    cy.contains('mobile bar')
    cy.contains('desktop bar')
  })
})
