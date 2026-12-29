import { useEffect } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { sepolia } from '@/lib/rpc/chains'
import JuiceProviders from '@/lib/juicebox/JuiceProviders'

describe('<JuiceProviders />', () => {
  let mounts: number
  function Page() {
    useEffect(() => {
      mounts += 1
    }, [])
    return <p>Mission page</p>
  }
  const tree = (
    <JuiceProviders projectId={1} selectedChain={sepolia}>
      <Page />
    </JuiceProviders>
  )

  beforeEach(() => {
    mounts = 0
  })

  it('mounts the page once', () => {
    cy.mount(tree)
    cy.contains('Mission page')
    cy.wait(100).then(() => expect(mounts).to.equal(1))
  })

  it('still matches server HTML', () => {
    const errors: unknown[] = []
    const host = document.createElement('div')
    document.body.append(host)
    host.innerHTML = renderToString(tree)
    expect(host.textContent).to.equal('Mission page')
    const root = hydrateRoot(host, tree, { onRecoverableError: (error) => errors.push(error) })
    cy.wrap(host).contains('Mission page')
    cy.wait(100).then(() => {
      expect(errors).to.deep.equal([])
      root.unmount()
      host.remove()
    })
  })
})
