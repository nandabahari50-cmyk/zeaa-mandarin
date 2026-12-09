import { useMemo, useRef, useState } from 'react'
import Speak from './Speak'
import { stt, vision } from './api'
import { judge, toneName, tones } from './tone'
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

const rnd = (n) => Math.floor(Math.random() * n)
const VOW = 'aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ'
const SYL = new RegExp(`[^${VOW}]*[${VOW}]+(?:ng|n|r)?`, 'gi')
const NADA = { 1: 'datar', 2: 'naik', 3: 'turun lalu naik', 4: 'turun' }

// Soal nada diambil dari kartu yang dia pelajari, bukan daftar tetap.
// Jadi jumlahnya ikut bertambah setiap kali ada kartu baru dari AI.
function buatSoal() {
  const deck = allCards().filter((c) => /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(c.py || ''))
  if (!deck.length) return null
  const c = deck[rnd(deck.length)]
  const syls = (String(c.py).match(SYL) || []).filter((x) => /[${VOW}]/i.test(x) || true)
  const ts = tones(c.py)
  const kandidat = syls.map((x, i) => ({ x, t: ts[i] || 5 })).filter((o) => o.t >= 1 && o.t <= 4)
  if (!kandidat.length) return null
  const pick = kandidat[rnd(kandidat.length)]
  return { c, syl: pick.x, tone: pick.t, py: c.py, zh: c.zh }
}

export function Tones() {
  const [q, setQ] = useState(() => buatSoal())
  const [a, setA] = useState(null)
  const done = a !== null

  if (!q) return (
    <section className="cards">
      <p className="lead">Belum ada kartu untuk soal nada.</p>
      <p className="mute">Tambah kartu dulu di tab Kosakata, lalu kembali ke sini.</p>
    </section>
  )

  const jawab = (t) => {
    if (done) return
    setA(t)
    bump('tones', t === q.tone, { zh: q.zh })
    touch()
  }

  return (
    <section className="cards">
      <p className="mute">Nada suku kata mana yang kamu dengar?</p>
      <div className="card" style={{ cursor: 'default' }}>
        <p className="zh">{q.zh}</p>
        <p className="py">{q.py}</p>
      </div>
      <div className="row">
        <Speak text={q.zh} />
        <Speak text={q.zh} slow />
      </div>
      <div className="opts">
        {[1, 2, 3, 4].map((t) => (
          <button key={t} className={'opt' + (done ? (t === q.tone ? ' ok' : t === a ? ' bad' : '') : '')}
            onClick={() => jawab(t)}>{NADA[t]}</button>
        ))}
      </div>
      {done && <>
        <p className="note">
          {a === q.tone ? 'Tepat. ' : 'Belum tepat. '}
          Suku kata <b>{q.syl}</b> itu nada {q.tone}, {NADA[q.tone]}.
        </p>
        <div className="row"><button className="btn" onClick={() => { setA(null); setQ(buatSoal()) }}>Berikutnya</button></div>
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
