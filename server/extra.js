// Tambahan backend (Express). Install: npm i express better-sqlite3
// Env: APP_KEY (kode akses Zeaa), ANTHROPIC_API_KEY (untuk /api/vision),
//      ELEVENLABS_API_KEY (untuk /api/stt, VN -> teks), opsional VISION_MODEL, DB_PATH (default zeaa.db)
// Pakai, SEBELUM route /api/chat dan /api/tts lu:
//   import { mount } from './extra.js'
//   mount(app)
// mount memasang cek kode akses + rate limit untuk SEMUA /api/*.
import express from 'express'
import Database from 'better-sqlite3'
import { VISION_PROMPT } from './system-prompt.js'

const db = new Database(process.env.DB_PATH || 'zeaa.db')
db.exec('create table if not exists kv(k text primary key, v text, t integer)')
const KEYS = ['chats', 'srs', 'custom', 'streak']
const hits = new Map()

function guard(req, res, next) {
  if (!process.env.APP_KEY) return res.status(500).json({ error: 'APP_KEY belum diset' })
  if (req.get('x-app-key') !== process.env.APP_KEY) return res.status(401).json({ error: 'kode salah' })
  const k = req.ip + req.path, now = Date.now()
  const recent = (hits.get(k) || []).filter((t) => now - t < 6e4)
  if (recent.length >= ({ '/vision': 6, '/stt': 20 }[req.path] ?? 60)) return res.status(429).json({ error: 'terlalu cepat' })
  hits.set(k, [...recent, now])
  next()
}

export function mount(app) {
  app.set('trust proxy', 1)
  app.use('/api', express.json({ limit: '6mb' }), guard)

  app.get('/api/kv', (_q, s) =>
    s.json(Object.fromEntries(db.prepare('select k, v from kv').all().map((x) => [x.k, JSON.parse(x.v)]))))

  app.put('/api/kv/:k', (q, s) => {
    if (!KEYS.includes(q.params.k)) return s.sendStatus(400)
    db.prepare('insert into kv(k, v, t) values(?, ?, ?) on conflict(k) do update set v = excluded.v, t = excluded.t')
      .run(q.params.k, JSON.stringify(q.body.v), Date.now())
    s.json({ ok: 1 })
  })

  app.post('/api/stt', async (q, s) => {
    const { audio, mime } = q.body || {}
    if (!audio || audio.length > 4e6) return s.status(400).json({ error: 'audio tidak valid' })
    try {
      const f = new FormData()
      f.append('model_id', 'scribe_v1')
      f.append('language_code', 'zho')
      f.append('tag_audio_events', 'false')
      f.append('file', new Blob([Buffer.from(audio, 'base64')], { type: mime || 'audio/webm' }), 'vn.' + (String(mime).includes('mp4') ? 'm4a' : 'webm'))
      const r = await fetch('https://api.elevenlabs.io/v1/speech-to-text', { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY }, body: f })
      const j = await r.json()
      if (!r.ok) return s.status(502).json({ error: 'stt gagal' })
      s.json({ text: j.text || '' })
    } catch { s.status(502).json({ error: 'stt gagal' }) }
  })

  app.post('/api/vision', async (q, s) => {
    const image = q.body?.image
    if (!image || image.length > 4e6) return s.status(400).json({ error: 'gambar tidak valid' })
    try {
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: process.env.VISION_MODEL || 'claude-sonnet-5-5', max_tokens: 900, system: VISION_PROMPT,
          messages: [{ role: 'user', content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } },
            { type: 'text', text: 'Terjemahkan teks di foto ini.' },
          ] }],
        }),
      })
      const j = await r.json()
      if (!r.ok) return s.status(502).json({ error: 'vision gagal' })
      s.json({ reply: j.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n') })
    } catch { s.status(502).json({ error: 'vision gagal' }) }
  })
}
