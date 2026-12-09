import { useMemo, useRef, useState } from 'react'
import Speak from './Speak'
import { stt, vision } from './api'
import { judge, toneName } from './tone'
import { b64, useMic } from './Rec'
import { addCards, allCards, bump, parse, sync, touch } from './store'

export function Gate({ onDone }) {
  const [v, setV] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true); setErr('')
    localStorage.setItem('key', v.trim())
    if ((await sync()) === 'auth') { localStorage.removeItem('key'); setErr('Kode salah. Cek lagi.'); setBusy(false) }
    else onDone()
  }
  return (
    <section className="home">
      <h1>Zeaa</h1>
      <p className="lead">Masukkan kode akses dari pacarmu.</p>
      <div className="composer">
        <input value={v} type="password" onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} placeholder="Kode akses" />
        <button className="btn" onClick={go} disabled={busy || !v.trim()}>Masuk</button>
      </div>
      {err && <p className="mute">{err}</p>}
    </section>
  )
}

const SETS = [
  [['mā', '妈', 'ibu'], ['má', '麻', 'rami'], ['mǎ', '马', 'kuda'], ['mà', '骂', 'memarahi']],
  [['shī', '诗', 'puisi'], ['shí', '十', 'sepuluh'], ['shǐ', '史', 'sejarah'], ['shì', '是', 'adalah']],
]
const rnd = (n) => Math.floor(Math.random() * n)

export function Tones() {
  const pick = () => ({ s: SETS[rnd(SETS.length)], i: rnd(4) })
  const [q, setQ] = useState(pick)
  const [a, setA] = useState(null)
  const done = a !== null
  return (
    <section className="cards">
      <p className="lead">Dengarkan, lalu pilih nadanya.</p>
      <div className="row"><Speak text={q.s[q.i][1]} /></div>
      <div className="opts">
        {q.s.map((x, i) => (
          <button key={x[0]} className={'opt' + (done ? (i === q.i ? ' ok' : i === a ? ' bad' : '') : '')}
            onClick={() => { if (!done) { setA(i); bump('tones', i === q.i, { zh: q.s[q.i][1] }); touch() } }}>{x[0]}, {x[2]}</button>
        ))}
      </div>
      {done && <>
        <p className="zh big">{q.s[q.i][1]}</p>
        <div className="row"><button className="btn" onClick={() => { setA(null); setQ(pick()) }}>Berikutnya</button></div>
      </>}
    </section>
  )
}

const han = (t) => t.replace(/[^\u4e00-\u9fff]/g, '')
const lcs = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0))
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] + 1 : Math.max(d[i - 1][j], d[i][j - 1])
  return d[a.length][b.length]
}

export function Speech() {
  const deck = useMemo(allCards, [])
  const [c, setC] = useState(() => deck[rnd(deck.length)])
  const [r, setR] = useState(null)
  const [busy, setBusy] = useState(false)
  const mic = useMic(async (blob) => {
    setBusy(true)
    try {
      // dua penilaian sekaligus: teks (STT) dan nada (kontur pitch rekaman)
      const [h, tn] = await Promise.all([
        stt(await b64(blob), blob.type).catch(() => ''),
        judge(blob, c.py).catch(() => null),
      ])
      const t = han(c.zh)
      const clean = (h || '').trim()
      setR({ h: clean, s: clean ? Math.round((100 * lcs(t, han(clean))) / t.length) : -1, tone: tn })
      const pct = clean ? Math.round((100 * lcs(t, han(clean))) / t.length) : 0
      bump('speech', pct >= 80, { zh: c.zh, pct, nada: tn ? tn.n + '/' + tn.total : null }); touch()
    } catch { setR({ h: '', s: -1 }) }
    setBusy(false)
  }, () => setR({ h: '', s: -2 }))
  return (
    <section className="cards">
      <p className="lead">Dengarkan contohnya, lalu ucapkan sendiri.</p>
      <div className="card" style={{ cursor: 'default' }}>
        <p className="zh">{c.zh}</p><p className="py">{c.py}</p><p className="mute">{c.id}</p>
      </div>
      <div className="row">
        <Speak text={c.zh} />
        <Speak text={c.zh} slow />
        <button className="btn" onClick={() => { setR(null); mic.toggle() }} disabled={busy}>{busy ? 'Memproses…' : mic.on ? 'Selesai' : 'Rekam'}</button>
        <button className="btn ghost" onClick={() => { setC(deck[rnd(deck.length)]); setR(null) }}>Ganti</button>
      </div>
      {r && <p className="note">{r.s === -2 ? 'Mikrofon tidak bisa dipakai. Izinkan akses mikrofon di pengaturan browser.' : r.s < 0 ? 'Tidak terdengar. Coba lagi lebih dekat ke mikrofon.' : r.s === 100 ? 'Pas! Terdengar: ' + r.h : `Terdengar: ${r.h} (${r.s}% cocok). Coba lagi pelan-pelan.`}</p>}
      {r && r.tone && (
        <div className="note tones">
          <p>Nada: {r.tone.n} dari {r.tone.total} suku kata pas.</p>
          <p className="mute">
            {r.tone.list.map((p, i) => (
              <span key={i} className={'tone' + (p.h === 0 ? ' x' : p.e === 5 || p.e === p.h ? ' ok' : ' bad')}>
                {i + 1}. {p.e === 5 ? 'netral' : toneName(p.e)}{p.e === 5 || p.e === p.h ? '' : ' → ' + toneName(p.h)}
              </span>
            ))}
          </p>
        </div>
      )}
    </section>
  )
}

const shrink = (f) => new Promise((ok, no) => {
  const i = new Image()
  i.onload = () => {
    const k = Math.min(1, 1280 / Math.max(i.width, i.height)), c = document.createElement('canvas')
    c.width = i.width * k; c.height = i.height * k
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height)
    ok(c.toDataURL('image/jpeg', 0.8).split(',')[1])
  }
  i.onerror = no
  i.src = URL.createObjectURL(f)
})

export function Photo() {
  const [st, setSt] = useState(null)
  const ref = useRef()
  const pick = async (e) => {
    const f = e.target.files[0]; e.target.value = ''
    if (!f) return
    setSt({ busy: true })
    try { setSt({ reply: await vision(await shrink(f)) }); touch() } catch { setSt({ err: true }) }
  }
  const found = st?.reply ? parse(st.reply) : []
  return (
    <div className="photo">
      <input ref={ref} type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      <button className="btn" onClick={() => ref.current.click()} disabled={st?.busy}>{st?.busy ? 'Membaca…' : 'Foto → terjemah'}</button>
      {st?.err && <p className="mute">Gagal membaca foto. Coba lagi.</p>}
      {st?.reply && (
        <div className="msg assistant">
          <p>{st.reply}</p>
          <div className="acts">
            <Speak text={st.reply} />
            {found.length > 0 && <button className="spk" onClick={() => addCards(found)}>+ Kartu ({found.length})</button>}
          </div>
        </div>
      )}
    </div>
  )
}
