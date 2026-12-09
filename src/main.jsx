import { Component } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'

// Tanpa ini, satu error saat render membuat seluruh halaman jadi kosong
// (cuma background pink) tanpa pesan apa pun. Sekarang Zeaa melihat tombol
// muat ulang, bukan layar mati.
class Batas extends Component {
  constructor(p) {
    super(p)
    this.state = { err: null }
  }

  static getDerivedStateFromError(err) {
    return { err }
  }

  componentDidCatch(err) {
    console.error('[zeaa] render error:', err)
  }

  render() {
    if (!this.state.err) return this.props.children
    return (
      <div className="app">
        <header><span className="mark">Zeaa</span><span className="zhmark">加油</span></header>
        <main>
          <section className="home">
            <p className="lead">Ada yang tersendat di halaman ini.</p>
            <p className="mute">Datamu tidak hilang. Muat ulang untuk lanjut.</p>
            <div className="row">
              <button className="btn" onClick={() => location.reload()}>Muat ulang</button>
            </div>
            <p className="mute" style={{ fontSize: 11, opacity: 0.6 }}>
              {String((this.state.err && this.state.err.message) || '').slice(0, 120)}
            </p>
          </section>
        </main>
      </div>
    )
  }
}

createRoot(document.getElementById('root')).render(
  <Batas>
    <App />
  </Batas>,
)
