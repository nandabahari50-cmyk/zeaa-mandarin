import { useState } from 'react'
import Speak from './Speak'
import { bump } from './store'

// Tabel pinyin: 21 awalan dan 24 akhiran yang dipakai paling sering.
// Tiap bunyi punya satu contoh nyata supaya bisa didengar langsung.
const AWAL = [
  ['b', '爸', 'bà', 'ayah'], ['p', '怕', 'pà', 'takut'], ['m', '妈', 'mā', 'ibu'],
  ['f', '飞', 'fēi', 'terbang'], ['d', '大', 'dà', 'besar'], ['t', '他', 'tā', 'dia'],
  ['n', '你', 'nǐ', 'kamu'], ['l', '来', 'lái', 'datang'], ['g', '给', 'gěi', 'memberi'],
  ['k', '看', 'kàn', 'melihat'], ['h', '好', 'hǎo', 'baik'], ['j', '家', 'jiā', 'rumah'],
  ['q', '去', 'qù', 'pergi'], ['x', '想', 'xiǎng', 'ingin'], ['zh', '这', 'zhè', 'ini'],
  ['ch', '吃', 'chī', 'makan'], ['sh', '是', 'shì', 'ya'], ['r', '人', 'rén', 'orang'],
  ['z', '再', 'zài', 'lagi'], ['c', '菜', 'cài', 'sayur'], ['s', '三', 'sān', 'tiga'],
]

const AKHIR = [
  ['a', '大', 'dà', 'besar'], ['o', '我', 'wǒ', 'aku'], ['e', '的', 'de', 'punya'],
  ['i', '你', 'nǐ', 'kamu'], ['u', '不', 'bù', 'tidak'], ['ü', '女', 'nǚ', 'perempuan'],
  ['ai', '买', 'mǎi', 'beli'], ['ei', '给', 'gěi', 'memberi'], ['ao', '好', 'hǎo', 'baik'],
  ['ou', '走', 'zǒu', 'jalan'], ['an', '三', 'sān', 'tiga'], ['en', '人', 'rén', 'orang'],
  ['ang', '忙', 'máng', 'sibuk'], ['eng', '冷', 'lěng', 'dingin'], ['ong', '中', 'zhōng', 'tengah'],
  ['ia', '家', 'jiā', 'rumah'], ['ie', '谢', 'xiè', 'terima'], ['iao', '小', 'xiǎo', 'kecil'],
  ['iu', '六', 'liù', 'enam'], ['ian', '钱', 'qián', 'uang'], ['in', '新', 'xīn', 'baru'],
  ['iang', '想', 'xiǎng', 'ingin'], ['ing', '请', 'qǐng', 'silakan'],
  ['ua', '花', 'huā', 'bunga'], ['uo', '多', 'duō', 'banyak'], ['uai', '快', 'kuài', 'cepat'],
  ['ui', '水', 'shuǐ', 'air'], ['uan', '完', 'wán', 'selesai'], ['un', '问', 'wèn', 'tanya'],
  ['uang', '床', 'chuáng', 'tempat tidur'], ['üe', '月', 'yuè', 'bulan'], ['ün', '云', 'yún', 'awan'],
]

const SEMUA = [...AWAL.map((x) => ({ jenis: 'awal', bunyi: x[0], zh: x[1], py: x[2], id: x[3] })),
  ...AKHIR.map((x) => ({ jenis: 'akhir', bunyi: x[0], zh: x[1], py: x[2], id: x[3] }))]

const rnd = (n) => Math.floor(Math.random() * n)

export default function Pinyin() {
  const [mode, setMode] = useState('tabel')
  const [pilih, setPilih] = useState(null)

  const daftar = pilih === 'awal' ? AWAL : pilih === 'akhir' ? AKHIR : []

  return (
    <section className="cards">
      <div className="bar seg">
        {[['tabel', 'Tabel'], ['awal', 'Awalan'], ['akhir', 'Akhiran'], ['latihan', 'Latihan']].map(([k, l]) => (
          <button key={k} className={'btn ghost' + ((pilih === k || (k === 'tabel' && !pilih && mode === 'tabel')) ? ' on' : '')}
            onClick={() => { if (k === 'latihan') { setPilih('latihan'); setMode('latihan') } else if (k === 'tabel') { setPilih(null); setMode('tabel') } else { setPilih(k); setMode('tabel') } }}>{l}</button>
        ))}
      </div>

      {mode === 'latihan' ? <LatihanPinyin /> : (
        <>
          <p className="mute">{pilih ? `bunyi ${pilih === 'awal' ? 'awal' : 'akhir'} pinyin, ketuk untuk dengar contohnya` : 'ketuk awalan atau akhiran untuk melihat contoh dan mendengar bunyinya'}</p>
          {daftar.length > 0 && (
            <div className="pinyin-grid">
              {daftar.map(([b, zh, py, id]) => (
                <div key={b} className="pinyin-item">
                  <p className="py-besar">{b}</p>
                  <p className="zh-sm">{zh}</p>
                  <p className="mute">{py} · {id}</p>
                  <div className="row"><Speak text={zh} /><Speak text={zh} slow /></div>
                </div>
              ))}
            </div>
          )}
          {!daftar.length && (
            <div className="pinyin-grid">
              {['awal', 'akhir'].map((k) => (
                <button key={k} className="btn ghost" onClick={() => setPilih(k)}>{k === 'awal' ? '21 awalan' : '32 akhiran'}</button>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function LatihanPinyin() {
  const [soal, setSoal] = useState(() => buat())
  const [jawab, setJawab] = useState(null)
  const selesai = jawab !== null

  function buat() {
    const benar = SEMUA[rnd(SEMUA.length)]
    const salah = []
    while (salah.length < 3) {
      const x = SEMUA[rnd(SEMUA.length)]
      if (x.bunyi !== benar.bunyi && !salah.find((s) => s.bunyi === x.bunyi)) salah.push(x)
    }
    const opsi = [benar, ...salah].sort(() => Math.random() - 0.5)
    return { benar, opsi }
  }

  const pilihOpsi = (x) => {
    if (selesai) return
    setJawab(x.bunyi)
    bump('pinyin', x.bunyi === soal.benar.bunyi, { zh: soal.benar.zh })
  }

  return (
    <>
      <p className="mute">dengar contohnya, lalu pilih pinyin yang benar</p>
      <div className="card" style={{ cursor: 'default' }}>
        <p className="zh">{soal.benar.zh}</p>
        <div className="row" style={{ justifyContent: 'center' }}>
          <Speak text={soal.benar.zh} /><Speak text={soal.benar.zh} slow />
        </div>
      </div>
      <div className="opts">
        {soal.opsi.map((x) => (
          <button key={x.bunyi} className={'opt' + (selesai ? (x.bunyi === soal.benar.bunyi ? ' ok' : x.bunyi === jawab ? ' bad' : '') : '')}
            onClick={() => pilihOpsi(x)}>{x.bunyi}</button>
        ))}
      </div>
      {selesai && (
        <>
          <p className="note">{jawab === soal.benar.bunyi ? 'tepat. ' : 'belum tepat. '}{soal.benar.zh} = {soal.benar.py} ({soal.benar.id}), awalannya {soal.benar.jenis}.</p>
          <div className="row"><button className="btn" onClick={() => { setJawab(null); setSoal(buat()) }}>Berikutnya</button></div>
        </>
      )}
    </>
  )
}
