import { Component } from 'react'

// Last-resort safety net for render-time exceptions. Without this, any
// uncaught throw inside the tree unmounts everything and leaves the user
// staring at a blank dark background with no recovery path. With it, we
// keep the chrome up and offer "Reload" so localStorage state is preserved.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack)
  }

  reset = () => this.setState({ error: null })
  reload = () => { if (typeof window !== 'undefined') window.location.reload() }

  render() {
    if (!this.state.error) return this.props.children

    const message = this.state.error?.message || String(this.state.error)
    return (
      <div
        className="flex items-center justify-center w-full h-screen p-6"
        style={{ background: '#0e0e14', color: '#e2e2e8' }}
      >
        <div
          className="flex flex-col gap-4 rounded-2xl p-6 max-w-md w-full"
          style={{ background: '#16161d', border: '1px solid #2a2a38' }}
        >
          <div>
            <h2 className="text-lg font-semibold mb-1" style={{ color: '#f87171' }}>Something went wrong</h2>
            <p className="text-sm" style={{ color: '#9ca3af' }}>
              The app hit an unexpected error. Your data is still saved locally — try
              reloading, or dismiss this banner to keep going.
            </p>
          </div>
          <pre
            className="text-xs whitespace-pre-wrap break-words p-3 rounded-lg max-h-32 overflow-y-auto"
            style={{ background: '#1e1e28', color: '#c4c4d4', border: '1px solid #2a2a38' }}
          >
            {message}
          </pre>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={this.reload}
              className="text-xs font-medium px-3 py-1.5 rounded-lg"
              style={{ background: '#6c63ff', color: 'white', border: 'none', cursor: 'pointer' }}
            >
              Reload
            </button>
            <button
              type="button"
              onClick={this.reset}
              className="text-xs font-medium px-3 py-1.5 rounded-lg"
              style={{ background: '#2a2a38', color: '#9ca3af', border: 'none', cursor: 'pointer' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    )
  }
}
