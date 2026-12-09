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

export const chat = async (messages) => (await (await post('/api/chat', { messages })).json()).reply
export const vision = async (image) => (await (await post('/api/vision', { image })).json()).reply
export const stt = async (audio, mime) => (await (await post('/api/stt', { audio, mime })).json()).text
export const pull = async () => (await call('/api/kv', 'GET')).json()
export const push = (k, v) => call('/api/kv/' + k, 'PUT', { v })

// Hanya bagian Mandarin yang dibacakan, supaya kredit ElevenLabs gratisan hemat.
export const hanOnly = (t) => (t.match(/[\u4e00-\u9fff]+/g) || []).join('，')

// Satu elemen audio dipakai terus: iOS Safari hanya mengizinkan play() setelah
// await kalau elemennya sudah "dibuka" oleh tap. Makanya ada SILENT di awal.
const el = new Audio()
const cache = new Map()
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

export async function speak(text, slow = false) {
  const t = hanOnly(text) || text.trim()
  if (!t) return
  let url = cache.get(t)
  if (!url) {
    el.src = SILENT
    el.play().catch(() => {})
    url = URL.createObjectURL(await (await post('/api/tts', { text: t })).blob())
    cache.set(t, url)
  }
  el.src = url
  el.defaultPlaybackRate = el.playbackRate = slow ? 0.7 : 1
  el.preservesPitch = true
  await el.play()
}
