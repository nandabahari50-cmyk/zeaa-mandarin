import { useEffect, useMemo, useRef, useState } from 'react'
import Speak from './Speak'
import { allCards, dueCards, load, stats, streak, touch, bump } from './store'
import { raporMinggu } from './api'

export const Heart = ({ size = 14 }) => (
  <svg className="heart" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20.5s-7.5-4.6-7.5-10.1A4.3 4.3 0 0112 7.9a4.3 4.3 0 017.5 2.5c0 5.5-7.5 10.1-7.5 10.1z" fill="currentColor" fillOpacity=".15" />
  </svg>
)

export const Love = () => <p className="love"><Heart /> made with love from your bf, Dika</p>

const HELP = [
  ['Beranda', [
    ['Pesan dari Baobei', 'Diketik pelan pelan setiap kali kamu buka beranda.'],
    ['Rencana hari ini', 'Disusun baobei dari data belajarmu, bukan daftar tetap.'],
    ['Latih kartu', 'Buka kartu yang waktunya diulang.'],
  ]],
  ['Baobei (tutor)', [
    ['Kotak pilihan chat', 'Pindah ke percakapan lama. Tanda + untuk chat baru, tempat sampah untuk hapus.'],
    ['Ikon orang', 'Roleplay: pilih lawan bicara (kantor, hrd, apotek, restoran, imigrasi), lalu ngobrol seperti situasi asli.'],
    ['Ikon kamera', 'Lampirkan sampai 4 foto. Bisa ditambah teks, dan baru terkirim setelah kamu tekan panah kirim.'],
    ['Mikrofon', 'Ketuk untuk rekam VN, ketuk lagi untuk selesai dan kirim.'],
    ['Panah atas', 'Kirim pesan atau foto.'],
    ['▶ dan ▶ Pelan', 'Dengar balasan Baobei, normal atau lambat.'],
    ['+ Kartu', 'Simpan kalimat dari balasan ke Kosakata, supaya ikut diulang otomatis.'],
    ['Kirim suara', 'Kalau kamu minta suara, Baobei yang mengirim pesan suara, bukan kamu menekan tombol.'],
  ]],
  ['Kosakata', [
    ['Kartu (ketuk)', 'Lihat arti. Ketuk lagi untuk menutup.'],
    ['Susah / Pas / Gampang', 'Menentukan kapan kartu muncul lagi. Susah muncul sebentar lagi, Gampang jauh lebih lama.'],
    ['Kartu baru dari Baobei', 'Minta baobei menyusun kalimat baru sesuai topik yang kamu butuh.'],
  ]],
  ['Latih', [
    ['Dengar', 'Dengar kalimat, pilih artinya.'],
    ['Nada', 'Dengar kalimat, tentukan nada suku katanya.'],
    ['Pinyin', 'Tabel 21 awalan dan 32 akhiran, ketuk untuk dengar contoh. Ada latihan mendengarnya juga.'],
    ['Dikte', 'Dengar sekali lalu tulis, boleh hanzi atau pinyin tanpa nada.'],
    ['Ucap', 'Rekam suaramu, dinilai dari teks dan nada.'],
    ['Tulis', 'Jiplak hanzi dengan jari. Ada Undo dan Hapus.'],
  ]],
  ['Progres', [
    ['Angka atas', 'Streak, total kartu, sudah hafal, dan yang menunggu diulang.'],
    ['Grafik 7 hari', 'Berapa latihan yang kamu selesaikan tiap hari.'],
    ['Minta rapor', 'Baobei menulis 3 baris: yang naik, yang perlu diulang, saran minggu depan.'],
  ]],
  ['Alat', [
    ['Foto jadi kalimat', 'Foto menu atau papan, Baobei menerjemahkan dan membacakannya.'],
    ['Kalimat tunjuk', 'Kartu besar untuk ditunjukkan ke orang lain kalau kamu belum bisa bicara.'],
    ['Frasa penyelamat', '30 frasa penting per situasi. Ketuk ▶ untuk dengar, + kartu untuk menyimpan.'],
  ]],
]

export function Info({ onClose }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="mbox" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Panduan tombol">
        <div className="grip" />
        <div className="mhead">
          <h2>panduan tombol</h2>
          <button className="xbtn" onClick={onClose} aria-label="Tutup">✕</button>
        </div>
        <div className="mbody">
          {HELP.map(([t, rows]) => (
            <section key={t} className="help-sec">
              <p className="h2">{t}</p>
              <div className="help-list">
                {rows.map(([a, b]) => (
                  <div key={a} className="help-row">
                    <span className="help-a">{a}</span>
                    <span className="mute">{b}</span>
                  </div>
                ))}
              </div>
            </section>
          ))}
          <Love />
        </div>
      </div>
    </div>
  )
}

const han = (t) => [...new Set((t.match(/[\u4e00-\u9fff]/g) || []))]

export function Write() {
  const deck = useMemo(() => han(allCards().map((c) => c.zh).join('')), [])
  const [ch, setCh] = useState(() => deck[Math.floor(Math.random() * deck.length)])
  const [n, setN] = useState(0)
  const [rev, setRev] = useState(0) // penanda supaya tombol undo ikut aktif/nonaktif
  const cv = useRef(), pen = useRef(false), strokes = useRef([]), cur = useRef(null)
  const info = allCards().find((c) => c.zh.includes(ch))

  // gambar ulang semua coretan: dipakai setelah undo atau hapus
  const redraw = () => {
    const c = cv.current
    const g = c.getContext('2d')
    g.clearRect(0, 0, c.width, c.height)
    g.lineWidth = 9
    g.lineCap = g.lineJoin = 'round'
    g.strokeStyle = '#3b1c31'
    for (const st of strokes.current) {
      if (st.length < 2) continue
      g.beginPath()
      g.moveTo(st[0][0], st[0][1])
      for (let i = 1; i < st.length; i++) g.lineTo(st[i][0], st[i][1])
      g.stroke()
    }
  }

  useEffect(() => {
    const c = cv.current
    const r = c.getBoundingClientRect()
    c.width = r.width * 2
    c.height = r.height * 2
    strokes.current = []
    cur.current = null
    redraw()
    setRev((x) => x + 1)
  }, [ch])

  const pos = (e) => { const r = cv.current.getBoundingClientRect(); return [(e.clientX - r.left) * 2, (e.clientY - r.top) * 2] }
  const down = (e) => {
    pen.current = true
    try { cv.current.setPointerCapture(e.pointerId) } catch {}
    const p0 = pos(e)
    cur.current = [p0]
    strokes.current.push(cur.current)
    const g = cv.current.getContext('2d')
    g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#3b1c31'
    g.beginPath(); g.moveTo(p0[0], p0[1])
    setRev((x) => x + 1)
  }
  const move = (e) => {
    if (!pen.current || !cur.current) return
    const p1 = pos(e)
    cur.current.push(p1)
    const g = cv.current.getContext('2d')
    g.lineTo(p1[0], p1[1]); g.stroke()
  }
  const up = () => { if (pen.current) setN((x) => x + 1); pen.current = false }

  const undo = () => {
    strokes.current.pop()               // buang coretan terakhir
    cur.current = null
    redraw()
    setN((x) => Math.max(0, x - 1))
    setRev((x) => x + 1)
  }
  const clear = () => {
    strokes.current = []
    cur.current = null
    redraw()
    setN(0)
    setRev((x) => x + 1)
  }
  const next = (ok) => { if (ok !== undefined) { bump('write', ok, { zh: ch.zh }); touch() } setCh(deck[Math.floor(Math.random() * deck.length)]); setN(0) }
  const ada = strokes.current.length > 0

  return (
    <section className="cards">
      <p className="lead">Jiplak hanzi ini dengan jarimu.</p>
      <div className="pad">
        <span className="ghost zh" aria-hidden="true">{ch}</span>
        <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
      {info && <p className="mute" style={{ marginTop: 10 }}>Dari: {info.py}, {info.id}</p>}
      <div className="row wrap">
        <Speak text={ch} />
        <Speak text={ch} slow />
        <button className="btn ghost" onClick={undo} disabled={!ada} aria-label="Batalkan coretan terakhir">↶ Undo</button>
        <button className="btn ghost" onClick={clear} disabled={!ada} aria-label="Hapus semua coretan">Hapus</button>
        <button className="btn ghost" onClick={() => next(false)}>Susah</button>
        <button className="btn" onClick={() => next(true)}>Bisa</button>
      </div>
      <p className="mute" style={{ marginTop: 6 }}>
        {ada ? `${strokes.current.length} coretan` : 'kanvas masih kosong'}
      </p>
    </section>
  )
}

const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
export function Progress() {
  const [rap, setRap] = useState(null)
  const [rapBusy, setRapBusy] = useState(false)
  const ambilRapor = async (refresh) => {
    setRapBusy(true)
    try { setRap(await raporMinggu(refresh ? { refresh: true } : {})) } catch { setRap({ err: true }) }
    setRapBusy(false)
  }
  const s = stats(), srs = load('srs', {})
  const all = allCards()
  const known = all.filter((c) => (srs[c.zh]?.step ?? 0) >= 3).length
  const week = [...Array(7)].map((_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return [DAYS[d.getDay()], (s.log || {})[d.toLocaleDateString('sv')] || 0] })
  const max = Math.max(1, ...week.map((w) => w[1]))
  const q = s.q || {}
  const pct = (k) => (q[k]?.[1] ? Math.round((100 * q[k][0]) / q[k][1]) + '%' : '-')
  const box = (v, l) => <div className="stat-box"><b>{v}</b><span className="mute">{l}</span></div>
  return (
    <section className="cards">
      <div className="grid">{box(streak(), 'hari berturut')}{box(all.length, 'total kartu')}{box(known, 'sudah hafal')}{box(dueCards(srs).length, 'menunggu')}</div>
      <p className="mute" style={{ marginTop: 22 }}>Aktivitas 7 hari</p>
      <div className="bars">{week.map(([d, v]) => <div key={d}><i style={{ height: 8 + (v / max) * 60 }} /><span className="mute">{d}</span></div>)}</div>
      <p className="mute" style={{ marginTop: 22 }}>Skor latihan</p>
      <div className="grid">{box(pct('listen'), 'Listening')}{box(pct('tones'), 'Nada')}{box(pct('dikte'), 'Dikte')}{box(pct('speech'), 'Speaking')}{box(pct('write'), 'Writing')}</div>

      <p className="mute" style={{ marginTop: 22 }}>Rapor minggu ini</p>
      {!rap && <div className="row"><button className="btn ghost" onClick={() => ambilRapor(false)} disabled={rapBusy}>{rapBusy ? 'Menyusun…' : 'Minta rapor dari Baobei'}</button></div>}
      {rap && !rap.err && (
        <div className="rapor">
          <p className="note" style={{ marginTop: 0 }}>{rap.judul}</p>
          <ul className="plan">{(rap.poin || []).map((x, i) => <li key={i}>{x}</li>)}</ul>
          <div className="row">
            <button className="btn ghost" onClick={() => ambilRapor(true)} disabled={rapBusy}>{rapBusy ? 'Menyusun…' : 'Susun ulang'}</button>
          </div>
        </div>
      )}
      {rap && rap.err && <p className="mute">rapor gagal disusun. coba lagi nanti.</p>}
      <Love />
    </section>
  )
}
