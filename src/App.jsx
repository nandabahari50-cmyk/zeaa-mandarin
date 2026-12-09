import { useEffect, useMemo, useRef, useState } from 'react'
import { aiCards, chat, hariIni, planHarian, stt, ttsBlob, vision } from './api'
import { b64, useMic } from './Rec'
import { cards, milestones, notes, show, starters } from './data'
import { addCards, allCards, bump, dueCards, grade, load, parse, save, streak, sync, touch } from './store'
import Speak from './Speak'
import { Gate, Photo, Speech, Tones } from './extra'
import { Info, Love, Progress, Write, Heart } from './more'
import Pinyin from './pinyin'
import { Dikte, Frasa } from './latihan'
import './styles.css'

// diketik pelan pelan setiap kali Beranda dibuka, seperti pesan yang baru datang
// empat tanda nada yang bergerak sesuai konturnya, pengganti titik titik biasa
function Mengetik() {
  return (
    <div className="msg assistant ngetik" role="status" aria-label="Baobei sedang mengetik">
      <svg className="nada n1" viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M3 9h10" /></svg>
      <svg className="nada n2" viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M3 10L13 3" /></svg>
      <svg className="nada n3" viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M3 4q5 9 10 0" /></svg>
      <svg className="nada n4" viewBox="0 0 16 12" width="16" height="12" aria-hidden="true"><path d="M3 3l10 7" /></svg>
      <em>lagi ngetik</em>
    </div>
  )
}

function Typed({ text, speed = 34 }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    setN(0)
    const halus = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (halus) { setN(text.length); return }
    let i = 0
    const id = setInterval(() => {
      i += 1
      setN(i)
      if (i >= text.length) clearInterval(id)
    }, speed)
    return () => clearInterval(id)
  }, [text])
  return (
    <p className="lead typed">
      {text.slice(0, n)}
      {n < text.length && <span className="caret" aria-hidden="true" />}
    </p>
  )
}

function Home({ go }) {
  const d = new Date().getDate()
  const c = cards[d % cards.length]
  const n = dueCards(load('srs', {})).length
  const s = streak()
  const [plan, setPlan] = useState(() => load('daily', null))

  // Baobei yang menyusun agenda hari ini, bukan daftar tetap di kode
  useEffect(() => {
    const berHanzi = (x) => /[\u4e00-\u9fff]/.test(String(x || ''))
    const basi = plan && (plan.note || (plan.plan || []).join(' '))
    const kotor = plan && (berHanzi(plan.note) || (plan.plan || []).some(berHanzi))
    if (plan && plan.dibuat === hariIni() && !kotor) return
    planHarian({ refresh: !!kotor || !basi }).then((p) => { if (p && p.note) { save('daily', p); setPlan(p) } }).catch(() => {})
  }, [])

  const pesan = (plan && plan.note) || milestones[s] || notes[d % notes.length]
  return (
    <section className="home">
      <h1>Zeaa</h1>
      <p className="from">from baobei:</p>
      <Typed text="Belajar pelan² ya, sayang. Sedikit demi sedikit sampai kamu siap mengejar mimpi kamu di China. aku percaya kamu pasti bisa" />
      <p className="note">{pesan}</p>
      <p className="mute stat">{s > 0 ? `${s} hari berturut-turut. ` : 'Mulai streak hari ini. '}{n} kartu menunggu.</p>
      {plan && plan.plan && plan.plan.length > 0 && (
        <div className="today">
          <p className="mute">Rencana hari ini{plan.fokus ? ` · ${plan.fokus}` : ''}</p>
          <ul className="plan">
            {plan.plan.map((x, i) => <li key={i}>{x}</li>)}
          </ul>
        </div>
      )}
      <div className="today">
        <p className="mute">Kalimat hari ini</p>
        <p className="zh">{c.zh}</p>
        <p className="py">{c.py}</p>
        <p>{c.id}</p>
        <Speak text={c.zh} />
        <Speak text={c.zh} slow />
      </div>
      <div className="row">
        <button className="btn" onClick={() => go('tutor')}>Ngobrol dengan Baobei</button>
        <button className="btn ghost" onClick={() => go('cards')}>Latih kartu</button>
      </div>
      <p className="mute" style={{ fontSize: 10, opacity: 0.45, marginTop: 14 }}>
        versi {typeof __BUILD__ === 'undefined' ? 'dev' : __BUILD__}
      </p>
      <Love />
    </section>
  )
}

const hello = { role: 'assistant', local: true, content: '你好，Zeaa！(Nǐ hǎo) Halo! Aku Baobei. Mau latihan apa hari ini?' }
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
  useEffect(() => {
    const ringan = chats.map((c) => ({ ...c, m: (c.m || []).map(({ url, audio, ...r }) => r) }))
    let json = JSON.stringify(ringan)
    if (json.length > 380000) {
      // penyimpanan terbatas: foto di chat lama dilepas satu per satu, teksnya tetap
      const salinan = JSON.parse(json)
      for (let i = salinan.length - 1; i >= 0 && JSON.stringify(salinan).length > 300000; i--) {
        salinan[i].m = salinan[i].m.map((m) => (m.foto && m.foto.length ? { ...m, foto: [] } : m))
      }
      save('chats', salinan)
      return
    }
    save('chats', ringan)
  }, [chats])
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs, busy])

  const put = (m) => setChats((cs) =>
    [{ id, t: String(m.find((x) => x.role === 'user')?.content ?? 'Chat').slice(0, 26), m }, ...cs.filter((c) => c.id !== id)].slice(0, 30))
  const del = () => {
    if (!confirm('Hapus chat ini?')) return
    setChats((cs) => cs.filter((c) => c.id !== id)); setId(newId())
  }

  async function send(t, vn) {
    t = String(t || '').trim()
    const foto = lampiran.slice()
    if ((!t && !foto.length) || busy) return

    setBusy(true); setText(''); setLampiran([]); touch()
    const urls = foto.map((f) => f.thumb || f.url)
    const pesanUser = { role: 'user', content: t || 'lihat foto ini', ...(urls.length ? { foto: urls } : {}), ...vn }
    put([...msgs, pesanUser])

    let isi = pesanUser.content
    if (foto.length) {
      const hasil = []
      let galat = ''
      for (const f of foto) {
        const r = await bacaFoto(f.file)
        if (r.teks) hasil.push(r.teks)
        else if (r.err) galat = r.err
      }
      const kebaca = hasil.filter(Boolean)
      if (!kebaca.length) {
        setBusy(false)
        put([...msgs, pesanUser, { role: 'assistant', err: true, content: 'fotonya gagal dibaca (' + (galat || 'server tidak mengembalikan teks') + '). coba foto ulang atau screenshot dulu.' }])
        return
      }
      isi = [t, ...kebaca.map((h, i) => `[foto ${i + 1}] ${h}`)].filter(Boolean).join('\n')
    }

    const next = [...msgs, { ...pesanUser, content: isi }]
    try {
      const history = next.filter((m) => !m.local && !m.err).map(({ role, content, vn }) => ({ role, content: vn ? '[VN] ' + content : content }))
      const res = await chat(history)
      const msg = { role: 'assistant', sumber: res.sumber || [], say: res.say || '', content: String(res.reply || '').trim() || '不好意思，请再说一遍。(Bù hǎoyìsi, qǐng zài shuō yí biàn) = maaf, tolong ulangi sekali lagi.' }
      if (res.voice && res.reply) {
        try {
          const s0 = (res.suara && res.suara[0]) || null
          const blob = await ttsBlob((s0 && s0.teks) || res.say || res.reply, !!(s0 && s0.lambat))
          if (blob) msg.audio = URL.createObjectURL(blob)
        } catch {}
      }
      if (Array.isArray(res.kartu) && res.kartu.length) {
        addCards(res.kartu)
        msg.kartu = res.kartu.length
      }
      put([...next, msg])
    } catch {
      put([...next, { role: 'assistant', err: true, content: 'Tidak tersambung ke server. Cek koneksi, lalu kirim ulang.' }])
    }
    setBusy(false)
  }

  const fotoRef = useRef(null)
  const [rpBuka, setRpBuka] = useState(false)
  const PERAN = [
    ['rekan kerja di kantor', 'rekan kerja di kantor'],
    ['hrd saat wawancara', 'hrd saat wawancara kerja'],
    ['apoteker di apotek', 'apoteker di apotek'],
    ['pelayan restoran', 'pelayan di restoran'],
    ['petugas imigrasi', 'petugas imigrasi di bandara'],
  ]
  const [lampiran, setLampiran] = useState([])
  function tambahFoto(files) {
    const daftar = [...files].slice(0, 4 - lampiran.length)
    for (const f of daftar) {
      const id = Math.random().toString(36).slice(2)
      setLampiran((l) => [...l, { id, file: f, url: URL.createObjectURL(f), thumb: '' }].slice(0, 4))
      thumbData(f)
        .then((thumb) => setLampiran((l) => l.map((x) => (x.id === id ? { ...x, thumb } : x))))
        .catch(() => {})
    }
  }
  function buangFoto(id) {
    setLampiran((l) => l.filter((x) => x.id !== id))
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
        <button className="gbtn" onClick={() => setId(newId())} disabled={!cur} aria-label="Chat baru">{I.plus}</button>
        {cur && <button className="gbtn" onClick={del} aria-label="Hapus chat">{I.trash}</button>}
      </div>
      <div className="log">
        {msgs.map((m, i) => {
          const found = m.role === 'assistant' ? parse(m.content) : []
          return (
            <div key={i} className={'msg ' + m.role}>
              <p>{m.vn ? '🎤 ' : ''}{m.content}</p>
              {(m.url || m.audio) && <audio controls preload="metadata" src={m.url || m.audio} className="vn" />}
              {m.foto && m.foto.length > 0 && <div className="foto-row">{m.foto.map((u, i) => <img key={i} src={u} alt={'foto ' + (i + 1)} />)}</div>}
              {m.sumber && m.sumber.length > 0 && (
                <ul className="sumber">
                  {m.sumber.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer">{x.judul}</a></li>)}
                </ul>
              )}
              <div className="acts">
                {m.role === 'assistant' && !m.err && /[\u4e00-\u9fff]/.test(m.content) && <><Speak text={m.say || m.content} /><Speak text={m.say || m.content} slow /></>}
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
        {busy && <Mengetik />}
        <div ref={end} />
      </div>
      {!cur && <div className="chips">{(load('daily', {}).starters?.length ? load('daily', {}).starters : starters).map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}</div>}
      {(hear || mic.on) && <p className="mute" style={{ padding: '0 16px' }}>{mic.on ? 'Merekam… ketuk Selesai kalau sudah.' : hear}</p>}
      {rpBuka && (
        <div className="bar seg peran">
          {PERAN.map(([l, v]) => (
            <button key={v} className="btn ghost" onClick={() => { setRpBuka(false); send('[roleplay: ' + v + ']') }}>{l}</button>
          ))}
        </div>
      )}
      {lampiran.length > 0 && (
        <div className="lampiran">
          {lampiran.map((l) => (
            <div key={l.id} className="lampiran-item">
              <img src={l.url} alt="lampiran" />
              <button onClick={() => buangFoto(l.id)} aria-label="Hapus foto">×</button>
            </div>
          ))}
          <span className="mute">{lampiran.length} foto siap dikirim</span>
        </div>
      )}
      <div className="composer">
        <button className={'gbtn' + (rpBuka ? ' on' : '')} onClick={() => setRpBuka((v) => !v)} disabled={busy} aria-label="Roleplay">{I.peran}</button>
        <button className="gbtn" onClick={() => fotoRef.current?.click()} disabled={busy} aria-label="Kirim foto">{I.photo}</button>
        <button className={'gbtn' + (mic.on ? ' rec' : '')} onClick={mic.toggle} disabled={busy} aria-label={mic.on ? 'Selesai merekam' : 'Rekam VN'}>{mic.on ? I.stop : I.mic}</button>
        <textarea
          rows={1} value={text} placeholder="Tulis dalam Indonesia atau Mandarin"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(text) } }}
        />
        <input ref={fotoRef} type="file" accept="image/*" multiple style={{ display: 'none' }}
          onChange={(e) => { tambahFoto(e.target.files); e.target.value = '' }} />
        <button className="gbtn send" onClick={() => send(text)} disabled={busy || (!text.trim() && lampiran.length === 0)} aria-label="Kirim">{I.up}</button>
      </div>
    </section>
  )
}

function Cards() {
  const [p, setP] = useState(() => load('srs', {}))
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const due = dueCards(p)
  const c = due[0]

  // kalau stok menipis, kartu dari rencana harian AI langsung dimasukkan
  useEffect(() => {
    const daily = load('daily', null)
    if (!daily || daily.dipakai === hariIni()) return
    if (due.length >= 5 || !Array.isArray(daily.kartu) || !daily.kartu.length) return
    addCards(daily.kartu)
    save('daily', { ...daily, dipakai: hariIni() })
    setP(load('srs', {}))
  }, [])

  // kartu baru disusun AI sesuai topik yang dia butuh, bukan cuma isi bawaan
  const more = async (topic) => {
    if (busy) return
    setBusy(true); setMsg('')
    try {
      const have = allCards().map((x) => x.zh)
      const list = await aiCards({ n: 5, topic, existing: have.slice(-40) })
      addCards(list)
      setP(load('srs', load('srs', {})))
      setMsg(`${list.length} kartu baru masuk.`)
    } catch {
      setMsg('Gagal menyusun kartu. Coba lagi sebentar.')
    }
    setBusy(false)
  }

  const gen = (
    <div className="row wrap">
      <button className="btn ghost" onClick={() => more('')} disabled={busy}>
        {busy ? 'Menyusun…' : 'Kartu baru dari Baobei'}
      </button>
      <button className="btn ghost" onClick={() => more('kantor dan rapat')} disabled={busy}>Kantor</button>
      <button className="btn ghost" onClick={() => more('makan, menu, pesan makanan')} disabled={busy}>Makan</button>
      <button className="btn ghost" onClick={() => more('transportasi, DiDi, alamat')} disabled={busy}>Transport</button>
      {msg && <p className="mute">{msg}</p>}
    </div>
  )

  if (!c) return (
    <section className="cards">
      <p className="lead">Semua kartu sudah selesai untuk sekarang.</p>
      <p className="mute">Tambah kartu baru, atau ngobrol dengan Baobei.</p>
      {gen}
    </section>
  )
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
        <Speak text={c.zh} slow />
        {open && <>
          <button className="btn ghost" onClick={() => rate(0)}>Susah</button>
          <button className="btn ghost" onClick={() => rate(1)}>Pas</button>
          <button className="btn" onClick={() => rate(2)}>Gampang</button>
        </>}
      </div>
      {gen}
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
  const choose = (x) => { if (pick) return; setPick(x); setSc(([r, t]) => [r + (x === q.a), t + 1]); bump('listen', x === q.a, { zh: q.a.zh }); touch() }
  return (
    <section className="cards">
      <p className="mute">Skor {sc[0]} dari {sc[1]}</p>
      <p className="lead">Dengarkan, lalu pilih artinya.</p>
      <div className="row"><Speak text={q.a.zh} /><Speak text={q.a.zh} slow /></div>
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
        {[['listen', 'Dengar'], ['tones', 'Nada'], ['pinyin', 'Pinyin'], ['dikte', 'Dikte'], ['speech', 'Ucap'], ['write', 'Tulis']].map(([k, l]) => (
          <button key={k} className={'btn ghost' + (m === k ? ' on' : '')} onClick={() => setM(k)}>{l}</button>
        ))}
      </div>
      {m === 'listen' ? <Listen /> : m === 'tones' ? <Tones /> : m === 'pinyin' ? <Pinyin /> : m === 'dikte' ? <Dikte /> : m === 'write' ? <Write /> : <Speech />}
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
    <section className="cards alat">
      <div className="alat-card">
        <div>
          <p className="h2" style={{ marginTop: 0 }}>Foto jadi kalimat</p>
          <p className="mute">foto menu, papan, atau label. Baobei bacakan artinya.</p>
        </div>
        <Photo />
      </div>

      <p className="h2">Kalimat tunjuk</p>
      <p className="mute">tunjukkan layar ini kalau kamu belum bisa bicara</p>
      <div className="tunjuk-grid">
        {show.map((x) => (
          <button key={x.zh} className="tunjuk-card" onClick={() => setS(x)}>
            <span className="zh-sm">{x.zh}</span>
            <span className="mute">{x.id}</span>
          </button>
        ))}
      </div>

      <Frasa />
    </section>
  )
}

const ic = (d) => <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
const I = {
  peran: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a4 4 0 110 8 4 4 0 010-8z"/><path d="M4 21c0-3.3 3.6-6 8-6s8 2.7 8 6"/></svg>,
  photo: <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 8.5h3l1.6-2h6.8L17 8.5h3a1 1 0 011 1v8a1 1 0 01-1 1H4a1 1 0 01-1-1v-8a1 1 0 011-1z"/><circle cx="12" cy="13" r="3.2"/></svg>,
  home: ic(<><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /></>),
  chat: ic(<path d="M5 5h14a2 2 0 012 2v8a2 2 0 01-2 2H11l-5 4v-4H5a2 2 0 01-2-2V7a2 2 0 012-2z" />),
  cards: ic(<><rect x="4" y="7" width="16" height="13" rx="3" /><path d="M7 4h10" /></>),
  quiz: ic(<><path d="M4 14v-2a8 8 0 0116 0v2" /><rect x="3" y="14" width="4" height="6" rx="1.5" /><rect x="17" y="14" width="4" height="6" rx="1.5" /></>),
  tool: ic(<><rect x="3" y="8" width="18" height="12" rx="3" /><path d="M9 8V6a2 2 0 012-2h2a2 2 0 012 2v2" /></>),
  plus: ic(<path d="M12 5v14M5 12h14" />),
  trash: ic(<><path d="M5 7h14M10 7V4h4v3" /><path d="M7 7l1 13h8l1-13" /></>),
  mic: ic(<><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0014 0M12 18v3" /></>),
  stop: ic(<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />),
  chart: ic(<><path d="M5 20V11M12 20V5M19 20v-7" /></>),
  info: ic(<><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.01" /></>),
  up: ic(<path d="M12 19V5M6 11l6-6 6 6" />),
}
// thumbnail kecil yang ikut tersimpan, biar foto tetap muncul setelah refresh
async function thumbData(file, maks = 420, kualitas = 0.62) {
  let kerja = file
  try { kerja = (await keJpeg(file)).file } catch {}
  const b64 = await kecilkan(kerja, maks, kualitas)
  return 'data:image/jpeg;base64,' + b64
}

// baca 64 byte pertama, jangan percaya ekstensi (cara hermes): heic dari iphone sering dinamai .jpg
async function jenisAsli(file) {
  const b = new Uint8Array(await file.slice(0, 64).arrayBuffer())
  const teks = (a, z) => String.fromCharCode(...b.slice(a, z))
  if (b[0] === 0xff && b[1] === 0xd8) return 'jpeg'
  if (b[0] === 0x89 && b[1] === 0x50) return 'png'
  if (b[0] === 0x47 && b[1] === 0x49) return 'gif'
  if (b[0] === 0x42 && b[1] === 0x4d) return 'bmp'
  if (teks(8, 12) === 'WEBP') return 'webp'
  if (teks(4, 8) === 'ftyp') {
    const merek = [teks(8, 12)]
    for (let i = 16; i + 4 <= b.length; i += 4) merek.push(teks(i, i + 4))
    if (merek.some((m) => ['avif', 'avis', 'av01'].includes(m))) return 'avif'
    if (merek.some((m) => ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'].includes(m))) return 'heic'
  }
  return 'lain'
}

// heic dan avif tidak bisa digambar canvas di banyak browser, ubah dulu ke jpeg
async function keJpeg(file) {
  const jenis = await jenisAsli(file)
  if (jenis !== 'heic' && jenis !== 'avif') return { file, jenis }
  const mod = await import(/* @vite-ignore */ 'https://esm.sh/heic2any@0.0.4')
  const heic2any = mod.default || mod
  const keluaran = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.92 })
  const blob = Array.isArray(keluaran) ? keluaran[0] : keluaran
  return { file: new File([blob], 'foto.jpg', { type: 'image/jpeg' }), jenis: 'heic (dikonversi)' }
}

async function kecilkan(file, maks = 1568, kualitas = 0.85) {
  // createImageBitmap paling toleran, termasuk foto besar dari galeri iphone
  let bmp = null
  try { bmp = await createImageBitmap(file) } catch { bmp = null }
  if (!bmp) {
    bmp = await new Promise((ok, no) => {
      const img = new Image()
      img.onload = () => ok(img)
      img.onerror = () => no(new Error('browser tidak bisa membaca format ini'))
      img.src = URL.createObjectURL(file)
    })
  }
  const w = bmp.width || bmp.naturalWidth
  const h = bmp.height || bmp.naturalHeight
  if (!w || !h) throw new Error('ukuran gambar tidak terbaca')
  const skala = Math.min(1, maks / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * skala)
  c.height = Math.round(h * skala)
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', kualitas).split(',')[1]
}

// tangga ukuran seperti hermes: turunkan sisi panjang dan kualitas sampai masuk anggaran
async function bacaFoto(file) {
  let kerja = file
  let jenis = 'lain'
  try {
    const r = await keJpeg(file)
    kerja = r.file
    jenis = r.jenis
  } catch (e) {
    return { teks: '', err: 'konversi heic gagal: ' + (e && e.message ? e.message : 'tidak diketahui') }
  }
  const tangga = [[1568, 0.85], [1280, 0.75], [1024, 0.65], [800, 0.55]]
  let err = null
  for (const [maks, q] of tangga) {
    try {
      const b64 = await kecilkan(kerja, maks, q)
      const teks = String((await vision(b64)) || '').trim()
      if (teks) return { teks, ukuran: maks }
    } catch (e) {
      err = e && e.message ? e.message : String(e)
    }
  }
  return { teks: '', err: (err || 'tidak ada teks') + ' [' + jenis + ']' }
}

const tabs = [['home', 'Beranda', I.home], ['tutor', 'Baobei', I.chat], ['cards', 'Kosakata', I.cards], ['quiz', 'Latih', I.quiz], ['prog', 'Progres', I.chart], ['show', 'Alat', I.tool]]

export default function App() {
  const [tab, setTab] = useState('home')
  const [st, setSt] = useState('boot')
  const [help, setHelp] = useState(false)
  useEffect(() => {
    if (localStorage.getItem('key')) sync().then((r) => setSt(r === 'auth' ? 'gate' : 'ready'))
    else setSt('gate')
  }, [])
  if (st === 'boot') return <div className="app"><p className="mute" style={{ padding: 24 }}>Memuat…</p></div>
  if (st === 'gate') return <div className="app"><Gate onDone={() => setSt('ready')} /></div>
  return (
    <div className="app">
      <header><span className="mark">Zeaa</span><span className="zhmark">加油 <Heart size={12} /></span><button className="gbtn mini" onClick={() => setHelp(true)} aria-label="Info tombol">{I.info}</button></header>
      {help && <Info onClose={() => setHelp(false)} />}
      <main>
        <div hidden={tab !== 'tutor'}><Tutor /></div>
        {tab === 'home' && <div><Home go={setTab} /></div>}
        {tab === 'cards' && <div><Cards /></div>}
        {tab === 'quiz' && <div><Quiz /></div>}
        {tab === 'prog' && <div><Progress /></div>}
        {tab === 'show' && <div><Show /></div>}
      </main>
      <nav>
        {tabs.map(([k, l, i]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)} aria-current={tab === k ? 'page' : undefined}>{i}<span>{l}</span></button>
        ))}
      </nav>
    </div>
  )
}
