/**
 * Replace a module for one spec. `cy.stub` can't change the named exports of an
 * ES module, so the fake goes in webpack's cache instead. Call this before
 * requiring the component, with an id from `require.resolve`.
 */
export function mockModule(id: string, exports: Record<string, unknown>) {
  require.cache[id] = { id, exports, loaded: true } as unknown as NodeModule
}

/**
 * `PrivyWeb3Button` renders its signed-out button first and swaps it in an
 * effect. A command that starts in between would hold the old element.
 */
export function settlePrivyButton() {
  // eslint-disable-next-line cypress/no-unnecessary-waiting
  cy.wait(150)
}
