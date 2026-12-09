import { useEffect, useMemo, useRef, useState } from 'react'
import Speak from './Speak'
import { allCards, dueCards, load, stats, streak, touch, bump } from './store'

export const Heart = ({ size = 14 }) => (
  <svg className="heart" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20.5s-7.5-4.6-7.5-10.1A4.3 4.3 0 0112 7.9a4.3 4.3 0 017.5 2.5c0 5.5-7.5 10.1-7.5 10.1z" fill="currentColor" fillOpacity=".15" />
  </svg>
)

export const Love = () => <p className="love"><Heart /> made with love from your bf, Dika</p>

const HELP = [
  ['Beranda', [
    ['Ngobrol dengan Bao Bao', 'Pindah ke tutor AI untuk latihan ngobrol.'],
    ['Latih kartu', 'Buka kartu kosakata yang waktunya diulang.'],
    ['▶ di kalimat hari ini', 'Memutar suara kalimat Mandarin.'],
  ]],
  ['Bao Bao (tutor)', [
    ['Kotak pilihan chat di atas', 'Pindah ke chat lama.'],
    ['+ (plus)', 'Mulai chat baru.'],
    ['Tempat sampah', 'Hapus chat yang sedang dibuka.'],
    ['Mikrofon', 'Ketuk untuk mulai rekam VN, ketuk lagi (kotak) untuk selesai dan kirim.'],
    ['Panah atas', 'Kirim pesan. Bisa juga tekan Enter.'],
    ['▶ dan ▶ Pelan', 'Dengarkan balasan Bao Bao, normal atau pelan.'],
    ['Ajari ucapan', 'Minta Bao Bao jelaskan cara baca per suku kata dan nada.'],
    ['+ Kartu', 'Simpan kalimat dari balasan ke Kosakata.'],
  ]],
  ['Kosakata', [
    ['Kartu (ketuk)', 'Lihat arti. Ketuk lagi untuk menutup.'],
    ['Susah / Pas / Gampang', 'Menentukan kapan kartu muncul lagi. Susah muncul sebentar lagi, Gampang jauh lebih lama.'],
  ]],
  ['Latih', [
    ['Dengar (listening)', 'Dengar kalimat, pilih artinya.'],
    ['Nada', 'Dengar satu suku kata, pilih nada yang benar.'],
    ['Ucap (speaking)', 'Dengar contoh, tekan Rekam, ucapkan. Dinilai dari teks dan nadamu.'],
    ['Tulis (writing)', 'Jiplak hanzi dengan jari. Hanzi samar jadi panduan.'],
    ['Ganti / Berikutnya', 'Ganti ke soal atau kalimat lain.'],
  ]],
  ['Progres', [
    ['Angka dan grafik', 'Streak, kartu yang sudah hafal, aktivitas 7 hari, dan skor tiap jenis latihan.'],
  ]],
  ['Alat', [
    ['Foto → terjemah', 'Foto tulisan Mandarin (menu, papan, label), Bao Bao menerjemahkan.'],
    ['Daftar kalimat', 'Ketuk satu kalimat untuk layar besar. Tunjukkan ke orang saat belum bisa bicara.'],
  ]],
]

export function Info({ onClose }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="mbox" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Panduan tombol">
        <div className="mhead"><h2>Panduan tombol</h2><button className="gbtn" onClick={onClose} aria-label="Tutup">✕</button></div>
        <div className="mbody">
          {HELP.map(([t, rows]) => (
            <div key={t}>
              <h3>{t}</h3>
              {rows.map(([a, b]) => <p key={a}><b>{a}</b><br /><span className="mute">{b}</span></p>)}
            </div>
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
  const cv = useRef(), pen = useRef(false)
  const info = allCards().find((c) => c.zh.includes(ch))
  useEffect(() => {
    const c = cv.current; const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2
    c.getContext('2d').clearRect(0, 0, c.width, c.height)
  }, [ch])
  const pos = (e) => { const r = cv.current.getBoundingClientRect(); return [(e.clientX - r.left) * 2, (e.clientY - r.top) * 2] }
  const down = (e) => { pen.current = true; cv.current.setPointerCapture(e.pointerId); const g = cv.current.getContext('2d'); g.lineWidth = 9; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#3b1c31'; g.beginPath(); g.moveTo(...pos(e)) }
  const move = (e) => { if (!pen.current) return; const g = cv.current.getContext('2d'); g.lineTo(...pos(e)); g.stroke() }
  const up = () => { if (pen.current) setN((x) => x + 1); pen.current = false }
  const clear = () => { const c = cv.current; c.getContext('2d').clearRect(0, 0, c.width, c.height) }
  const next = (ok) => { if (ok !== undefined) { bump('write', ok, { zh: ch.zh }); touch() } setCh(deck[Math.floor(Math.random() * deck.length)]); setN(0) }
  return (
    <section className="cards">
      <p className="lead">Jiplak hanzi ini dengan jarimu.</p>
      <div className="pad">
        <span className="ghost zh" aria-hidden="true">{ch}</span>
        <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      </div>
      {info && <p className="mute" style={{ marginTop: 10 }}>Dari: {info.py} — {info.id}</p>}
      <div className="row">
        <Speak text={ch} />
        <button className="btn ghost" onClick={clear}>Hapus</button>
        <button className="btn ghost" onClick={() => next(false)}>Susah</button>
        <button className="btn" onClick={() => next(true)}>Bisa</button>
      </div>
    </section>
  )
}

const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
export function Progress() {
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
      <div className="grid">{box(pct('listen'), 'Listening')}{box(pct('tones'), 'Nada')}{box(pct('speech'), 'Speaking')}{box(pct('write'), 'Writing')}</div>
      <Love />
    </section>
  )
}
