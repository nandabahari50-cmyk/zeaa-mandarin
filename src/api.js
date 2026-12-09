// Kontrak backend:
//   POST /api/chat  { messages:[{role,content}] } -> { reply: string }
//   POST /api/tts   { text }                      -> audio/mpeg
const post = (url, body) =>
  fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export async function chat(messages) {
  const r = await post('/api/chat', { messages })
  if (!r.ok) throw new Error('chat gagal')
  return (await r.json()).reply
}

// Hanya bagian Mandarin yang dibacakan, supaya kredit ElevenLabs gratisan hemat.
export const hanOnly = (t) => (t.match(/[\u4e00-\u9fff]+/g) || []).join('，')

// Satu elemen audio dipakai terus: iOS Safari hanya mengizinkan play() setelah
// await kalau elemennya sudah "dibuka" oleh tap. Makanya ada SILENT di awal.
const el = new Audio()
const cache = new Map()
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

export async function speak(text) {
  const t = hanOnly(text) || text.trim()
  if (!t) return
  let url = cache.get(t)
  if (!url) {
    el.src = SILENT
    el.play().catch(() => {})
    const r = await post('/api/tts', { text: t })
    if (!r.ok) throw new Error('tts gagal')
    url = URL.createObjectURL(await r.blob())
    cache.set(t, url)
  }
  el.src = url
  await el.play()
}
