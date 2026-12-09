import { useEffect, useRef, useState } from 'react'
import { chat, speak } from './api'
import { cards, starters } from './data'
import './styles.css'

function Speak({ text }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(false)
  const play = async () => {
    setBusy(true); setErr(false)
    try { await speak(text) } catch { setErr(true) }
    setBusy(false)
  }
  return (
    <button className="spk" onClick={play} disabled={busy} aria-label="Dengarkan">
      {err ? 'Coba lagi' : busy ? '…' : '▶'}
    </button>
  )
}

function Home({ go }) {
  const c = cards[new Date().getDate() % cards.length]
  return (
    <section className="home">
      <h1>Zeaa</h1>
      <p className="lead">Sedikit demi sedikit, sampai kamu siap di sana.</p>
      <div className="today">
        <p className="mute">Kalimat hari ini</p>
        <p className="zh">{c.zh}</p>
        <p className="py">{c.py}</p>
        <p>{c.id}</p>
        <Speak text={c.zh} />
      </div>
      <div className="row">
        <button className="btn" onClick={() => go('tutor')}>Ngobrol dengan Bao Bao</button>
        <button className="btn ghost" onClick={() => go('cards')}>Latih kartu</button>
      </div>
      <p className="mute foot">Dibuat khusus untukmu.</p>
    </section>
  )
}

const hello = { role: 'assistant', local: true, content: '你好，Zeaa！(Nǐ hǎo) Halo! Hari ini mau latihan apa?' }

function Tutor() {
  const [msgs, setMsgs] = useState([hello])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth' }), [msgs, busy])

  async function send(t) {
    t = t.trim()
    if (!t || busy) return
    const next = [...msgs, { role: 'user', content: t }]
    setMsgs(next); setText(''); setBusy(true)
    try {
      const history = next.filter((m) => !m.local).map(({ role, content }) => ({ role, content }))
      const reply = await chat(history)
      setMsgs([...next, { role: 'assistant', content: reply }])
    } catch {
      setMsgs([...next, { role: 'assistant', err: true, content: 'Tidak tersambung ke server. Cek koneksi, lalu kirim ulang.' }])
    }
    setBusy(false)
  }

  return (
    <section className="tutor">
      <div className="log">
        {msgs.map((m, i) => (
          <div key={i} className={'msg ' + m.role}>
            <p>{m.content}</p>
            {m.role === 'assistant' && !m.err && /[\u4e00-\u9fff]/.test(m.content) && <Speak text={m.content} />}
          </div>
        ))}
        {busy && <div className="msg assistant"><p>…</p></div>}
        <div ref={end} />
      </div>
      {msgs.length === 1 && (
        <div className="chips">{starters.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>
      )}
      <div className="composer">
        <textarea
          rows={1} value={text} placeholder="Tulis dalam Indonesia atau Mandarin"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text) } }}
        />
        <button className="btn" onClick={() => send(text)} disabled={busy}>Kirim</button>
      </div>
    </section>
  )
}

function Cards() {
  const [i, setI] = useState(0)
  const [show, setShow] = useState(false)
  const c = cards[i]
  const move = (d) => { setShow(false); setI((i + d + cards.length) % cards.length) }
  return (
    <section className="cards">
      <p className="mute">{i + 1} dari {cards.length}</p>
      <div className="card" onClick={() => setShow(!show)}>
        <p className="zh">{c.zh}</p>
        <p className="py">{c.py}</p>
        <p className={show ? 'meaning' : 'mute'}>{show ? c.id : 'Ketuk untuk lihat artinya'}</p>
      </div>
      <div className="row">
        <button className="btn ghost" onClick={() => move(-1)}>Sebelumnya</button>
        <Speak text={c.zh} />
        <button className="btn" onClick={() => move(1)}>Berikutnya</button>
      </div>
    </section>
  )
}

const tabs = [['home', 'Beranda'], ['tutor', 'Bao Bao'], ['cards', 'Kartu']]

export default function App() {
  const [tab, setTab] = useState('home')
  return (
    <div className="app">
      <header><span className="mark">Zeaa</span><span className="zhmark">加油</span></header>
      <main>
        <div hidden={tab !== 'home'}><Home go={setTab} /></div>
        <div hidden={tab !== 'tutor'}><Tutor /></div>
        <div hidden={tab !== 'cards'}><Cards /></div>
      </main>
      <nav>
        {tabs.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </nav>
    </div>
  )
}
