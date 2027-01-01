/** How a toast looks: the house panel, over any page. The tokens are on `:root` in globals.css. */
const toastStyle = {
  maxWidth: 'min(28rem, calc(100vw - 2rem))',
  padding: '0.75rem 1rem',
  border: '1px solid var(--rule)',
  borderRadius: '0.8rem',
  background: 'var(--panel)',
  color: 'var(--ink)',
  fontSize: '1rem',
  lineHeight: 1.4,
}

export default toastStyle
