import { useState } from 'react'
import { speak } from './api'

export default function Speak({ text, slow }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  const play = async () => {
    setBusy(true); setErr(false)
    try { await speak(text, slow) } catch { setErr(true) }
    setBusy(false)
  }
  return (
    <button className="spk" onClick={play} disabled={busy} aria-label={slow ? 'Dengarkan pelan' : 'Dengarkan'}>
      {err ? 'Coba lagi' : busy ? '…' : slow ? '▶ Pelan' : '▶'}
    </button>
  )
}
