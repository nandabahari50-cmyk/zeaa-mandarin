// Kontrak backend (semua pakai header x-app-key):
//   POST /api/chat    { messages } -> { reply }
//   POST /api/tts     { text }     -> audio/mpeg
//   POST /api/vision  { image }    -> { reply }   (image = base64 JPEG)
//   POST /api/stt     { audio, mime } -> { text }  (audio = base64 rekaman VN)
//   GET  /api/kv -> { chats, srs, custom, streak }   PUT /api/kv/:key { v }
async function call(url, method, body) {
  const r = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json', 'x-app-key': localStorage.getItem('key') || '' },
    body: body && JSON.stringify(body),
  })
  if (r.status === 401) { localStorage.removeItem('key'); throw new Error('auth') }
  if (!r.ok) throw new Error(url)
  return r
}
const post = (u, b) => call(u, 'POST', b)

export const chat = async (messages) => {
  const j = await (await post('/api/chat', { messages })).json()
  return { reply: j.reply || '', say: j.say || '', voice: !!j.voice, suara: Array.isArray(j.suara) ? j.suara : [], sumber: Array.isArray(j.sumber) ? j.sumber : [] }
}

// blob audio siap dipasang di <audio>, memakai cache yang sama dengan speak()
export async function ttsBlob(text, slow = false) {
  const t = hanOnly(text) || String(text || '').trim()
  if (!t) return null
  const key = t + '|' + (slow ? 'slow' : 'fast')
  let blob = cache.get(key)
  if (!blob) {
    blob = await dbGet(key)
    if (!blob) {
      blob = await (await post('/api/tts', { text: t, speed: slow ? 0.72 : 0.95 })).blob()
      if (blob && blob.size > 500) dbPut(key, blob).catch(() => {})
    }
    if (blob) cache.set(key, blob)
  }
  return blob
}
export const vision = async (image) => {
  const r = await post('/api/vision', { image })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.error || ('vision ' + r.status))
  return j.reply || ''
}
export const stt = async (audio, mime) => (await (await post('/api/stt', { audio, mime })).json()).text
export const aiCards = async (payload) => (await (await post('/api/cards', payload)).json()).cards
export const hariIni = () => new Date().toISOString().slice(0, 10)
export const planHarian = async (payload = {}) => (await post('/api/plan', payload)).json()
export const raporMinggu = async (payload = {}) => (await post('/api/rapor', payload)).json()
export const pull = async () => (await call('/api/kv', 'GET')).json()
export const push = (k, v) => call('/api/kv/' + k, 'PUT', { v })

// Hanya bagian Mandarin yang dibacakan, supaya kredit ElevenLabs gratisan hemat.
export const hanOnly = (t) => {
  // frasa Mandarin paling akhir = yang sedang diajari, bukan semua hanzi di balasan
  const semua = String(t || '').match(/[\u4e00-\u9fff][\u4e00-\u9fff，,；;、。！？…·]*/g) || []
  if (!semua.length) return ''
  return semua[semua.length - 1].replace(/[，,；;、。！？…·\s]+$/, '').trim()
}


// Satu elemen audio dipakai terus: iOS Safari hanya mengizinkan play() setelah
// await kalau elemennya sudah "dibuka" oleh tap. Makanya ada SILENT di awal.
const el = new Audio()
const cache = new Map() // blob, bukan url, supaya bisa dipakai ulang

// Cache audio permanen di IndexedDB. Tanpa ini, kalimat yang sama dibacakan
// berulang kali memotong kuota ElevenLabs (free: 10.000 karakter/bulan).
const DB = 'zeaa-tts'
const ST = 'audio'

function openDb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST) }
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

async function dbGet(k) {
  try {
    const db = await openDb()
    return await new Promise((ok) => {
      const tx = db.transaction(ST, 'readonly').objectStore(ST).get(k)
      tx.onsuccess = () => ok(tx.result || null)
      tx.onerror = () => ok(null)
    })
  } catch { return null }
}

async function dbPut(k, blob) {
  try {
    const db = await openDb()
    await new Promise((ok) => {
      const tx = db.transaction(ST, 'readwrite')
      tx.objectStore(ST).put(blob, k)
      tx.oncomplete = ok
      tx.onerror = ok
    })
  } catch {}
}
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

// Kecepatan asli dari server, bukan cuma diperlambat di pemutar. Audio yang
// diperlambat di pemutar terdengar "crepet" karena artefak time stretch.
const SPEED = { fast: 0.95, slow: 0.72 }

export async function speak(text, slow = false) {
  const t = hanOnly(text) || text.trim()
  if (!t) return
  const mode = slow ? 'slow' : 'fast'
  const key = t + '|' + mode
  let blob = cache.get(key)
  let url = cache.get(key + '|url')

  if (!blob) {
    blob = await dbGet(key)                  // sudah pernah dibacakan? nol kuota
    if (blob) cache.set(key, blob)
  }
  if (!blob) {
    el.src = SILENT                          // buka izin play() di iOS
    el.play().catch(() => {})
    blob = await (await post('/api/tts', { text: t, speed: SPEED[mode] })).blob()
    if (blob && blob.size > 500) {
      cache.set(key, blob)
      dbPut(key, blob).catch(() => {})
    }
  }
  if (!url) {
    url = URL.createObjectURL(blob)
    cache.set(key + '|url', url)
  }
  el.src = url
  el.defaultPlaybackRate = el.playbackRate = 1
  el.preservesPitch = true
  await el.play()
}
