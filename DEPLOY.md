# Deploy

Frontend Vite + React, backend dua serverless function di `api/`.

## Endpoint

```
POST /api/chat   { messages:[{role,content}] } -> { reply }
POST /api/tts    { text }                       -> audio/mpeg
```

## Environment variable yang WAJIB diset di Vercel

```
CHAT_API_KEY     isi pakai key provider OpenAI-compatible
CHAT_BASE_URL    default https://api.logits.com/v1
CHAT_MODEL       default deepseek/deepseek-v4.1-flash
CHAT_MAX_TOKENS  default 900
```

Opsional:

```
ELEVENLABS_API_KEY   kalau plan-nya berbayar. kalau free, endpoint ini balas 402
                     dan otomatis jatuh ke Google TTS (gratis)
ELEVENLABS_VOICE_ID  default 21m00Tcm4TlvDq8ikWAM
```

## Catatan yang sudah diverifikasi di mesin dev

```
POST /api/chat  -> 200, balasan Mandarin sesuai system prompt Bao Bao
POST /api/tts   -> 200, audio/mpeg 14.976 byte (jalur Google TTS)
POST /api/tts   -> 402 dari ElevenLabs (free plan), lalu fallback ke Google
```

## Yang perlu diperhatikan

- model `deepseek/deepseek-v4.1-flash` nulis `reasoning` dulu sebelum `content`.
  kalau `CHAT_MAX_TOKENS` terlalu kecil, `reply` bisa kosong walau HTTP 200.
  default 900 sudah aman.
- kalau ganti ke provider lain, pastikan endpoint-nya OpenAI-compatible
  (`POST {base}/chat/completions`).

## Cara deploy

1. import repo ini di Vercel
2. set env var di atas
3. deploy. Vercel auto-detect Vite, build `npm run build`, output `dist/`
