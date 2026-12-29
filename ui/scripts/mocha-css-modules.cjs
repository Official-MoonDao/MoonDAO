/**
 * Lets Node load components that import a CSS module. Each class name stands for itself,
 * so `styles.card` is 'card'.
 */
require.extensions['.css'] = (module) => {
  const names = new Proxy({}, { get: (_, name) => String(name) })
  module.exports = { __esModule: true, default: names }
}
