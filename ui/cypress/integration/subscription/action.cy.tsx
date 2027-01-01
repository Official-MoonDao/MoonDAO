import Action from '@/components/subscription/Action'

describe('<Action />', () => {
  let props: any

  beforeEach(() => {
    props = {
      title: 'Test Title',
      description: 'Test Description',
      icon: <span>Icon</span>,
      onClick: cy.stub(),
    }

    cy.mount(<Action {...props} />)
  })

  it('Renders with title, description, and icon', () => {
    cy.contains('button', props.title).should('contain', props.description)
    cy.get('span').should('contain', 'Icon')
  })

  it('Calls onClick when clicked', () => {
    cy.get('[data-testid="action-container"]').click()
    cy.wrap(props.onClick).should('have.been.calledOnce')
  })

  it('Renders as disabled when disabled prop is true', () => {
    const disabledProps = { ...props, disabled: true }
    cy.mount(<Action {...disabledProps} />)

    cy.get('[data-testid="action-container"]')
      .should('be.disabled')
      .and('have.css', 'cursor', 'not-allowed')
  })

  it('Does not call onClick when disabled', () => {
    const disabledProps = { ...props, disabled: true }
    cy.mount(<Action {...disabledProps} />)

    cy.get('[data-testid="action-container"]').click({ force: true })
    cy.wrap(props.onClick).should('not.have.been.called')
  })

  it('Can be pressed when not disabled', () => {
    cy.get('[data-testid="action-container"]').should('be.enabled')
  })
})
