import { pull, push } from './api'
import { cards } from './data'
const D = 864e5
const STEPS = [0.003, 1, 3, 7, 14, 30] // hari; langkah 0 = ulang sekitar 5 menit lagi
const day = (t = Date.now()) => new Date(t).toLocaleDateString('sv')

export const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
const KEYS = ['chats', 'srs', 'custom', 'streak', 'log'] // ikut disimpan di server
const timers = {}
export const save = (k, v) => {
  try { localStorage.setItem(k, JSON.stringify(v)) } catch {}
  if (KEYS.includes(k)) { clearTimeout(timers[k]); timers[k] = setTimeout(() => push(k, v).catch(() => {}), 800) }
}

export const allCards = () => {
  const c = load('custom', [])
  return [...cards, ...c.filter((x) => !cards.some((y) => y.zh === x.zh))]
}
export function addCards(list) {
  const have = allCards()
  const fresh = list.filter((x, i) => !have.some((y) => y.zh === x.zh) && list.findIndex((y) => y.zh === x.zh) === i)
  save('custom', [...load('custom', []), ...fresh])
}
export function grade(zh, g) { // g: 0 susah, 1 pas, 2 gampang
  const p = load('srs', {})
  const s = p[zh]?.step ?? 0
  const n = g === 0 ? 0 : g === 1 ? Math.max(s, 1) : Math.min(s + 1, 5)
  p[zh] = { step: n, due: Date.now() + STEPS[n] * D }
  save('srs', p); touch()
  logEvent('kartu', { zh, g, ok: g > 0 ? 1 : 0 })
  return p
}
export const dueCards = (p) =>
  allCards().filter((c) => (p[c.zh]?.due ?? 0) <= Date.now()).sort((a, b) => (p[a.zh]?.due ?? 0) - (p[b.zh]?.due ?? 0))

export function touch() {
  const s = load('streak', { last: '', n: 0 })
  const log = { ...(s.log || {}) }
  log[day()] = (log[day()] || 0) + 1
  const keep = Object.keys(log).sort().slice(-60)
  const out = {}; keep.forEach((k) => { out[k] = log[k] })
  const n = s.last === day() ? s.n : s.last === day(Date.now() - D) ? s.n + 1 : 1
  save('streak', { ...s, last: day(), n, log: out })
}
// catat hasil latihan: kind = listen | tones | speech | write, ok = benar atau tidak
export function bump(kind, ok, extra = {}) {
  const s = load('streak', { last: '', n: 0 })
  const q = { ...(s.q || {}) }
  const [r, t] = q[kind] || [0, 0]
  q[kind] = [r + (ok ? 1 : 0), t + 1]
  save('streak', { ...s, q })
  logEvent(kind, { ok: ok ? 1 : 0, ...extra })
}

// Jejak aktivitas mentah, dipakai AI sebagai memory supaya dia tahu
// apa yang dikerjakan Zeaa di semua tab, bukan cuma jumlah benar.
export function logEvent(kind, data = {}) {
  const arr = load('log', [])
  arr.push({ t: Date.now(), k: kind, ...data })
  save('log', arr.slice(-300))
}
export const stats = () => load('streak', { last: '', n: 0 })
export function streak() {
  const s = load('streak', { last: '', n: 0 })
  return s.last === day() || s.last === day(Date.now() - D) ? s.n : 0
}

// Ambil baris "汉字 (pinyin) = arti" dari balasan Baobei (tanda lama tetap diterima).
export const parse = (t) =>
  [...String(t ?? '').matchAll(/([\u4e00-\u9fff，。？！、]+)\s*[（(]([^)）]+)[)）]\s*[=—–]+\s*([^\n]+)/g)]
    .map((m) => ({ zh: m[1].trim(), py: m[2].trim(), id: m[3].trim() }))

// Saat buka app: data server menang; kalau server belum punya, data lokal diunggah.
export async function sync() {
  try {
    const s = await pull()
    for (const k of KEYS) {
      if (k in s) localStorage.setItem(k, JSON.stringify(s[k]))
      else if (localStorage.getItem(k)) push(k, load(k, null)).catch(() => {})
    }
    return 'ok'
  } catch (e) { return e.message === 'auth' ? 'auth' : 'offline' }
}
