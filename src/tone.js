// Penilaian nada (tone) dari rekaman suara.
//
// Kenapa perlu: skor berbasis teks hasil STT menipu. STT menormalkan nada,
// jadi 妈 (mā) dan 骂 (mà) bisa sama-sama keluar "ma". Yang dinilai di sini
// adalah kontur pitch dari rekaman asli, bukan teks.
//
// Ini perkiraan, bukan penilai native. Tujuannya menangkap kesalahan arah nada
// (datar vs naik vs turun), bukan menilai kualitas suara.

const TONE_MAP = {
  ā: 1, ē: 1, ī: 1, ō: 1, ū: 1, ǖ: 1,
  á: 2, é: 2, í: 2, ó: 2, ú: 2, ǘ: 2,
  ǎ: 3, ě: 3, ǐ: 3, ǒ: 3, ǔ: 3, ǚ: 3,
  à: 4, è: 4, ì: 4, ò: 4, ù: 4, ǜ: 4,
}

const V = 'aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ'
// satu suku kata pinyin: onset + gugus vokal + coda (n, ng, r)
const SYL = new RegExp(`[^${V}]*[${V}]+(?:ng|n|r)?`, 'gi')

// "nǐ hǎo" -> [3, 3]; "mǎshàng" -> [3, 4]; "xièxie" -> [4, 5]
export function tones(py) {
  const out = []
  const clean = String(py || '').replace(new RegExp(`[^a-zA-Z${V}\\s]`, 'g'), ' ')
  for (const word of clean.split(/\s+/)) {
    if (!word) continue
    for (const syl of word.match(SYL) || []) {
      let tone = 5 // tanpa tanda = netral
      for (const ch of syl) {
        if (TONE_MAP[ch]) { tone = TONE_MAP[ch]; break }
      }
      out.push(tone)
    }
  }
  return out
}

/* ---------- pelacakan pitch ---------- */

// Autokorelasi pada sinyal yang sudah diturunkan ke 8 kHz (cukup untuk vokal).
export function track(buf, sr) {
  const frame = 320 // 40 ms
  const hop = 160   // 20 ms
  const minLag = Math.floor(sr / 500)
  const maxLag = Math.floor(sr / 70)
  const out = []
  for (let i = 0; i + frame + maxLag < buf.length; i += hop) {
    let rms = 0
    for (let j = 0; j < frame; j++) rms += buf[i + j] * buf[i + j]
    rms = Math.sqrt(rms / frame)
    if (rms < 0.012) { out.push(null); continue }
    let best = 0
    let bestLag = 0
    for (let lag = minLag; lag <= maxLag; lag++) {
      let s = 0
      for (let j = 0; j < frame; j++) s += buf[i + j] * buf[i + j + lag]
      s /= frame
      if (s > best) { best = s; bestLag = lag }
    }
    out.push(bestLag ? sr / bestLag : null)
  }
  return out
}

// Ubah Hz ke semitone relatif terhadap median, buang nilai liar.
function normalize(tracked) {
  const voiced = tracked.filter((x) => x && x > 60 && x < 500)
  if (voiced.length < 4) return []
  const sorted = [...voiced].sort((a, b) => a - b)
  const med = sorted[Math.floor(sorted.length / 2)]
  const semis = tracked.map((x) => (x && x > 60 && x < 500 ? 12 * Math.log2(x / med) : null))
  // median filter sederhana untuk membuang satu frame yang meloncat
  return semis.map((v, i) => {
    if (v === null) return null
    const win = [semis[i - 1], v, semis[i + 1]].filter((z) => z !== null)
    win.sort((a, b) => a - b)
    return win[Math.floor(win.length / 2)]
  })
}

function slope(xs) {
  const n = xs.length
  if (n < 3) return 0
  const mx = (n - 1) / 2
  const my = xs.reduce((a, b) => a + b, 0) / n
  let num = 0
  let den = 0
  xs.forEach((y, i) => { num += (i - mx) * (y - my); den += (i - mx) ** 2 })
  return den ? num / den : 0
}

// 1 datar, 2 naik, 3 turun lalu naik, 4 turun
export function classify(seg) {
  const xs = seg.filter((v) => v !== null)
  if (xs.length < 3) return 0
  const s = slope(xs)
  const n = xs.length
  const third = Math.max(1, Math.floor(n / 3))
  const head = xs.slice(0, third).reduce((a, b) => a + b, 0) / third
  const tail = xs.slice(-third).reduce((a, b) => a + b, 0) / third
  const mid = xs.slice(third, n - third)
  const midAvg = mid.length ? mid.reduce((a, b) => a + b, 0) / mid.length : (head + tail) / 2
  const dip = Math.min(head, tail) - midAvg
  const total = s * (n - 1) // perubahan nada sepanjang segmen, dalam semitone

  // nada 3 dicek dulu: bentuknya turun lalu naik, jadi slope totalnya bisa
  // ikut positif dan salah kebaca sebagai nada 2 kalau urutannya dibalik
  if (dip > 1.5 && head > midAvg + 0.8 && tail > midAvg + 0.8) return 3
  if (total > 1.5) return 2
  if (total < -1.5) return 4
  return 1
}

const NAMES = { 1: 'datar', 2: 'naik', 3: 'turun naik', 4: 'turun', 0: 'tidak terbaca' }
export const toneName = (t) => NAMES[t] || NAMES[0]

// Ambil kontur per suku kata. Jumlah suku kata mengikuti pinyin target.
export function contours(samples, sr, n) {
  const semis = normalize(track(samples, sr))
  const voiced = []
  for (let i = 0; i < semis.length; i++) if (semis[i] !== null) voiced.push(i)
  if (voiced.length < n * 3) return []
  const first = voiced[0]
  const last = voiced[voiced.length - 1]
  const width = (last - first + 1) / n
  const out = []
  for (let k = 0; k < n; k++) {
    const a = Math.floor(first + k * width)
    const b = Math.floor(first + (k + 1) * width)
    // buang 15% di kedua tepi: sambungan antar suku kata sering membawa
    // sisa nada sebelumnya (koartikulasi) dan bikin nada datar terbaca naik
    const pad = Math.floor((b - a) * 0.15)
    out.push(classify(semis.slice(a + pad, b - pad)))
  }
  return out
}

export function score(expected, heard) {
  const pairs = expected.map((e, i) => ({ e, h: heard[i] || 0 }))
  const judged = pairs.filter((p) => p.h !== 0)
  if (!judged.length) return { n: 0, total: expected.length, list: pairs }
  const hit = judged.filter((p) => p.e === 5 || p.e === p.h).length
  return { n: hit, total: expected.length, list: pairs }
}

// Decode blob rekaman jadi Float32Array 8 kHz, lalu nilai.
export async function judge(blob, py) {
  const want = tones(py)
  if (!want.length) return null
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null
  const ctx = new Ctx()
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer())
    const src = buf.getChannelData(0)
    const oc = new OfflineAudioContext(1, Math.ceil((src.length * 8000) / buf.sampleRate), 8000)
    const node = oc.createBufferSource()
    const mono = oc.createBuffer(1, src.length, buf.sampleRate)
    mono.copyToChannel(src, 0)
    node.buffer = mono
    node.connect(oc.destination)
    node.start()
    const down = await oc.startRendering()
    const heard = contours(down.getChannelData(0), 8000, want.length)
    if (!heard.length) return null
    return { ...score(want, heard), want, heard }
  } catch {
    return null
  } finally {
    ctx.close?.()
  }
}
