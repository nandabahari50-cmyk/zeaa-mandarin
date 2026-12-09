import { useState } from 'react'
import Speak from './Speak'
import { addCards, allCards, bump, load } from './store'

const rnd = (n) => Math.floor(Math.random() * n)

// ---------- dikte: dengar dulu, baru tulis ----------
const polos = (t) => String(t || '')
  .toLowerCase()
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')  // buang tanda nada
  .replace(/ü/g, 'v').replace(/u:/g, 'v')
  .replace(/[\s'’,.。！？、-]/g, '')

export function Dikte() {
  const [soal, setSoal] = useState(() => {
    const deck = allCards()
    return deck.length ? deck[rnd(deck.length)] : null
  })
  const [isi, setIsi] = useState('')
  const [hasil, setHasil] = useState(null)
  const [dengar, setDengar] = useState(0)

  if (!soal) return <p className="mute">belum ada kartu. tambah dulu di tab Kosakata.</p>

  const cek = () => {
    if (!isi.trim()) return
    const a = polos(isi)
    const b = polos(soal.zh)
    const c = polos(soal.py)
    const benar = a === b || a === c
    setHasil(benar ? 'benar' : 'salah')
    bump('dikte', benar, { zh: soal.zh })
  }

  const lanjut = () => {
    const deck = allCards()
    setSoal(deck.length ? deck[rnd(deck.length)] : null)
    setIsi(''); setHasil(null); setDengar(0)
  }

  return (
    <section className="cards">
      <p className="mute">dengar sekali, lalu tulis. boleh hanzi atau pinyin tanpa nada.</p>
      <div className="card" style={{ cursor: 'default' }}>
        <div className="row" style={{ justifyContent: 'center', gap: 8 }}>
          <Speak text={soal.zh} />
          <Speak text={soal.zh} slow />
        </div>
        <p className="mute" style={{ textAlign: 'center', marginTop: 8 }}>
          {hasil ? 'sudah dijawab' : `sudah didengar ${dengar} kali`}
        </p>
      </div>

      <input className="inp" value={isi} onChange={(e) => setIsi(e.target.value)}
        placeholder="tulis hanzi atau pinyin" onKeyDown={(e) => { if (e.key === 'Enter') cek() }} disabled={!!hasil} />

      {!hasil && <div className="row"><button className="btn" onClick={cek} disabled={!isi.trim()}>Periksa</button></div>}

      {hasil && (
        <>
          <p className="note">
            {hasil === 'benar' ? 'tepat. ' : 'belum tepat. '}
            <b>{soal.zh}</b> = {soal.py} ({soal.id})
          </p>
          <div className="row">
            <button className="btn" onClick={lanjut}>Berikutnya</button>
            <button className="btn ghost" onClick={() => addCards([soal])}>Simpan kartu</button>
          </div>
        </>
      )}
    </section>
  )
}

// ---------- 30 frasa penyelamat ----------
const FRASA = [
  ['bandara', '你好', 'nǐ hǎo', 'halo'],
  ['bandara', '谢谢', 'xièxie', 'terima kasih'],
  ['bandara', '我要去这儿', 'wǒ yào qù zhèr', 'saya mau ke sini (tunjuk peta)'],
  ['bandara', '这个多少钱', 'zhège duōshao qián', 'ini berapa'],
  ['bandara', '我不会说中文', 'wǒ bú huì shuō zhōngwén', 'saya tidak bisa bahasa mandarin'],
  ['bandara', '请说慢一点', 'qǐng shuō màn yìdiǎn', 'tolong bicara lebih lambat'],
  ['bandara', '可以帮我吗', 'kěyǐ bāng wǒ ma', 'boleh bantu saya'],
  ['visa', '这是我的护照', 'zhè shì wǒ de hùzhào', 'ini paspor saya'],
  ['visa', '我来工作', 'wǒ lái gōngzuò', 'saya datang untuk bekerja'],
  ['visa', '我住在附近', 'wǒ zhù zài fùjìn', 'saya tinggal di dekat sini'],
  ['kantor', '早上好', 'zǎoshang hǎo', 'selamat pagi'],
  ['kantor', '我叫 zeaa', 'wǒ jiào zeaa', 'nama saya zeaa'],
  ['kantor', '请多关照', 'qǐng duō guānzhào', 'mohon bantuannya'],
  ['kantor', '我明白了', 'wǒ míngbai le', 'saya mengerti'],
  ['kantor', '请再说一遍', 'qǐng zài shuō yí biàn', 'tolong ulangi'],
  ['kantor', '这个我来做', 'zhège wǒ lái zuò', 'ini saya yang kerjakan'],
  ['kantor', '几点开会', 'jǐ diǎn kāihuì', 'rapat jam berapa'],
  ['makan', '我要这个', 'wǒ yào zhège', 'saya mau ini'],
  ['makan', '不要辣', 'bú yào là', 'jangan pedas'],
  ['makan', '买单', 'mǎidān', 'minta bill'],
  ['makan', '好吃', 'hǎochī', 'enak'],
  ['makan', '有牛肉吗', 'yǒu niúròu ma', 'ada daging sapi'],
  ['sehari', '多少钱', 'duōshao qián', 'berapa harganya'],
  ['sehari', '太贵了', 'tài guì le', 'terlalu mahal'],
  ['sehari', '可以用卡吗', 'kěyǐ yòng kǎ ma', 'bisa pakai kartu'],
  ['sehari', '洗手间在哪儿', 'xǐshǒujiān zài nǎr', 'toilet di mana'],
  ['darurat', '帮帮我', 'bāngbang wǒ', 'tolong saya'],
  ['darurat', '我不舒服', 'wǒ bù shūfu', 'saya tidak enak badan'],
  ['darurat', '医院在哪儿', 'yīyuàn zài nǎr', 'rumah sakit di mana'],
  ['darurat', '请叫警察', 'qǐng jiào jǐngchá', 'tolong panggil polisi'],
]

const KAT = ['bandara', 'visa', 'kantor', 'makan', 'sehari', 'darurat']
const LABEL = { bandara: 'bandara & tiba', visa: 'visa & imigrasi', kantor: 'kantor', makan: 'makan & pesan', sehari: 'sehari hari', darurat: 'darurat' }

export function Frasa() {
  const [kat, setKat] = useState('kantor')
  const [simpan, setSimpan] = useState({})
  const daftar = FRASA.filter((f) => f[0] === kat)

  const simpanSatu = (f) => {
    addCards([{ zh: f[1], py: f[2], id: f[3], ai: false }])
    setSimpan((s) => ({ ...s, [f[1]]: true }))
  }

  return (
    <>
      <p className="h2">Frasa penyelamat</p>
      <p className="mute">30 frasa yang paling sering dipakai. ketuk ▶ untuk dengar.</p>
      <div className="pills">
        {KAT.map((k) => (
          <button key={k} className={'pill' + (kat === k ? ' on' : '')} onClick={() => setKat(k)}>{LABEL[k]}</button>
        ))}
      </div>
      <div className="frasa-list">
        {daftar.map((f) => (
          <div key={f[1]} className="frasa-row">
            <div className="fx">
              <p className="zh-md">{f[1]}</p>
              <p className="mute">{f[2]} · {f[3]}</p>
            </div>
            <div className="fa">
              <Speak text={f[1]} />
              <button className={'mini' + (simpan[f[1]] ? ' done' : '')} onClick={() => simpanSatu(f)} disabled={!!simpan[f[1]]}>
                {simpan[f[1]] ? 'tersimpan' : '+ kartu'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
