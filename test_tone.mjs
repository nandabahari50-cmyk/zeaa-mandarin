import { tones, contours, classify, score } from './zeaa-mandarin/src/tone.js'

const SR = 8000
const dur = 0.5
const N = Math.round(SR * dur)

// kontur Hz untuk tiap nada
const shape = {
  1: (t) => 200,
  2: (t) => 170 + 90 * t,             // naik
  3: (t) => (t < 0.5 ? 200 - 80 * (t / 0.5) : 120 + 160 * ((t - 0.5) / 0.5)), // turun lalu naik
  4: (t) => 280 - 110 * t,            // turun
}

function syllable(tone) {
  const a = new Float32Array(N)
  let phase = 0
  for (let i = 0; i < N; i++) {
    const t = i / N
    const f = shape[tone](t)
    phase += (2 * Math.PI * f) / SR
    // gelombang "vokal": fundamental + harmonik, biar autokorelasi realistis
    a[i] = 0.5 * Math.sin(phase) + 0.22 * Math.sin(2 * phase) + 0.12 * Math.sin(3 * phase)
  }
  return a
}

function gap(ms) {
  return new Float32Array(Math.round((SR * ms) / 1000))
}

function join(parts) {
  const len = parts.reduce((s, p) => s + p.length, 0)
  const out = new Float32Array(len)
  let o = 0
  for (const p of parts) { out.set(p, o); o += p.length }
  return out
}

console.log('=== 1. parsing pinyin ke nada ===')
const cases = [
  ['nǐ hǎo', [3, 3]],
  ['mā má mǎ mà', [1, 2, 3, 4]],
  ['Wǒ mǎshàng fā gěi nǐ', [3, 3, 4, 1, 3, 3]],
  ['xièxie', [4, 5]], // xiè + xie, suku kedua netral
  ['de', [5]],
]
let okParse = 0
for (const [py, want] of cases) {
  const got = tones(py)
  const pass = JSON.stringify(got) === JSON.stringify(want)
  if (pass) okParse++
  console.log(`${pass ? 'OK  ' : 'GAGAL'} ${py.padEnd(24)} -> [${got}]  harap [${want}]`)
}

console.log('\n=== 2. klasifikasi tiap nada tunggal ===')
let okOne = 0
for (const t of [1, 2, 3, 4]) {
  const got = contours(syllable(t), SR, 1)[0]
  const pass = got === t
  if (pass) okOne++
  console.log(`${pass ? 'OK  ' : 'GAGAL'} nada ${t} -> terbaca ${got}`)
}

console.log('\n=== 3. empat nada berurutan dalam satu rekaman ===')
const seq = join([gap(120), syllable(1), gap(80), syllable(2), gap(80), syllable(3), gap(80), syllable(4), gap(200)])
const heard = contours(seq, SR, 4)
console.log(`terbaca [${heard}]  harap [1,2,3,4]  ${JSON.stringify(heard) === '[1,2,3,4]' ? 'OK' : 'GAGAL'}`)

console.log('\n=== 4. skor: jawaban benar vs nada salah ===')
const s1 = score([3, 3], [3, 3])
const s2 = score([3, 3], [1, 4])
const s3 = score([1, 2, 3, 4], [1, 2, 4, 4])
console.log('semua benar  ->', s1.n + '/' + s1.total)
console.log('semua salah  ->', s2.n + '/' + s2.total)
console.log('3 dari 4     ->', s3.n + '/' + s3.total)

const seqOk = JSON.stringify(heard) === '[1,2,3,4]'
const scoreOk = s1.n === 2 && s2.n === 0 && s3.n === 3
const pass = okParse + okOne + (seqOk ? 1 : 0) + (scoreOk ? 1 : 0)
const total = cases.length + 4 + 2
console.log(`\nRINGKASAN: ${pass}/${total} cek lewat`)
process.exit(pass === total ? 0 : 1)
