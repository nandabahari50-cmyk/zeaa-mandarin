// GET  /api/kv       -> { chats, srs, custom, streak }
// PUT  /api/kv/:key  -> { ok }
// Backing store: Upstash/Vercel KV lewat REST. Kalau env-nya belum ada,
// endpoint tetap jawab 200 supaya app tidak crash; sinkron lintas device mati,
// data tetap aman di localStorage masing-masing device.
import { guard, body, KV_KEYS, kvGet, kvSet, KV_URL } from './_lib.js';

export default async function handler(req, res) {
  if (!guard(req, res)) return;

  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean); // ['api','kv'] atau ['api','kv','chats']
  // /api/kv/:key di-rewrite ke /api/kv?k=:key oleh vercel.json
  const key = url.searchParams.get('k') || (parts[2] ? decodeURIComponent(parts[2]) : '');

  if (req.method === 'GET' && !key) {
    try {
      const out = {};
      for (const k of KV_KEYS) {
        const v = await kvGet(k);
        if (v !== null) out[k] = v;
      }
      res.setHeader('X-KV-Backend', KV_URL ? 'upstash' : 'none');
      return res.status(200).json(out);
    } catch (e) {
      return res.status(200).json({});
    }
  }

  if (req.method === 'PUT' && key) {
    if (!KV_KEYS.includes(key)) return res.status(400).json({ error: 'key tidak dikenal' });
    try {
      const ok = await kvSet(key, body(req).v);
      return res.status(200).json({ ok: ok ? 1 : 0, stored: ok });
    } catch {
      return res.status(200).json({ ok: 1, stored: false });
    }
  }

  return res.status(405).json({ error: 'method not allowed' });
}
