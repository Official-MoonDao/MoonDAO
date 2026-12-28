import { Component, type ReactNode } from 'react'

type Props = {
  children: ReactNode
  /** Shown in place of a 3D view that failed. Defaults to a short explanation. */
  fallback?: ReactNode
}
type State = { failed: boolean }

/**
 * three.js throws when the browser can't give it a WebGL context: hardware
 * acceleration off, a blocked GPU, or too many 3D tabs open. Without this the
 * error reaches PageErrorBoundary, which takes the whole page down with it.
 */
export default class GlobeErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error) {
    console.warn('[GlobeErrorBoundary] 3D view failed to start:', error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    if (this.props.fallback) return this.props.fallback
    return (
      <div className="flex min-h-[300px] w-full items-center justify-center p-6 text-center">
        <p className="max-w-sm text-sm text-white/60">
          The 3D view couldn&apos;t start in this browser. Turning on hardware acceleration or
          closing other 3D tabs usually fixes it.
        </p>
      </div>
    )
  }
}
