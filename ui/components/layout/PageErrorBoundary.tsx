import Router from 'next/router'
import { Component, type ErrorInfo, type ReactNode } from 'react'
import home from '../home/citizen/CitizenHome.module.css'
import styles from './PageErrorBoundary.module.css'

type Props = { children: ReactNode }
type State = { error: Error | null }

/**
 * React unmounts the whole tree when an error escapes rendering or an effect
 * cleanup. Without a boundary the site goes blank and the console only shows
 * minified React frames. This keeps the layout up, offers a retry, and logs the
 * component stack so the failing component can be named.
 */
export default class PageErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[PageErrorBoundary]', error, info.componentStack)
  }

  // One route can serve many addresses, such as /project/1 and /project/2. The next one
  // may be fine, so it gets its own try.
  retry = () => {
    if (this.state.error) this.setState({ error: null })
  }

  componentDidMount() {
    Router.events.on('routeChangeComplete', this.retry)
  }

  componentWillUnmount() {
    Router.events.off('routeChangeComplete', this.retry)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className={`${home.root} ${styles.error}`} role="alert">
        <h1 className={home.title}>Something went wrong on this page.</h1>
        <p>Try again. If that doesn&apos;t help, reload the page.</p>
        <div className={styles.actions}>
          <button type="button" className={home.button} onClick={this.retry}>
            Try again
          </button>
          <button type="button" className={home.ghost} onClick={() => window.location.reload()}>
            Reload the page
          </button>
        </div>
      </div>
    )
  }
}
