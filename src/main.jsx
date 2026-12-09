import { Component } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'

class Boundary extends Component {
  state = { err: null }
  static getDerivedStateFromError(err) { return { err } }
  render() {
    if (!this.state.err) return this.props.children
    return (
      <div style={{ padding: 32, textAlign: 'center' }}>
        <p style={{ marginBottom: 16 }}>Ada yang error. Data kamu aman.</p>
        <button className="btn" onClick={() => location.reload()}>Muat ulang</button>
      </div>
    )
  }
}

createRoot(document.getElementById('root')).render(<Boundary><App /></Boundary>)
