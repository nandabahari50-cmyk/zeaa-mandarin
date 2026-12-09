import { useEffect, useMemo, useRef, useState } from 'react'
import { chat, stt } from './api'
import { b64, useMic } from './Rec'
import { cards, notes, show, starters } from './data'
import { addCards, allCards, dueCards, grade, load, parse, save, streak, sync, touch } from './store'
import Speak from './Speak'
import { Gate, Photo, Speech, Tones } from './extra'
import './styles.css'

function Home({ go }) {
  const d = new Date().getDate()
  const c = cards[d % cards.length]
  const n = dueCards(load('srs', {})).length
  const s = streak()
  return (
    <section className="home">
      <h1>Zeaa</h1>
      <p className="lead">Sedikit demi sedikit, sampai kamu siap di sana.</p>
      <p className="note">{notes[d % notes.length]}</p>
      <p className="mute stat">{s > 0 ? `${s} hari berturut-turut. ` : 'Mulai streak hari ini. '}{n} kartu menunggu.</p>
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
    </section>
  )
}

const hello = { role: 'assistant', local: true, content: '你好，Zeaa！(Nǐ hǎo) Halo! Hari ini mau latihan apa?' }
const FRESH = [hello]
const newId = () => Date.now().toString(36)

function Tutor() {
  const [chats, setChats] = useState(() => load('chats', []))
  const [id, setId] = useState(() => load('chats', [])[0]?.id ?? newId())
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState({})
  const [hear, setHear] = useState('')
  const end = useRef(null)
  const cur = chats.find((c) => c.id === id)
  const msgs = cur?.m ?? FRESH
  // Kurung kurawal wajib: tanpa itu arrow mengembalikan nilai, dan React 18
  // menganggap nilai balik effect sebagai cleanup lalu memanggilnya
  // ("destroy is not a function") sehingga seluruh halaman jadi kosong.
  useEffect(() => {
    save('chats', chats.map((c) => ({ ...c, m: (c.m || []).map(({ url, ...r }) => r) })))
  }, [chats])
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [msgs, busy])

  const put = (m) => setChats((cs) =>
    [{
      id,
      t: String(m.find((x) => x.role === 'user')?.content || 'Chat baru').slice(0, 26),
      m,
    }, ...cs.filter((c) => c.id !== id)].slice(0, 30))
  const del = () => {
    if (!confirm('Hapus chat ini?')) return
    setChats((cs) => cs.filter((c) => c.id !== id)); setId(newId())
  }

  async function send(t, vn) {
    t = t.trim()
    if (!t || busy) return
    const next = [...msgs, { role: 'user', content: t, ...vn }]
    put(next); setText(''); setBusy(true); touch()
    try {
      const history = next.filter((m) => !m.local && !m.err).map(({ role, content, vn }) => ({ role, content: vn ? '[VN] ' + content : content }))
      const reply = await chat(history)
      put([...next, { role: 'assistant', content: reply || 'Maaf, balasannya kosong. Coba kirim lagi.' }])
    } catch {
      put([...next, { role: 'assistant', err: true, content: 'Tidak tersambung ke server. Cek koneksi, lalu kirim ulang.' }])
    }
    setBusy(false)
  }

  const mic = useMic(async (blob) => {
    setHear('Mendengarkan…')
    try {
      const h = ((await stt(await b64(blob), blob.type)) || '').trim()
      if (!h) setHear('Suaranya tidak terdengar. Coba lagi lebih dekat ke mikrofon.')
      else { setHear(''); await send(h, { vn: true, url: URL.createObjectURL(blob) }) }
    } catch { setHear('VN gagal diproses. Coba lagi.') }
  }, () => setHear('Mikrofon tidak bisa dipakai. Izinkan akses mikrofon di pengaturan browser.'))

  return (
    <section className="tutor">
      <div className="bar">
        <select value={id} onChange={(e) => setId(e.target.value)} aria-label="Riwayat chat">
          {!cur && <option value={id}>Chat baru</option>}
          {chats.map((c) => <option key={c.id} value={c.id}>{c.t}</option>)}
        </select>
        <button className="btn ghost" onClick={() => setId(newId())} disabled={!cur}>Chat baru</button>
        {cur && <button className="btn ghost" onClick={del}>Hapus</button>}
      </div>
      <div className="log">
        {msgs.map((m, i) => {
          const found = m.role === 'assistant' ? parse(m.content) : []
          return (
            <div key={i} className={'msg ' + m.role}>
              <p>{m.vn ? '🎤 ' : ''}{m.content}</p>
              {m.url && <audio controls src={m.url} className="vn" />}
              <div className="acts">
                {m.role === 'assistant' && !m.err && /[\u4e00-\u9fff]/.test(m.content) && <><Speak text={m.content} /><Speak text={m.content} slow /></>}
                {found.length > 0 && <button className="spk" disabled={busy} onClick={() => send('Ajari aku cara mengucapkan: ' + found.map((f) => f.zh).join(' ') + ' (per suku kata, nada, dan tips)')}>Ajari ucapan</button>}
                {found.length > 0 && (
                  <button className="spk" disabled={added[id + i]} onClick={() => { addCards(found); setAdded({ ...added, [id + i]: 1 }) }}>
                    {added[id + i] ? 'Tersimpan di kartu' : `+ Kartu (${found.length})`}
                  </button>
                )}
              </div>
            </div>
          )
        })}
        {busy && <div className="msg assistant"><p>…</p></div>}
        <div ref={end} />
      </div>
      {!cur && <div className="chips">{starters.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>}
      {(hear || mic.on) && <p className="mute" style={{ padding: '0 16px' }}>{mic.on ? 'Merekam… ketuk Selesai kalau sudah.' : hear}</p>}
      <div className="composer">
        <button className={'btn ghost' + (mic.on ? ' on' : '')} onClick={mic.toggle} disabled={busy} aria-label="Rekam VN">{mic.on ? 'Selesai' : 'VN'}</button>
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
  const [p, setP] = useState(() => load('srs', {}))
  const [open, setOpen] = useState(false)
  const due = dueCards(p)
  const c = due[0]
  if (!c) return <section className="cards"><p className="lead">Semua kartu sudah selesai untuk sekarang. Kembali lagi nanti, atau ngobrol dengan Bao Bao untuk kartu baru.</p></section>
  const rate = (g) => { setP(grade(c.zh, g)); setOpen(false) }
  return (
    <section className="cards">
      <p className="mute">{due.length} kartu menunggu</p>
      <div className="card" onClick={() => setOpen(!open)}>
        <p className="zh">{c.zh}</p>
        <p className="py">{c.py}</p>
        <p className={open ? 'meaning' : 'mute'}>{open ? c.id : 'Ketuk untuk lihat artinya'}</p>
      </div>
      <div className="row">
        <Speak text={c.zh} />
        {open && <>
          <button className="btn ghost" onClick={() => rate(0)}>Susah</button>
          <button className="btn ghost" onClick={() => rate(1)}>Pas</button>
          <button className="btn" onClick={() => rate(2)}>Gampang</button>
        </>}
      </div>
    </section>
  )
}

function Listen() {
  const deck = useMemo(allCards, [])
  const make = () => {
    const a = deck[Math.floor(Math.random() * deck.length)]
    const mix = (l) => [...l].sort(() => Math.random() - 0.5)
    return { a, o: mix([a, ...mix(deck.filter((x) => x !== a)).slice(0, 2)]) }
  }
  const [q, setQ] = useState(make)
  const [pick, setPick] = useState(null)
  const [sc, setSc] = useState([0, 0])
  const choose = (x) => { if (pick) return; setPick(x); setSc(([r, t]) => [r + (x === q.a), t + 1]); touch() }
  return (
    <section className="cards">
      <p className="mute">Skor {sc[0]} dari {sc[1]}</p>
      <p className="lead">Dengarkan, lalu pilih artinya.</p>
      <div className="row"><Speak text={q.a.zh} /></div>
      <div className="opts">
        {q.o.map((x) => (
          <button key={x.zh} className={'opt' + (pick ? (x === q.a ? ' ok' : x === pick ? ' bad' : '') : '')} onClick={() => choose(x)}>{x.id}</button>
        ))}
      </div>
      {pick && <>
        <p className="zh big">{q.a.zh}</p>
        <p className="py">{q.a.py}</p>
        <div className="row"><button className="btn" onClick={() => { setPick(null); setQ(make()) }}>Soal berikutnya</button></div>
      </>}
    </section>
  )
}

function Quiz() {
  const [m, setM] = useState('listen')
  return (
    <>
      <div className="bar seg">
        {[['listen', 'Dengar'], ['tones', 'Nada'], ['speech', 'Ucap']].map(([k, l]) => (
          <button key={k} className={'btn ghost' + (m === k ? ' on' : '')} onClick={() => setM(k)}>{l}</button>
        ))}
      </div>
      {m === 'listen' ? <Listen /> : m === 'tones' ? <Tones /> : <Speech />}
    </>
  )
}

function Show() {
  const [s, setS] = useState(null)
  if (s) return (
    <div className="sheet" onClick={() => setS(null)}>
      <p className="zh">{s.zh}</p>
      <p className="mute">{s.py} Ketuk untuk menutup.</p>
    </div>
  )
  return (
    <section className="cards">
      <Photo />
      <p className="lead">Tunjukkan layar ini ke orang lain kalau kamu belum bisa bicara.</p>
      <div className="list">
        {show.map((x) => <button key={x.zh} onClick={() => setS(x)}><span>{x.id}</span><span className="zh">{x.zh}</span></button>)}
      </div>
    </section>
  )
}

const tabs = [['home', 'Beranda'], ['tutor', 'Bao Bao'], ['cards', 'Kartu'], ['quiz', 'Latih'], ['show', 'Alat']]

export default function App() {
  const [tab, setTab] = useState('home')
  const [st, setSt] = useState('boot')
  useEffect(() => {
    if (localStorage.getItem('key')) sync().then((r) => setSt(r === 'auth' ? 'gate' : 'ready'))
    else setSt('gate')
  }, [])
  if (st === 'boot') return <div className="app"><p className="mute" style={{ padding: 24 }}>Memuat…</p></div>
  if (st === 'gate') return <div className="app"><Gate onDone={() => setSt('ready')} /></div>
  return (
    <div className="app">
      <header><span className="mark">Zeaa</span><span className="zhmark">加油</span></header>
      <main>
        <div hidden={tab !== 'tutor'}><Tutor /></div>
        {tab === 'home' && <div><Home go={setTab} /></div>}
        {tab === 'cards' && <div><Cards /></div>}
        {tab === 'quiz' && <div><Quiz /></div>}
        {tab === 'show' && <div><Show /></div>}
      </main>
      <nav>
        {tabs.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </nav>
    </div>
  )
}
