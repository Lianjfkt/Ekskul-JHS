import { Component } from 'react'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  handleReload = () => {
    window.location.reload()
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null })
    window.location.href = '/'
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen w-full flex-col items-center justify-center bg-pixel-navy p-6 text-center text-pixel-white">
          <div className="max-w-md border-4 border-pixel-gray bg-pixel-panel p-6 shadow-lg">
            <h1 className="mb-2 font-retro text-2xl text-pixel-red">TERJADI KESALAHAN</h1>
            <p className="mb-4 text-sm text-pixel-peach/90">
              Maaf, aplikasi mengalami kendala tak terduga saat memuat halaman ini.
            </p>
            {this.state.error?.message && (
              <pre className="mb-5 max-h-32 overflow-auto border-2 border-pixel-gray bg-pixel-navy p-2 text-left text-xs text-pixel-red/90">
                {this.state.error.message}
              </pre>
            )}
            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="border-2 border-pixel-gray bg-pixel-blue px-4 py-2 font-retro text-xs text-white hover:opacity-90"
              >
                MUAT ULANG
              </button>
              <button
                type="button"
                onClick={this.handleReset}
                className="border-2 border-pixel-gray bg-pixel-navy px-4 py-2 font-retro text-xs text-pixel-peach hover:opacity-90"
              >
                KE BERANDA
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}

