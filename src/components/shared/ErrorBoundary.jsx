import { Component } from 'react'

/**
 * ErrorBoundary — tangkap error render di subtree React agar tidak crash seluruh app.
 * Bungkus tiap route/page besar dengan komponen ini.
 *
 * Usage:
 *   <ErrorBoundary>
 *     <SomePage />
 *   </ErrorBoundary>
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary] Uncaught error:', error, info.componentStack)
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col h-screen w-screen items-center justify-center bg-pixel-navy text-pixel-peach gap-6 p-8">
          <div className="pixel-box max-w-lg w-full text-center space-y-4">
            <p className="font-pixel text-[10px] text-pixel-red uppercase tracking-widest pixel-text-shadow">
              ⚠ System Error
            </p>
            <p className="font-retro text-lg text-pixel-peach">
              Terjadi kesalahan pada halaman ini.
            </p>
            {this.state.error?.message && (
              <pre className="text-left bg-pixel-panel border border-pixel-red/40 rounded-none p-3 text-xs text-pixel-red font-mono overflow-auto max-h-32">
                {this.state.error.message}
              </pre>
            )}
            <div className="flex gap-3 justify-center pt-2">
              <button
                onClick={this.handleReset}
                className="pixel-btn bg-pixel-blue text-pixel-navy border-pixel-gray px-4 py-2 font-pixel text-[10px]"
              >
                Coba Lagi
              </button>
              <button
                onClick={() => window.location.href = '/'}
                className="pixel-btn bg-pixel-panel text-pixel-peach border-pixel-gray px-4 py-2 font-pixel text-[10px]"
              >
                Kembali ke Home
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

export default ErrorBoundary

